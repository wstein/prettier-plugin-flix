#!/usr/bin/env node
// Audit fixture Input/Output blocks (and optional docs examples) against a Flix
 // compiler: static misplaced-Flixdoc patterns, then `flix check` via one JVM.
//
// Usage:
//   npm run audit:fixture-flix -- [<flix.jar>] [--json] [--docs] [--inputs-only]
//
// When <flix.jar> is omitted, downloads Flix DEFAULT_FLIX_VERSION into the local
// cache (override with FLIX_AUDIT_JAR or FLIX_AUDIT_CACHE).
import { execFile, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { createInterface } from "node:readline";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { DEFAULT_FLIX_VERSION } from "../dist/flix-version.js";
import { findFixtures, loadFixture, relativeTo } from "../test/fixture.mjs";

const run = promisify(execFile);
/** Fallback only: snippets per JVM when `--no-daemon` is set. */
const DEFAULT_BATCH = 40;
const root = fileURLToPath(new URL("..", import.meta.url));
const fixturesRoot = join(root, "test", "fixtures");
const driver = fileURLToPath(new URL("./FlixFixtureAudit.java", import.meta.url));
const RELEASE = DEFAULT_FLIX_VERSION;

/** Exact `///` (Flixdoc), not `////` or longer. */
const FLIXDOC = /(?<!\/)\/\/\/(?!\/)/;

/**
 * Static patterns that flag Flixdoc outside a declaration lead. These are
 * heuristics; Flix E6289 is authoritative once the compiler runs.
 */
export const STATIC_PATTERNS = [
    {
        id: "trailing-flixdoc-on-code",
        description: "Flixdoc after code on the same line (doc-comments must annotate declarations)",
        test(line) {
            const m = /^(.*\S.*?)(?<!\/)\/\/\/(?!\/)/.exec(line);
            return Boolean(m && !/^\s*\/\//.test(m[1]));
        },
    },
    {
        id: "flixdoc-after-arrow",
        description: "Flixdoc immediately after `->` (lambda / match-arrow body)",
        test: (line) => /->\s*\/\/\/(?!\/)/.test(line),
    },
    {
        id: "flixdoc-after-open-brace",
        description: "Flixdoc on the same line after `{` (e.g. enum Doc { /// ... })",
        test: (line) => /\{\s*\/\/\/(?!\/)/.test(line),
    },
];

function parseArgs(argv) {
    const flags = new Set();
    let jar;
    let batchSize = DEFAULT_BATCH;
    let lib = "nix";
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--json" || arg === "--docs" || arg === "--inputs-only" || arg === "--help" || arg === "-h" || arg === "--no-daemon") {
            flags.add(arg);
        } else if (arg === "--batch-size") {
            const raw = argv[++i];
            if (!raw || !/^[1-9]\d{0,3}$/.test(raw)) throw new Error("--batch-size needs a positive integer");
            batchSize = Number(raw);
        } else if (arg === "--lib") {
            const raw = argv[++i];
            if (raw !== "nix" && raw !== "min" && raw !== "all") throw new Error("--lib must be nix, min, or all");
            lib = raw;
        } else if (arg.startsWith("-")) {
            throw new Error(`unknown flag ${arg}`);
        } else if (jar) {
            throw new Error(`unexpected argument ${arg}`);
        } else {
            jar = arg;
        }
    }
    return { jar, flags, batchSize, lib };
}

function usage() {
    return [
        "Usage: npm run audit:fixture-flix -- [<flix.jar>] [options]",
        `Checks fixture flix blocks against Flix ${RELEASE}.`,
        "Default: one JVM daemon, one reused Flix instance, LibNix, progress on stderr.",
        "  --inputs-only   skip Output blocks",
        "  --docs          also scan docs/formatting.md flix fences",
        "  --json          print the full report as JSON on stdout",
        "  --lib nix|min|all   stdlib level (default nix; use all for List/println etc.)",
        "  --no-daemon     argv batches instead of stdin protocol",
        `  --batch-size N  with --no-daemon, snippets per JVM (default ${DEFAULT_BATCH})`,
    ].join("\n");
}

/** Run the Java driver with stderr inherited so `[n/total] checking` is visible. */
function runDriver(jar, version, lib, doneSoFar, total, paths) {
    return new Promise((resolvePromise, reject) => {
        const child = spawn(
            "java",
            ["--class-path", jar, driver, version, lib, String(doneSoFar), String(total), ...paths],
            { stdio: ["ignore", "ignore", "inherit"] },
        );
        const timer = setTimeout(() => {
            child.kill("SIGKILL");
            reject(new Error(`Flix audit batch timed out after ${paths.length} snippets (done ${doneSoFar}/${total})`));
        }, 60_000 + 4_000 * Math.max(1, paths.length));
        child.on("error", (error) => {
            clearTimeout(timer);
            reject(error);
        });
        child.on("close", (code, signal) => {
            clearTimeout(timer);
            if (signal) reject(new Error(`Flix audit killed by ${signal}`));
            else if (code !== 0) reject(new Error(`Flix audit exited ${code}`));
            else resolvePromise();
        });
    });
}

/** One line at a time from the daemon's stdout. */
function stdoutLines(stream) {
    const rl = createInterface({ input: stream, crlfDelay: Infinity });
    const queue = [];
    let waiter = null;
    rl.on("line", (line) => {
        if (waiter) {
            const { resolve: ok } = waiter;
            waiter = null;
            ok(line);
        } else queue.push(line);
    });
    rl.on("close", () => {
        if (waiter) {
            const { reject } = waiter;
            waiter = null;
            reject(new Error("Flix audit daemon closed stdout"));
        }
    });
    return {
        next() {
            if (queue.length > 0) return Promise.resolve(queue.shift());
            return new Promise((resolveNext, reject) => {
                waiter = { resolve: resolveNext, reject };
            });
        },
        close() {
            rl.close();
        },
    };
}

async function ensureJar(explicit) {
    if (process.env.FLIX_AUDIT_JAR) return resolve(process.env.FLIX_AUDIT_JAR);
    if (explicit) return resolve(explicit);
    const cache = process.env.FLIX_AUDIT_CACHE
        ? resolve(process.env.FLIX_AUDIT_CACHE)
        : join(process.env.XDG_CACHE_HOME ?? join(process.env.HOME ?? tmpdir(), ".cache"), "prettier-plugin-flix");
    const path = join(cache, `flix-${RELEASE}.jar`);
    try {
        await readFile(path);
        return path;
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
    await mkdir(cache, { recursive: true });
    const url = `https://github.com/flix/flix/releases/download/v${RELEASE}/flix.jar`;
    process.stderr.write(`Downloading Flix ${RELEASE} to ${path}…\n`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`failed to download ${url}: HTTP ${res.status}`);
    await pipeline(res.body, createWriteStream(path));
    return path;
}

async function jarVersion(jar) {
    const { stdout, stderr } = await run("java", ["-jar", jar, "--version"], { maxBuffer: 1 << 20 });
    const text = `${stdout}${stderr}`;
    const m = /The Flix Programming Language\s+(\d+\.\d+\.\d+)/.exec(text);
    if (!m) throw new Error(`could not read Flix version from ${jar}: ${text.trim() || "(empty)"}`);
    return m[1];
}

function scanStatic(code) {
    const hits = [];
    const lines = code.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!FLIXDOC.test(line)) continue;
        for (const pattern of STATIC_PATTERNS) {
            if (pattern.test(line)) {
                hits.push({ pattern: pattern.id, description: pattern.description, line: i + 1, text: line });
            }
        }
    }
    return hits;
}

