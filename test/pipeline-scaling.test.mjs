import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { Printer } from "../dist/print.js";
import { fmt } from "./lib.mjs";

// Count calls rather than elapsed time so the bound is independent of the host.
for (const [name, comment] of [["without comments", ""], ["with block comments", "/* note */ "], ["with line comments", "// note\n "]]) {
    test(`nested pipeline bindings ${name} do not multiply printer visits at each level`, async () => {
        const original = Printer.prototype.print;
        let visits = 0;
        Printer.prototype.print = function (node) {
            visits++;
            return original.call(this, node);
        };
        const counts = [];
        try {
            for (const depth of [2, 4, 6]) {
                let expression = "x";
                for (let i = 0; i < depth; i++) expression = `{${comment}let v = a |> f(x -> ${expression}); v}`;
                visits = 0;
                const output = await fmt(`def f() = ${expression}`, { printWidth: 60 });
                counts.push(visits);
                assert.equal(await fmt(output, { printWidth: 60 }), output);
            }
        } finally {
            Printer.prototype.print = original;
        }
        assert.ok(counts[2] <= counts[1] * 8, `printer visits at depths 2, 4, 6: ${counts.join(", ")}`);
    });
}

test("block reuse preserves comment, handler and alignment layouts", async () => {
    const { loadFixture } = await import("./fixture.mjs");
    const names = [
        "compact-pipe-lambda.md",
        "compact-pipe-arrow-leading.md",
        "compact-pipe-arrow-doc-long-head.md",
        "compact-pipe-lambda-leading-comments.md",
        "map-entries.md",
        "match-arm-run-with-block-comment.md",
        "align-handler-clauses.md",
        "hug-lambda-pattern-block-comment.md",
    ];
    const cached = Printer.prototype.printCachedBody;
    try {
        for (const name of names) {
            const fixture = loadFixture(fileURLToPath(new URL(`./fixtures/expressions/${name}`, import.meta.url)));
            for (const printWidth of [40, 60, 100]) {
                const options = { ...(fixture.meta.options ?? {}), printWidth };
                Printer.prototype.printCachedBody = cached;
                const withReuse = await fmt(fixture.input.code, options);
                Printer.prototype.printCachedBody = function (node) { return this.printUncached(node); };
                const withoutReuse = await fmt(fixture.input.code, options);
                assert.equal(withReuse, withoutReuse, `${name} at width ${printWidth}`);
            }
        }
    } finally {
        Printer.prototype.printCachedBody = cached;
    }
});

test("nested pipeline bindings inside if bodies do not multiply printer visits", async () => {
    const original = Printer.prototype.print;
    let visits = 0;
    Printer.prototype.print = function (node) { visits++; return original.call(this, node); };
    const counts = [];
    try {
        for (const depth of [2, 4, 6]) {
            let expression = "x";
            for (let i = 0; i < depth; i++) expression = `if (ok) {let v = a |> f(x -> ${expression}); v} else x`;
            visits = 0;
            await fmt(`def f() = {let v = a |> f(x -> ${expression}); v}`, { printWidth: 60 });
            counts.push(visits);
        }
    } finally {
        Printer.prototype.print = original;
    }
    assert.ok(counts[2] <= counts[1] * 3, `printer visits at depths 2, 4, 6: ${counts.join(", ")}`);
});

test("ordinary expressions do not repeatedly inspect pipeline callback shape", async () => {
    const original = Printer.prototype.compactPipeParts;
    let inspections = 0;
    Printer.prototype.compactPipeParts = function (node) { inspections++; return original.call(this, node); };
    try {
        const statements = Array.from({ length: 50 }, (_, i) => `let v${i} = foo(bar(${i}));`).join(" ");
        await fmt(`def f() = {${statements} 0}`, { printWidth: 100 });
    } finally {
        Printer.prototype.compactPipeParts = original;
    }
    assert.ok(inspections <= 150, `pipeline-shape inspections: ${inspections}`);
});
