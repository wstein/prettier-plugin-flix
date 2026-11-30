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
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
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
const stubsRoot = join(fixturesRoot, "stubs");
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
    // LibAll so stdlib names (List, Add.add, println, …) resolve; fixture-local
    // names come from test/fixtures/stubs/.
    let lib = "all";
    let stubs = stubsRoot;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--json" || arg === "--docs" || arg === "--inputs-only" || arg === "--help" || arg === "-h" || arg === "--no-daemon" || arg === "--no-stubs") {
            flags.add(arg);
        } else if (arg === "--batch-size") {
            const raw = argv[++i];
            if (!raw || !/^[1-9]\d{0,3}$/.test(raw)) throw new Error("--batch-size needs a positive integer");
            batchSize = Number(raw);
        } else if (arg === "--lib") {
            const raw = argv[++i];
            if (raw !== "nix" && raw !== "min" && raw !== "all") throw new Error("--lib must be nix, min, or all");
            lib = raw;
        } else if (arg === "--stubs") {
            const raw = argv[++i];
            if (!raw) throw new Error("--stubs needs a directory");
            stubs = resolve(raw);
        } else if (arg.startsWith("-")) {
            throw new Error(`unknown flag ${arg}`);
        } else if (jar) {
            throw new Error(`unexpected argument ${arg}`);
        } else {
            jar = arg;
        }
    }
    if (flags.has("--no-stubs")) stubs = null;
    return { jar, flags, batchSize, lib, stubs };
}

function usage() {
    return [
        "Usage: npm run audit:fixture-flix -- [<flix.jar>] [options]",
        `Checks fixture flix blocks against Flix ${RELEASE}.`,
        "Default: one JVM daemon, one reused Flix instance, LibAll, fixture stubs, progress on stderr.",
        "  --inputs-only   skip Output blocks",
        "  --docs          also scan docs/formatting.md flix fences",
        "  --json          print the full report as JSON on stdout",
        "  --lib nix|min|all   stdlib level (default all)",
        "  --stubs <dir>   companion sources + fpkg mounts (default test/fixtures/stubs)",
        "  --no-stubs      check snippets alone (no prelude / packages)",
        "  --no-daemon     argv batches instead of stdin protocol",
        `  --batch-size N  with --no-daemon, snippets per JVM (default ${DEFAULT_BATCH})`,
    ].join("\n");
}

function stubsArgs(stubs) {
    return stubs ? ["--stubs", stubs] : [];
}