async function collectBlocksAsync(opts) {
    const cases = [];
    for (const path of findFixtures(fixturesRoot)) {
        const fixture = loadFixture(path, relativeTo(fixturesRoot, path));
        const file = relative(root, path).split("\\").join("/");
        const blocks = [{ section: "Input", index: 0, code: fixture.input.code }];
        if (!opts.inputsOnly && fixture.meta.status !== "error") {
            fixture.outputs.forEach((out, index) => {
                blocks.push({ section: "Output", index, code: out.code });
            });
        }
        for (const block of blocks) {
            cases.push({
                source: "fixture",
                file,
                status: fixture.meta.status,
                section: block.section,
                index: block.index,
                code: block.code,
            });
        }
    }
    if (opts.includeDocs) {
        let text;
        try {
            text = await readFile(join(root, "docs", "formatting.md"), "utf8");
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
        }
        if (text) {
            const fence = /```flix[^\n]*\n([\s\S]*?)```/g;
            let match;
            let index = 0;
            while ((match = fence.exec(text))) {
                cases.push({
                    source: "docs",
                    file: "docs/formatting.md",
                    status: "docs",
                    section: "Example",
                    index: index++,
                    code: match[1].endsWith("\n") ? match[1] : `${match[1]}\n`,
                });
            }
        }
    }
    return cases;
}

