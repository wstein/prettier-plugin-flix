import assert from "node:assert/strict";
import test from "node:test";
import { fmt } from "./lib.mjs";

// Flix 0.81 rejects whitespace immediately after a method dot. The plugin
// still parses this editing state, so keep its original layout regression.
test("a spaced method dot with an own-line comment keeps the match header stable", async () => {
    for (const comment of ["// own", "/* keep */", "/* first */ /* inline */"]) {
        const input = `mod Demo {
    def wait(c: Chan, d: Deadline): Unit \\ { Chan, NonDet } = match some.
        ${comment}
        long(argumentOne, argumentTwo) {
        case _ => ()
    }
}`;
        for (const printWidth of [40, 41]) {
            const output = await fmt(input, { printWidth });
            assert.ok(output.includes("def wait(c: Chan, d: Deadline): Unit\n"));
            assert.ok(output.includes("= match some.\n    " + comment));
            assert.equal(await fmt(output, { printWidth }), output);
        }
    }
    const access = await fmt("def access() = x.\n    f(a, b)");
    assert.equal(access.trim(), "def access() = x. f(a, b)");
});
