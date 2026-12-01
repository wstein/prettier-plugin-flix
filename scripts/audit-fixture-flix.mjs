import { execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { access, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { findFixtures, loadFixture, relativeTo } from "../test/fixture.mjs";
import { compareFlixVersions } from "../docs/assets/js/playground-example-versions.js";

const DEFAULT_VERSION = "0.81.0";
const jarChecksums = new Map([
    ["0.79.0", "8fad2aa09567a7edabcc43f4101fa6199131df2c22929e001c87659d764f6dcf"],
    ["0.80.0", "0e9dec1e93071ada5eaba2e187499f0880b574e7e4ef62937d6f31c661c1fda0"],
    ["0.81.0", "8adc20d60e2a6227aa167782448032eb17a87b5591af7a40c18f3289732c9b74"],
]);
const root = fileURLToPath(new URL("..", import.meta.url));
const fixturesRoot = join(root, "test/fixtures");
const driver = join(root, "scripts/FlixFixtureAudit.java");
const run = promisify(execFile);

async function ensureJar(explicit, version) {
    if (explicit || process.env.FLIX_AUDIT_JAR) return resolve(explicit || process.env.FLIX_AUDIT_JAR);
    const cache = process.env.FLIX_AUDIT_CACHE
        ? resolve(process.env.FLIX_AUDIT_CACHE)
        : join(process.env.XDG_CACHE_HOME ?? join(process.env.HOME ?? tmpdir(), ".cache"), "prettier-plugin-flix");
    const path = join(cache, `flix-${version}.jar`);
    try {
        await access(path);
        return path;
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
    await mkdir(cache, { recursive: true });
    const url = `https://github.com/flix/flix/releases/download/v${version}/flix.jar`;
    process.stderr.write(`Downloading Flix ${version} to ${path}…\n`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`failed to download ${url}: HTTP ${res.status}`);
    const dir = await mkdtemp(join(cache, "download-"));
    try {
        const download = join(dir, "flix.jar");
        await pipeline(res.body, createWriteStream(download));
        await rename(download, path);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
    return path;
}

export function catalog() {
    return findFixtures(fixturesRoot).map((path) => {
        const file = relativeTo(fixturesRoot, path);
        const fixture = loadFixture(path, file);
        const chapter = file.split("/")[0];
        const subgroup = fixture.meta.group?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
        return { file, fixture, chapter, group: subgroup ? chapter + "/" + subgroup : chapter };
    });
}

export function accepts(result, expected, snippet) {
    if (typeof result.ok !== "boolean" || !Array.isArray(result.diagnostics) ||
        result.ok !== (result.diagnostics.length === 0)) throw new Error("Inconsistent compiler verdict");
    if (!expected) return result.ok;
    return !result.ok && result.diagnostics.every((d) =>
        d.file === snippet && expected.some((e) => e.code === d.code && e.line === d.line)) &&
        expected.every((e) => result.diagnostics.some((d) => e.code === d.code && e.line === d.line));
}

export function selectBlocks({ meta, input, outputs }, version, pinnedOnly = false, inputsOnly = false) {
    const compatible = (!meta.minVersion || compareFlixVersions(version, meta.minVersion) >= 0) &&
        (!meta.maxVersion || compareFlixVersions(version, meta.maxVersion) <= 0) &&
        (!meta.compiler?.version || meta.compiler.version === version);
    function select(block) {
        const options = { ...meta.options, ...block.options };
        const pinned = options.flixVersion ?? meta.compiler?.version;
        const eligible = compatible && (!pinned || pinned === version) &&
            (!pinnedOnly || pinned === version || meta.maxVersion === version);
        return { block, options, eligible };
    }
    const source = select(input);
    const variants = outputs.map(select);
    // Compare each selected output against the same source under that compiler.
    if (!source.eligible && variants.some(variant => variant.eligible)) {
        source.eligible = true;
        source.options.flixVersion = version;
    }
    return inputsOnly ? [source] : [source, ...variants];
}

async function main(argv) {
    const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
        "flix-version": { type: "string", default: DEFAULT_VERSION }, "pinned-only": { type: "boolean" },
        group: { type: "string" }, "list-groups": { type: "boolean" },
        "inputs-only": { type: "boolean" }, json: { type: "boolean" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.log("npm run audit:fixture-flix -- [flix.jar] [--list-groups | --group <chapter[/group]>] [--flix-version <version>] [--pinned-only] [--inputs-only] [--json]");
        return;
    }
    if (positionals.length > 1) throw new Error("Expected at most one compiler JAR path");
    const version = values["flix-version"];
    if (!jarChecksums.has(version)) throw new Error("Unsupported Flix version: " + version);
    const fixtures = catalog();
    const groups = new Map();
    for (const { chapter, group } of fixtures) {
        for (const key of new Set([chapter, group])) groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    if (values["list-groups"]) {
        for (const [name, count] of [...groups].sort()) console.log(name, count);
        return;
    }
    if (values.group !== undefined && !groups.has(values.group)) throw new Error("Unknown group; see --list-groups");
    const skipped = [];
    const cases = [];
    for (const { file, chapter, group, fixture } of fixtures) {
        if (values.group && values.group !== chapter && values.group !== group) continue;
        const { meta, eol, lines } = fixture;
        const selected = selectBlocks(fixture, version, values["pinned-only"], values["inputs-only"]);
        for (const { block, options, eligible } of selected) {
            const id = { file, group, section: block.section, line: block.line, options };
            if (!eligible) {
                skipped.push({ ...id, reason: "outside compiler version selection" });
                continue;
            }
            if (meta.status === "error" && !meta.compiler?.errors) {
                throw new Error(file + ": expected compiler.errors for this syntax-error fixture");
            }
            cases.push({ ...id, code: lines.slice(block.start, block.end).join(eol) + eol,
                packages: meta.compiler?.packages ?? [], stubs: meta.compiler?.stubs ?? [], expected: meta.compiler?.errors });
        }
    }
    const total = cases.length;
    let current = cases[0];
    let completed = 0;
    const started = Date.now();
    const progress = () => {
        const elapsed = Math.floor((Date.now() - started) / 1000);
        const group = current?.group.split("/").at(-1);
        const label = group ? ` · ${group}` : "";
        const filled = total ? Math.floor(20 * completed / total) : 20;
        const bar = "[" + "#".repeat(filled) + "-".repeat(20 - filled) + "]";
        const text = `${bar} ${completed}/${total} · ${elapsed}s${label}`;
        process.stderr.write(process.stderr.isTTY ? "\r\x1b[2K" + text : text + "\n");
    };
    progress();
    const heartbeat = setInterval(progress, 10000);
    let result;
    try {
        result = await checkCases(cases, positionals[0], (count, next) => {
            current = next;
            completed = count;
            if (process.stderr.isTTY || completed === total) progress();
        }, version);
    } finally {
        clearInterval(heartbeat);
        if (process.stderr.isTTY) process.stderr.write("\n");
    }
    reportResults(cases, skipped, result, version, values, console.log);
    process.exitCode = result.failures.length ? 1 : 0;
}

export function reportResults(cases, skipped, result, version, values, print) {
    const { failures, expectedErrors } = result;
    const inputs = new Set(cases.filter(c => c.section === "Input").map(c => c.file));
    const failedInputs = new Set(failures.filter(c => c.section === "Input").map(c => c.file));
    for (const failure of failures) {
        failure.outputOnly = failure.section === "Output" && inputs.has(failure.file) && !failedInputs.has(failure.file);
    }
    const counts = { checked: cases.length, passed: cases.length - expectedErrors - failures.length,
        expectedErrors, failed: failures.length, failedInputs: failedInputs.size,
        outputOnlyFailures: failures.filter(f => f.outputOnly).length };
    if (values.json) print(JSON.stringify({ version, counts: { ...counts, skipped: skipped.length }, failures, skipped }, null, 2));
    else {
        if (values.group) {
            for (const item of cases) {
                if (failures.some(f => f.file === item.file && f.line === item.line)) continue;
                const verdict = item.expected
                    ? "EXPECTED ERROR " + item.expected.map(d => d.code).join(", ")
                    : "PASS";
                print(`${verdict}  ${item.file}:${item.line} (${item.section})`);
            }
        }
        for (const item of failures) print(item.file, item.outputOnly ? "Output (input passed)" : item.section, "line", item.line, JSON.stringify(item.options),
            item.diagnostics.map((d) => d.kind + " " + d.code + " at " + d.file + ":" + (d.markdownLine ?? d.line) + " " + d.message).join("; ") || "unexpected success");
        if (skipped.length && !values["pinned-only"]) {
            print(`Outside the Flix ${version} selection (${skipped.length} ${skipped.length === 1 ? "block" : "blocks"}):`);
            for (const { file, line, section } of skipped) print(`  ${file}:${line} (${section})`);
        }
        print(counts);
    }
}

/** All sources in a case share the same explicitly selected environment. */
export async function checkCases(cases, jarPath, onProgress, version = DEFAULT_VERSION) {
    const dir = await mkdtemp(join(tmpdir(), "fixture-flix-"));
    try {
        const manifest = [];
        for (const [i, item] of cases.entries()) {
            const folder = join(dir, String(i));
            await mkdir(folder);
            const snippet = join(folder, "Snippet.flix");
            await writeFile(snippet, item.code);
            const stubs = [];
            for (const id of item.stubs) {
                const directory = join(root, "test/compiler-stubs", id);
                const files = (await readdir(directory)).filter(file => file.endsWith(".flix")).sort();
                if (!files.length) throw new Error("Empty compiler stub: " + id);
                stubs.push(...files.map(file => join(directory, file)));
            }
            manifest.push({ snippet, stubs });
        }
        // A compiler instance has a fixed package mount table. Share it only within that environment.
        const environments = new Map();
        for (const [i, item] of cases.entries()) {
            const key = [...item.packages].sort().join(",");
            if (!environments.has(key)) environments.set(key, []);
            environments.get(key).push(i);
        }
        if (environments.size) {
            const jar = await ensureJar(jarPath, version);
            if (createHash("sha256").update(await readFile(jar)).digest("hex") !== jarChecksums.get(version)) {
                throw new Error("Flix JAR checksum does not match the official " + version + " release: " + jar);
            }
            let completed = 0;
            for (const [key, examples] of environments) {
                const packages = key ? key.split(",").map(id => join(root, "test/compiler-stubs/packages", id)) : [];
                const path = join(dir, "manifest.json");
                await writeFile(path, JSON.stringify(examples.map(i => manifest[i])));
                onProgress?.(completed, cases[examples[0]]);
                const task = run("java", ["-XX:ActiveProcessorCount=2", "-Xmx1g", "--class-path",
                    jar, driver, version, path, ...packages], { cwd: dir });
                const lines = createInterface({ input: task.child.stdout });
                lines.on("line", line => {
                    const match = /^AUDIT_DONE (\d+)$/.exec(line);
                    if (match) onProgress?.(completed + Number(match[1]), cases[examples[Number(match[1])]]);
                });
                try {
                    await task;
                } finally {
                    lines.close();
                }
                completed += examples.length;
            }
        }
        const failures = [];
        let expectedErrors = 0;
        for (const [i, { code, expected, ...item }] of cases.entries()) {
            const result = JSON.parse(await readFile(join(dir, String(i), "result.json"), "utf8"));
            if (!accepts(result, expected, manifest[i].snippet)) {
                const diagnostics = result.diagnostics.map(d => ({ ...d,
                    file: d.file === manifest[i].snippet ? item.file : relativeTo(root, d.file),
                    ...(d.file === manifest[i].snippet ? { markdownLine: item.line + d.line } : {}),
                }));
                failures.push({ ...item, diagnostics });
            } else if (expected) expectedErrors++;
        }
        return { failures, expectedErrors };
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 2; });
}
