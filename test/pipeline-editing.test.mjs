import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findFixtures, loadFixture, optionsFor } from "./fixture.mjs";
import { fmt } from "./lib.mjs";

// The plugin accepts these editing states. Flix rejects a doc comment after
// a lambda arrow, a non-name argument label, and super outside a constructor.
const root = fileURLToPath(new URL("./formatter-only/expressions", import.meta.url));
for (const path of findFixtures(root)) {
    const fixture = loadFixture(path);
    test(fixture.meta.title, async () => {
        for (const block of fixture.outputs) {
            const options = optionsFor(fixture, block);
            const output = await fmt(fixture.input.code, options);
            assert.equal(output, block.code);
            assert.equal(await fmt(output, options), output);
        }
    });
}