function parseDiagnostics(text) {
    const errors = [];
    const re = /--\s*([A-Za-z ]+ Error)\s*\[(E\d+)\][\s\S]*?>>\s*(.*?)\n/g;
    let m;
    while ((m = re.exec(text))) {
        errors.push({ kind: m[1].trim(), code: m[2], message: m[3].trim() });
    }
    for (const hint of text.matchAll(/Hint:\s*(.*)/g)) {
        errors.push({ kind: "Hint", code: "", message: hint[1].trim() });
    }
    return errors;
}

async function readCaseResult(path, item) {
    const folder = dirname(path);
    const crash = await readFile(join(folder, "crash.txt"), "utf8").catch((error) => {
        if (error.code === "ENOENT") return undefined;
        throw error;
    });
    if (crash !== undefined) {
        return { ...item, ok: false, crash, errors: [{ kind: "Crash", code: "", message: crash.split("\n")[0] ?? "crash" }], static: item.static ?? [] };
    }
    const diagnostics = await readFile(join(folder, "diagnostics.txt"), "utf8").catch((error) => {
        if (error.code === "ENOENT") return "";
        throw error;
    });
    return {
        ...item,
        ok: parseDiagnostics(diagnostics).length === 0,
        errors: parseDiagnostics(diagnostics),
        diagnostics,
        static: item.static ?? scanStatic(item.code),
    };
}

/** One JVM, one Flix instance: CHECK lines on stdin, progress on stderr. */
async function checkWithDaemon(jar, version, lib, cases) {
    const dir = await mkdtemp(join(tmpdir(), "fixture-flix-audit-"));
    const child = spawn("java", ["--class-path", jar, driver, version, "--daemon", lib], {
        stdio: ["pipe", "pipe", "inherit"],
    });
    const lines = stdoutLines(child.stdout);
    const dead = new Promise((_, reject) => {
        child.on("error", reject);
        child.on("close", (code, signal) => {
            if (signal) reject(new Error(`Flix audit daemon killed by ${signal}`));
            else if (code !== 0 && code !== null) reject(new Error(`Flix audit daemon exited ${code}`));
        });
    });
    try {
        const paths = [];
        for (const [index, item] of cases.entries()) {
            const folder = join(dir, String(index));
            await mkdir(folder);
            const path = join(folder, "Snippet.flix");
            await writeFile(path, item.code);
            paths.push(path);
        }
        async function readAudit() {
            for (;;) {
                const reply = await Promise.race([lines.next(), dead]);
                if (typeof reply === "string" && reply.startsWith("AUDIT ")) return reply.slice("AUDIT ".length);
                // Ignore JVM/Flix chatter that leaked to stdout.
            }
        }
        process.stderr.write(`Daemon: ${paths.length} snippets on one Flix instance (lib=${lib})\n`);
        for (let i = 0; i < paths.length; i++) {
            child.stdin.write(`CHECK ${paths[i]}\n`);
            const reply = await readAudit();
            if (reply !== "OK" && reply !== "ERR" && reply !== "CRASH") {
                throw new Error(`unexpected daemon reply for ${i}: ${reply}`);
            }
        }
        child.stdin.write("DONE\n");
        child.stdin.end();
        const bye = await readAudit();
        if (bye !== "BYE") throw new Error(`expected BYE, got ${bye}`);
        lines.close();
        return Promise.all(paths.map((path, index) => readCaseResult(path, cases[index])));
    } finally {
        try { child.kill("SIGKILL"); } catch { /* already exited */ }
        await rm(dir, { recursive: true, force: true });
    }
}

