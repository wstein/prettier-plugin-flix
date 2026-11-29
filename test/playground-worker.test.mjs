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
