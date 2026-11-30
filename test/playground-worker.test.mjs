import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

test("a failed worker import is cleared so the next message can retry", async (t) => {
    const workerUrl = new URL("../docs/assets/js/playground-worker.js", import.meta.url);
    const helperDir = mkdtempSync(join(tmpdir(), "playground-worker-"));
    t.after(() => rmSync(helperDir, { recursive: true, force: true }));

    const formatterPath = join(helperDir, "formatter.mjs");
    writeFileSync(
        formatterPath,
        [
            "export async function loadFormatterGrammar() {}",
            "export async function formatFlixPreview(source) {",
            "    return { output: source + \"\\n\" };",
            "}",
            "",
        ].join("\n"),
    );

    const replies = [];
    let receive;
    globalThis.self = {
        location: { href: workerUrl.href },
        addEventListener: (name, listener) => {
            assert.equal(name, "message");
            receive = listener;
        },
        postMessage: (data) => replies.push(data),
    };
    t.after(() => {
        delete globalThis.self;
    });

    await import(`${workerUrl.href}?retry=${Date.now()}`);
    await receive({ data: { id: 1, asset: "./missing-formatter.mjs", source: "first", options: {} } });
    await receive({
        data: {
            id: 2,
            asset: pathToFileURL(formatterPath).href,
            source: "second",
            options: {},
        },
    });

    assert.deepEqual(replies, [
        { id: 1, failure: "load" },
        { id: 2, output: "second\n" },
    ]);
});

test("the worker attaches validated anchors only to complete previews", async (t) => {
    const workerUrl = new URL("../docs/assets/js/playground-worker.js", import.meta.url);
    const helperDir = mkdtempSync(join(tmpdir(), "playground-worker-anchors-"));
    t.after(() => rmSync(helperDir, { recursive: true, force: true }));
    const formatterPath = join(helperDir, "formatter.mjs");
    writeFileSync(formatterPath, [
        "export async function loadFormatterGrammar() {}",
        "export async function formatFlixPreview(source) { return source === 'partial' ? { output: source, error: { message: 'bad' } } : { output: source }; }",
        "export function scrollTokenAnchors(source) { if (source === 'throw') throw new Error('bad tokens'); return [[0, 0], [1, 2]]; }",
    ].join("\n"));
    const replies = [];
    let receive;
    globalThis.self = {
        location: { href: workerUrl.href },
        addEventListener: (_name, listener) => { receive = listener; },
        postMessage: (data) => replies.push(data),
    };
    t.after(() => { delete globalThis.self; });
    await import(`${workerUrl.href}?anchors=${Date.now()}`);
    for (const [id, source] of [[1, "valid"], [2, "partial"], [3, "throw"]]) {
        await receive({ data: { id, source, options: {}, asset: pathToFileURL(formatterPath).href } });
    }
    assert.deepEqual(replies, [
        { id: 1, output: "valid", anchors: [[0, 0], [1, 2]] },
        { id: 2, output: "partial", error: { message: "bad" } },
        { id: 3, output: "throw", anchors: null },
    ]);
});