async function checkWithFlix(jar, version, cases, { batchSize, daemon, lib }) {
    if (daemon) return checkWithDaemon(jar, version, lib, cases);
    const dir = await mkdtemp(join(tmpdir(), "fixture-flix-audit-"));
    try {
        const paths = [];
        for (const [index, item] of cases.entries()) {
            const folder = join(dir, String(index));
            await mkdir(folder);
            const path = join(folder, "Snippet.flix");
            await writeFile(path, item.code);
            paths.push(path);
        }
        for (let start = 0; start < paths.length; start += batchSize) {
            const slice = paths.slice(start, start + batchSize);
            process.stderr.write(`Batch ${Math.floor(start / batchSize) + 1}/${Math.ceil(paths.length / batchSize)} (${slice.length} snippets)\n`);
            await runDriver(jar, version, lib, start, paths.length, slice);
        }
        return Promise.all(paths.map((path, index) => readCaseResult(path, cases[index])));
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

function classify(results) {
    const unexpected = [];
    const expectedError = [];
    const staticOnly = [];
    for (const r of results) {
        const parseDoc = r.errors.some((e) => e.code === "E6289" || /doc-comment/i.test(e.message));
        const hasStatic = r.static.length > 0;
        if (r.status === "error") {
            if (!r.ok) expectedError.push(r);
            else unexpected.push({ ...r, note: "status: error fixture compiled cleanly" });
            continue;
        }
        if (!r.ok || hasStatic) {
            unexpected.push({ ...r, parseDoc, hasStatic });
        }
        if (r.ok && hasStatic) staticOnly.push(r);
    }
    return { unexpected, expectedError, staticOnly };
}

function printHuman(report) {
    const { version, jar, counts, unexpected, expectedError } = report;
    console.log(`Flix fixture audit (${version})`);
    console.log(`jar: ${jar}`);
    console.log(`blocks: ${counts.blocks}  clean: ${counts.clean}  unexpected: ${counts.unexpected}  expected-error: ${counts.expectedError}`);
    console.log();
    if (unexpected.length === 0) {
        console.log("No unexpected failures.");
    } else {
        console.log("## Affected code");
        for (const r of unexpected) {
            const where = `${r.file} [${r.section}#${r.index}] status=${r.status}`;
            console.log(`### ${where}`);
            if (r.crash) console.log(`  crash: ${r.errors[0]?.message ?? "compiler crash"}`);
            for (const e of r.errors.slice(0, 8)) {
                console.log(`  - ${e.code ? `${e.code}: ` : ""}${e.message}`);
            }
            for (const s of r.static) {
                console.log(`  - static ${s.pattern}:${s.line}: ${s.text.trim()}`);
            }
            const snippet = (r.code ?? "").split(/\r?\n/).slice(0, 6).join("\n");
            if (snippet.trim()) {
                console.log("```flix");
                console.log(snippet.trimEnd());
                console.log("```");
            }
            console.log();
        }
    }
    if (expectedError.length) {
        console.log(`## Expected status:error fixtures (${expectedError.length})`);
        for (const r of expectedError) {
            console.log(`  - ${r.file}: ${r.errors.map((e) => e.code || e.message).slice(0, 3).join(", ")}`);
        }
    }
}

async function main() {
    const { jar: jarArg, flags, batchSize, lib } = parseArgs(process.argv.slice(2));
    if (flags.has("--help") || flags.has("-h")) {
        console.log(usage());
        return;
    }
    const jar = await ensureJar(jarArg);
    const version = await jarVersion(jar);
    if (version !== RELEASE) {
        throw new Error(`Flix jar reports ${version}, expected ${RELEASE}`);
    }

    const cases = await collectBlocksAsync({
        inputsOnly: flags.has("--inputs-only"),
        includeDocs: flags.has("--docs"),
    });
    // Attach static hits before the compiler run so crashes still report them.
    for (const c of cases) c.static = scanStatic(c.code);

    const daemon = !flags.has("--no-daemon");
    process.stderr.write(
        daemon
            ? `Checking ${cases.length} blocks with Flix ${version} (daemon, lib=${lib})…\n`
            : `Checking ${cases.length} blocks with Flix ${version} (batch ${batchSize}, lib=${lib})…\n`,
    );
    const results = await checkWithFlix(jar, version, cases, { batchSize, daemon, lib });
    // Prefer static from pre-scan (already on cases); merge into results.
    for (const [i, r] of results.entries()) {
        if (!r.static?.length) r.static = cases[i].static;
    }

    const { unexpected, expectedError, staticOnly } = classify(results);
    const report = {
        version,
        jar,
        counts: {
            blocks: results.length,
            clean: results.filter((r) => r.ok && r.static.length === 0).length,
            unexpected: unexpected.length,
            expectedError: expectedError.length,
            staticHits: results.reduce((n, r) => n + r.static.length, 0),
            staticOnly: staticOnly.length,
        },
        unexpected: unexpected.map((r) => ({
            file: r.file,
            status: r.status,
            section: r.section,
            index: r.index,
            source: r.source,
            errors: r.errors,
            static: r.static,
            snippet: r.code.split(/\r?\n/).slice(0, 12).join("\n"),
        })),
        expectedError: expectedError.map((r) => ({
            file: r.file,
            errors: r.errors.map((e) => ({ code: e.code, message: e.message })),
        })),
    };

    if (flags.has("--json")) console.log(JSON.stringify(report, null, 2));
    else printHuman(report);

    process.exitCode = unexpected.length > 0 ? 1 : 0;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
    try {
        await main();
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 2;
    }
}