/** Run the Java driver with stderr inherited so `[n/total] checking` is visible. */
function runDriver(jar, version, lib, doneSoFar, total, paths, stubs) {
    return new Promise((resolvePromise, reject) => {
        const child = spawn(
            "java",
            ["--class-path", jar, driver, version, lib, String(doneSoFar), String(total), ...stubsArgs(stubs), ...paths],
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

/** Top-level `def`/`enum`/… binders in a snippet. */
function definedNames(code) {
    const names = new Set();
    for (const m of code.matchAll(/\bdef\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    for (const m of code.matchAll(/\benum\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    for (const m of code.matchAll(/\beff\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    for (const m of code.matchAll(/\bstruct\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    for (const m of code.matchAll(/\bmod\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    return names;
}

/**
 * Parameter names from a `def`/`instance` parameter list. Includes untyped
 * handler continuations (`def ask(k) = …`): Flix 0.81 forbids ascriptions on
 * effect-handler parameters, so those binders have no `:`.
 */
function paramNamesFromList(list) {
    const names = [];
    for (const part of list.split(",")) {
        const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(part);
        if (m) names.push(m[1]);
    }
    return names;
}

/**
 * Names bound in the snippet (defs, params, lets, lambdas, cases). Never stub or
 * rewrite these — only true free names get companions.
 */
function boundNames(code) {
    const names = definedNames(code);
    for (const m of code.matchAll(/\bdef\s+[A-Za-z_][A-Za-z0-9_]*\s*\(([^)]*)\)/g)) {
        for (const p of paramNamesFromList(m[1])) names.add(p);
    }
    for (const m of code.matchAll(/\blet\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    for (const m of code.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*->/g)) names.add(m[1]);
    for (const m of code.matchAll(/\bcase\s+([A-Za-z_][A-Za-z0-9_]*)\b/g)) names.add(m[1]);
    // Pattern variables in match cases: `case y :: z :: _`, `case Foo(x, y)`, etc.
    for (const m of code.matchAll(/\bcase\s+([^={]+?)(?:=>|=)/g)) {
        for (const id of m[1].matchAll(/\b([a-z_][A-Za-z0-9_]*)\b/g)) {
            if (id[1] === "_") continue;
            names.add(id[1]);
        }
    }
    return names;
}

/** Free uses of `name` outside strings/comments: call vs value (`name` / `name#`). */
function nameUseKinds(code, name) {
    let asCall = false;
    let asValue = false;
    const n = name.length;
    let i = 0;
    while (i < code.length) {
        const c = code[i];
        if (c === '"' || c === "'") {
            const q = c;
            i++;
            while (i < code.length && code[i] !== q) {
                if (code[i] === "\\" && code[i + 1] === q) i += 2;
                else if (code[i] === "$" && code[i + 1] === "{") {
                    // Interpolation: scan nested braces for uses.
                    let depth = 1;
                    i += 2;
                    const start = i;
                    while (i < code.length && depth > 0) {
                        if (code[i] === "{") depth++;
                        else if (code[i] === "}") depth--;
                        i++;
                    }
                    const inner = code.slice(start, i - 1);
                    const nested = nameUseKinds(inner, name);
                    asCall ||= nested.asCall;
                    asValue ||= nested.asValue;
                } else i++;
            }
            i++;
            continue;
        }
        if (c === "/" && code[i + 1] === "/") {
            while (i < code.length && code[i] !== "\n") i++;
            continue;
        }
        if (c === "/" && code[i + 1] === "*") {
            i += 2;
            while (i + 1 < code.length && !(code[i] === "*" && code[i + 1] === "/")) i++;
            i += 2;
            continue;
        }
        if (code.startsWith("def", i) && /\bdef\s+/.test(code.slice(i, i + 8))) {
            const m = /^def\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(code.slice(i));
            if (m) {
                i += m[0].length;
                // Skip the parameter list so binders are not counted as free uses.
                while (/\s/.test(code[i] ?? "")) i++;
                if (code[i] === "(") {
                    let depth = 1;
                    i++;
                    while (i < code.length && depth > 0) {
                        if (code[i] === "(") depth++;
                        else if (code[i] === ")") depth--;
                        i++;
                    }
                }
                continue;
            }
        }
        if (code.startsWith(name, i) && !/[A-Za-z0-9_]/.test(code[i - 1] ?? "") && !/[A-Za-z0-9_]/.test(code[i + n] ?? "")) {
            let j = i + n;
            while (/\s/.test(code[j] ?? "")) j++;
            // Record field label `{ x = ...}` / `, x = ...` is not a free value use.
            const prev = code.slice(0, i).replace(/\s+$/, "");
            if ((prev.endsWith("{") || prev.endsWith(",")) && code[j] === "=") {
                i += n;
                continue;
            }
            if (code[j] === "(") asCall = true;
            else asValue = true;
            i += n;
            continue;
        }
        i++;
    }
    return { asCall, asValue };
}

/**
 * Strip string/comment spans so a whole-token replace does not touch them.
 * Returns segments: { text, rewrite }.
 */
function mapCodeSegments(code, rewriteIdent) {
    let out = "";
    let i = 0;
    const apply = (chunk) => chunk.replace(/\b([A-Za-z_][A-Za-z0-9_]*)\b/g, (id, _m, off, s) => {
        // Skip `def name` binders already handled elsewhere; still safe to leave.
        const before = s.slice(Math.max(0, off - 4), off);
        if (/\bdef\s*$/.test(before)) return id;
        return rewriteIdent(id, off, s) ?? id;
    });
    while (i < code.length) {
        const c = code[i];
        if (c === '"' || c === "'") {
            const q = c;
            out += c;
            i++;
            while (i < code.length && code[i] !== q) {
                if (code[i] === "\\" && i + 1 < code.length) {
                    out += code[i] + code[i + 1];
                    i += 2;
                    continue;
                }
                if (code[i] === "$" && code[i + 1] === "{") {
                    out += "${";
                    i += 2;
                    let depth = 1;
                    const start = i;
                    while (i < code.length && depth > 0) {
                        if (code[i] === "{") depth++;
                        else if (code[i] === "}") depth--;
                        if (depth === 0) break;
                        i++;
                    }
                    out += apply(code.slice(start, i));
                    if (i < code.length) {
                        out += "}";
                        i++;
                    }
                    continue;
                }
                out += code[i++];
            }
            if (i < code.length) out += code[i++];
            continue;
        }
        if (c === "/" && code[i + 1] === "/") {
            while (i < code.length && code[i] !== "\n") out += code[i++];
            continue;
        }
        if (c === "/" && code[i + 1] === "*") {
            out += "/*";
            i += 2;
            while (i + 1 < code.length && !(code[i] === "*" && code[i + 1] === "/")) out += code[i++];
            if (i + 1 < code.length) {
                out += "*/";
                i += 2;
            }
            continue;
        }
        // Take a run of non-string/non-comment code and rewrite idents.
        const start = i;
        while (i < code.length) {
            if (code[i] === '"' || code[i] === "'") break;
            if (code[i] === "/" && (code[i + 1] === "/" || code[i + 1] === "*")) break;
            i++;
        }
        out += apply(code.slice(start, i));
    }
    return out;
}

const VALUE_TYPE = {
    a: "Int32",
    b: "Int32",
    c: "Int32",
    k: "Int32",
    v: "Int32",
    x: "Int32",
    y: "Int32",
    z: "Int32",
    foo: "Int32",
    first: "Int32",
    result: "Int32",
    ok: "Bool",
    err: "String",
    s: "String",
    xs: "List[Int32]",
    ys: "List[Int32]",
    paths: "List[String]",
    spec: "BallSpec",
};

const VALUE_BODY = {
    Bool: "true",
    String: "\"\"",
    "List[Int32]": "Nil",
    "List[String]": "Nil",
    BallSpec: "{ pos = (0, 0), vel = (0, 0), r = 1 }",
    Int32: "0",
};

/**
 * Whether this param list should get a synthetic return ascription.
 * Empty or typed params → ordinary def (Flix 0.81 requires `: T`).
 * All-untyped params → effect-handler style (`def ask(k) = …`); leave alone.
 */
function needsSyntheticReturn(params) {
    const inner = params.replace(/^\s*\(|\)\s*$/g, "");
    if (!inner.trim()) return true;
    if (/:/.test(inner)) return true;
    return false;
}

/**
 * Flix 0.81 requires a return ascription on ordinary defs (`def f() =` → E6629).
 * Formatter fixtures often omit it. For the audit, rewrite a block body to
 * `def f(): Unit = { let _audit = { … }; () }` so the original body is still
 * type-checked without a Unit/value unify error. Non-block RHS uses `discard`.
 * Handler ops with only untyped params are left unchanged.
 */
function ensureDefReturnTypes(code) {
    const patterns = [
        /\bdef(\s+(?:\/\*[\s\S]*?\*\/\s*)?[A-Za-z_][A-Za-z0-9_]*)((?:\s*\/\*[\s\S]*?\*\/)*\s*\([^)]*\))((?:\s*\/\*[\s\S]*?\*\/)*)\s*=/g,
        /\bdef(\s+[A-Za-z_][A-Za-z0-9_]*)(\s*\/\/[^\n]*\n\s*\([^)]*\))((?:\s*\/\*[\s\S]*?\*\/)*)\s*=/g,
    ];
    let out = code;
    for (const re of patterns) {
        let result = "";
        let last = 0;
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(out)) !== null) {
            if (!needsSyntheticReturn(m[2])) continue;
            result += out.slice(last, m.index);
            result += `def${m[1]}${m[2]}${m[3]}: Unit =`;
            let i = re.lastIndex;
            while (/\s/.test(out[i] ?? "")) {
                result += out[i];
                i++;
            }
            if (out[i] === "{") {
                let depth = 0;
                const start = i;
                for (; i < out.length; i++) {
                    const c = out[i];
                    if (c === "{") depth++;
                    else if (c === "}") {
                        depth--;
                        if (depth === 0) {
                            i++;
                            break;
                        }
                    } else if (c === '"' || c === "'") {
                        const q = c;
                        i++;
                        while (i < out.length && out[i] !== q) {
                            if (out[i] === "\\") i++;
                            i++;
                        }
                    } else if (c === "/" && out[i + 1] === "/") {
                        while (i < out.length && out[i] !== "\n") i++;
                    } else if (c === "/" && out[i + 1] === "*") {
                        i += 2;
                        while (i + 1 < out.length && !(out[i] === "*" && out[i + 1] === "/")) i++;
                        i++;
                    }
                }
                const block = out.slice(start, i);
                result += ` { let _audit = ${block}; () }`;
                last = i;
                re.lastIndex = i;
            } else {
                // Expression RHS: wrap so the body is typed without `discard` redundancy.
                result += " { let _audit = (";
                last = i;
                re.lastIndex = i;
                // Close after the rest of this def's expression — until top-level
                // newline that starts a sibling declaration, or EOF.
                let j = i;
                let depth = 0;
                for (; j < out.length; j++) {
                    const c = out[j];
                    if (c === "(" || c === "{" || c === "[") depth++;
                    else if (c === ")" || c === "}" || c === "]") depth = Math.max(0, depth - 1);
                    else if (c === "\n" && depth === 0) {
                        const rest = out.slice(j + 1);
                        if (/^\s*(def|eff|enum|struct|mod|instance|law|pub|rel|lat|from)\b/.test(rest) || rest.trim() === "") {
                            break;
                        }
                    } else if (c === '"' || c === "'") {
                        const q = c;
                        j++;
                        while (j < out.length && out[j] !== q) {
                            if (out[j] === "\\") j++;
                            j++;
                        }
                    }
                }
                result += out.slice(i, j) + "); () }";
                last = j;
                re.lastIndex = j;
            }
        }
        result += out.slice(last);
        out = result;
    }
    return out;
}

/** Skip rewriting this ident when it is a binder / label / type ascription site. */
function isProtectedValueSite(off, s) {
    const prev = s.slice(0, off).replace(/\s+$/, "");
    // Record field labels `{ x = … }` / `, x = …` — not call args `f(x, …)`.
    if (prev.endsWith("{") || prev.endsWith(",")) return true;
    if (/\b(def|let|case|for|with)\s*$/.test(prev)) return true;
    // Untyped/typed params inside `def name(…)` — never rewrite binders.
    if (/\bdef\s+[A-Za-z_][A-Za-z0-9_]*\s*\([^)]*$/.test(prev)) return true;
    let k = off;
    while (k < s.length && /[A-Za-z0-9_]/.test(s[k])) k++;
    while (/\s/.test(s[k] ?? "")) k++;
    if (s[k] === "-" && s[k + 1] === ">") return true;
    if (s[k] === ":") return true;
    // Record fields / named args: `c = 3` or `callback = …` — not free values.
    if (s[k] === "=") return true;
    return false;
}

/**
 * Build per-snippet Locals + a possibly rewritten snippet.
 * Flix 0.81 has no bare `def a: Int32 = 0`, so value-position free names are
 * rewritten to `name()` (nullary stub). When one snippet needs both a value and
 * a function for the same primitive, the value side gets a plain unique name
 * (`a_value`) — no modules/namespaces.
 */
/**
 * Formatter fixtures often wrap an expression in `def f() = { … f(…) … }` where
 * the outer `f` and the call `f(…)` are not the same function. Rename the outer
 * binder to `_audit_<name>` so the call stays free for locals / per-fixture stubs.
 */
function unshadowSelfCalls(code) {
    return code.replace(
        /\bdef(\s+)([A-Za-z_][A-Za-z0-9_]*)(\s*(?:\/\*[\s\S]*?\*\/\s*)*\()/g,
        (full, sp, name, rest, offset, str) => {
            // Only consider this def if the name is later called with at least one arg.
            // Search the rest of the file for `name(` that is not nullary `name()`.
            const callRe = new RegExp(`\\b${name}\\s*\\(`, "g");
            let foundArgCall = false;
            callRe.lastIndex = offset + full.length;
            let cm;
            while ((cm = callRe.exec(str)) !== null) {
                let i = cm.index + cm[0].length;
                while (/\s/.test(str[i] ?? "")) i++;
                if (str[i] !== ")") {
                    foundArgCall = true;
                    break;
                }
            }
            if (!foundArgCall) return full;
            return `def${sp}_audit_${name}${rest}`;
        },
    );
}

/**
 * align-handler-clauses.md uses two incomplete `handler Canvas` blocks with
 * disjoint ops. Flix requires a complete handler per effect, so map the second
 * block (the `def short` group) onto prelude's `CanvasAlign` effect.
 */
function splitDisjointCanvasHandlers(code) {
    if (!/\bhandler\s+Canvas\b/.test(code) || !/\bdef\s+short\s*\(/.test(code)) return code;
    // `def handle(… \ Canvas): Int32 = run { f() } with handler Canvas { def short …`
    return code.replace(
        /\\ Canvas\):\s*Int32\s*=\s*\n?(\s*)run\s*\{\s*f\(\)\s*\}\s*with\s+handler\s+Canvas\s*\{(\s*\n?\s*)def\s+short\b/g,
        "\\ CanvasAlign): Int32 =\n$1run { f() } with handler CanvasAlign {$2def short",
    );
}

export function prepareAuditSnippet(code) {
    // Return ascriptions first so later rewrites see Flix 0.81-shaped defs.
    code = ensureDefReturnTypes(code);
    // Then unshadow `def f() = { f(x -> …) }` so `f` can be stubbed as a function.
    code = unshadowSelfCalls(code);
    code = splitDisjointCanvasHandlers(code);
    const bound = boundNames(code);
    const lines = ["/// Generated per-snippet locals for the fixture audit.", ""];
    const valueRewrite = new Map(); // original name -> replacement expression (e.g. a() or a_value())
    // Flix reads `(A, B, C) -> D -> E` as curried A -> B -> C -> D -> E.
    const longG = /\(g\s*:\s*\(Aaaaaaaaaaaaaa,\s*Bbbbbbbbbbbbbbb,\s*Cccccccccccccc\)\s*->\s*Ddddddddddddddd\s*->\s*Eeeeeeeeeeeeee\)/.test(code);
    if (longG && !bound.has("g")) {
        lines.push(
            "def g(_a: Aaaaaaaaaaaaaa): Bbbbbbbbbbbbbbb -> Cccccccccccccc -> Ddddddddddddddd -> Eeeeeeeeeeeeee =",
            "    _b -> _c -> _d -> Eeeeeeeeeeeeee.Eeeeeeeeeeeeee",
            "",
        );
    }

    const names = [
        "a", "b", "c", "f", "g", "k", "s", "v", "x", "y", "z",
        "xs", "ys", "foo", "result", "err", "ok", "paths", "spec", "first",
    ];
    for (const name of names) {
        if (bound.has(name)) continue;
        if (name === "g" && longG) continue;
        if (!new RegExp(`\\b${name}\\b`).test(code)) continue;
        const { asCall, asValue } = nameUseKinds(code, name);
        // `\bname\b` can hit string contents; only stub real free uses.
        if (!asCall && !asValue) continue;
        // `name >>` is function composition in Flix — keep a function stub, do not
        // rewrite to `name() >>` (that was for `|>` / `#` value forms only).
        const usedAsCompose = new RegExp(`\\b${name}\\s*>>`).test(code);
        const preferFn = name === "f" || name === "g" || (asCall && !asValue) || usedAsCompose;
        if (asCall && asValue && name !== "f") {
            // Divergent impls in one snippet: keep `name` as the function, unique plain name for the value.
            const valName = `${name}_value`;
            const ty = VALUE_TYPE[name] ?? "Int32";
            const body = VALUE_BODY[ty] ?? "0";
            lines.push(`def ${valName}(): ${ty} = ${body}`);
            lines.push(`def ${name}(x: a): a = x`);
            valueRewrite.set(name, `${valName}()`);
            continue;
        }
        if (preferFn || (asCall && !asValue)) {
            // Named-arg form `f(callback = y -> …)`: Flix passes a record; `|>`
            // still expects `f(…)` to return a function.
            if (name === "f" && /\bf\s*\(\s*callback\s*=/.test(code)) {
                lines.push("def f(r: { callback = a -> a }): a -> a = r#callback");
            } else if (name === "f" && /\bf\s*\(\s*[^)]+,\s*[^)]+\)/.test(code)) {
                // Multi-arg `a |> f(first, y -> …)`: `|>` applies left to `f(…)`'s result.
                lines.push("def f(seed: a, g: a -> a): a -> a = _x -> g(seed)");
            } else {
                lines.push(`def ${name}(x: a): a = x`);
            }
            continue;
        }
        // Value-only: nullary stub + rewrite free uses to `name()` (Flix 0.81).
        if (asValue) {
            const ty = VALUE_TYPE[name] ?? "Int32";
            const body = VALUE_BODY[ty] ?? "0";
            lines.push(`def ${name}(): ${ty} = ${body}`);
            valueRewrite.set(name, `${name}()`);
        }
    }

    // Narrow rewrites — pipelines, projection, and nullary / `_value` free uses.
    let rewritten = code;
    for (const [name, repl] of valueRewrite) {
        rewritten = mapCodeSegments(rewritten, (id, off, s) => {
            if (id !== name) return null;
            let j = off + id.length;
            while (/\s/.test(s[j] ?? "")) j++;
            if (s[j] === "(") return null;
            if (s[j] === "|" && s[j + 1] === ">") return repl; // name |>
            if (s[j] === "#") return repl; // name#field
            // Note: `name >>` is composition — never rewrite to `name() >>`.
            // Nullary / unique-value rewrites: remaining non-call free uses.
            if (repl.endsWith("()")) {
                if (isProtectedValueSite(off, s)) return null;
                return repl;
            }
            return null;
        });
    }

    const locals = lines.length > 2 ? `${lines.join("\n")}\n` : "";
    return { code: rewritten, locals };
}

/** Path to the optional per-fixture stub beside shared stubs, or null. */
export function perFixtureStubPath(fixtureFile, stubsDir = stubsRoot) {
    if (!stubsDir || !fixtureFile || !fixtureFile.startsWith("test/fixtures/")) return null;
    if (fixtureFile.startsWith("test/fixtures/stubs/")) return null;
    const rel = fixtureFile.slice("test/fixtures/".length).replace(/\.md$/i, ".flix");
    return join(stubsDir, "per-fixture", rel);
}

/** @deprecated use prepareAuditSnippet */
export function localStubSource(code) {
    return prepareAuditSnippet(code).locals;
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
async function checkWithDaemon(jar, version, lib, cases, stubs) {
    const dir = await mkdtemp(join(tmpdir(), "fixture-flix-audit-"));
    const child = spawn("java", ["--class-path", jar, driver, version, "--daemon", lib, ...stubsArgs(stubs)], {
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
        const checkLines = [];
        for (const [index, item] of cases.entries()) {
            const folder = join(dir, String(index));
            await mkdir(folder);
            const path = join(folder, "Snippet.flix");
            const prepared = prepareAuditSnippet(item.code);
            await writeFile(path, prepared.code);
            const parts = [path];
            if (prepared.locals) {
                const localPath = join(folder, "Locals.flix");
                await writeFile(localPath, prepared.locals);
                parts.push(localPath);
            }
            // Optional per-fixture companion (stubs/per-fixture/<fixture>.flix).
            const fixtureStub = stubs ? perFixtureStubPath(item.file, stubs) : null;
            if (fixtureStub) {
                const present = await access(fixtureStub, fsConstants.R_OK).then(() => true, () => false);
                if (present) {
                    parts.push(fixtureStub);
                }
            }
            paths.push(path);
            checkLines.push(parts.join("|"));
        }
        async function readAudit() {
            for (;;) {
                const reply = await Promise.race([lines.next(), dead]);
                if (typeof reply === "string" && reply.startsWith("AUDIT ")) return reply.slice("AUDIT ".length);
                // Ignore JVM/Flix chatter that leaked to stdout.
            }
        }
        process.stderr.write(`Daemon: ${paths.length} snippets on one Flix instance (lib=${lib})\n`);
        for (let i = 0; i < checkLines.length; i++) {
            child.stdin.write(`CHECK ${checkLines[i]}\n`);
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

async function checkWithFlix(jar, version, cases, { batchSize, daemon, lib, stubs }) {
    if (daemon) return checkWithDaemon(jar, version, lib, cases, stubs);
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
            await runDriver(jar, version, lib, start, paths.length, slice, stubs);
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
    const { jar: jarArg, flags, batchSize, lib, stubs } = parseArgs(process.argv.slice(2));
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
    const stubNote = stubs ? `, stubs=${relative(root, stubs)}` : ", no-stubs";
    process.stderr.write(
        daemon
            ? `Checking ${cases.length} blocks with Flix ${version} (daemon, lib=${lib}${stubNote})…\n`
            : `Checking ${cases.length} blocks with Flix ${version} (batch ${batchSize}, lib=${lib}${stubNote})…\n`,
    );
    const results = await checkWithFlix(jar, version, cases, { batchSize, daemon, lib, stubs });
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
