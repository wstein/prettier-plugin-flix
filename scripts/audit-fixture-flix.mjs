#!/usr/bin/env node
// Audit fixture Input/Output blocks (and optional docs examples) against a Flix
 // compiler: static misplaced-Flixdoc patterns, then `flix check` via one JVM.
//
// Usage:
//   npm run audit:fixture-flix -- [<flix.jar>] [--json] [--docs] [--inputs-only]
//
// When <flix.jar> is omitted, downloads Flix DEFAULT_FLIX_VERSION into the local
// cache (override with FLIX_AUDIT_JAR or FLIX_AUDIT_CACHE).
import { execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { DEFAULT_FLIX_VERSION } from "../dist/flix-version.js";
import { findFixtures, loadFixture, relativeTo } from "../test/fixture.mjs";

const run = promisify(execFile);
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
    for (const arg of argv) {
        if (arg === "--json" || arg === "--docs" || arg === "--inputs-only" || arg === "--help" || arg === "-h") {
            flags.add(arg);
        } else if (arg.startsWith("-")) {
            throw new Error(`unknown flag ${arg}`);
        } else if (jar) {
            throw new Error(`unexpected argument ${arg}`);
        } else {
            jar = arg;
        }
    }
    return { jar, flags };
}

function usage() {
    return [
        "Usage: npm run audit:fixture-flix -- [<flix.jar>] [--json] [--docs] [--inputs-only]",
        `Checks fixture flix blocks against Flix ${RELEASE}.`,
        "  --inputs-only   skip Output blocks",
        "  --docs          also scan docs/formatting.md flix fences",
        "  --json          print the full report as JSON on stdout",
    ].join("\n");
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

async function checkWithFlix(jar, version, cases) {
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
        // One JVM for every snippet (same pattern as FlixFormatReferences).
        const timeout = 60_000 + 2_000 * Math.max(1, cases.length);
        await run("java", ["--class-path", jar, driver, version, ...paths], {
            timeout,
            maxBuffer: 16 << 20,
        });
        return Promise.all(paths.map(async (path, index) => {
            const folder = dirname(path);
            const crash = await readFile(join(folder, "crash.txt"), "utf8").catch((error) => {
                if (error.code === "ENOENT") return undefined;
                throw error;
            });
            if (crash !== undefined) {
                return { ...cases[index], ok: false, crash, errors: [{ kind: "Crash", code: "", message: crash.split("\n")[0] ?? "crash" }], static: [] };
            }
            const diagnostics = await readFile(join(folder, "diagnostics.txt"), "utf8").catch((error) => {
                if (error.code === "ENOENT") return "";
                throw error;
            });
            const errors = parseDiagnostics(diagnostics);
            return {
                ...cases[index],
                ok: errors.length === 0,
                errors,
                diagnostics,
                static: scanStatic(cases[index].code),
            };
        }));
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
    const { jar: jarArg, flags } = parseArgs(process.argv.slice(2));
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

    process.stderr.write(`Checking ${cases.length} blocks with Flix ${version}…\n`);
    const results = await checkWithFlix(jar, version, cases);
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
