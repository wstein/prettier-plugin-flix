import assert from "node:assert/strict";
import test from "node:test";
import { fmt } from "./lib.mjs";

// A schema in effect position is kind-invalid, but the formatter still lays
// out this parseable editing state. Keep the original #92 wrap boundary.
test("a schema in effect position reserves room for the region body", async () => {
    const source = `mod M {
    pub def shuffle(rc1: Region[r1], d: MutDeque[a, r2]): MutDeque[a, r1] \\ #{ R(Int32), S(Int32), T(Int32) } = region rc3 {
        result
    }
}`;
    for (const printWidth of [50, 65]) {
        const output = await fmt(source, { printWidth });
        assert.ok(output.includes("): MutDeque[a, r1] \\ #{\n        R(Int32),\n        S(Int32),\n        T(Int32)\n    } = region rc3 {"));
        assert.equal(await fmt(output, { printWidth }), output);
    }
});
