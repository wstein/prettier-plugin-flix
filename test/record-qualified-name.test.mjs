import assert from "node:assert/strict";
import test from "node:test";
import { fmt } from "./lib.mjs";

// Flix rejects a space after the dot, but the plugin preserves it while editing.
test("a space after a qualified-name dot counts toward record alignment", async () => {
    for (const gap of ["", " "]) {
        const input = `def g(): T = {
    x = Namespace.${gap}abcdefghij(),
    longerName = spec#r
}`;
        for (const printWidth of [40, 41]) {
            const output = await fmt(input, { printWidth });
            const padding = gap && printWidth === 40 ? " " : "          ";
            assert.ok(output.includes(`    x${padding}= Namespace.${gap}abcdefghij(),`));
            assert.equal(await fmt(output, { printWidth }), output);
        }
    }
});
