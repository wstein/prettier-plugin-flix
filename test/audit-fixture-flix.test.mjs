import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accepts, catalog, reportResults, selectBlocks } from "../scripts/audit-fixture-flix.mjs";
import { parseFixture } from "./fixture.mjs";

const script = "scripts/audit-fixture-flix.mjs";
const snippet = "/case/Snippet.flix";
const expected = [{ code: "E6518", line: 1 }];
const diagnostic = { ...expected[0], file: snippet };

test("only the expected compiler diagnostic on the snippet satisfies an error fixture", () => {
    const check = (diagnostics) => accepts({ ok: !diagnostics.length, diagnostics }, expected, snippet);
    assert.ok(check([diagnostic]));
    for (const change of [{ file: "/case/Color.flix" }, { line: 2 }, { code: "E0000" }]) {
        assert.equal(check([{ ...diagnostic, ...change }]), false);
        assert.equal(check([diagnostic, { ...diagnostic, ...change }]), false);
    }
    assert.equal(check([]), false);
    assert.throws(() => accepts({ ok: false, diagnostics: [] }, undefined, snippet), /verdict/);
});

test("groups are discoverable before starting Java and unknown groups fail", () => {
    const options = { encoding: "utf8", env: { ...process.env, FLIX_AUDIT_JAR: "/missing.jar" } };
    const output = execFileSync(process.execPath, [script, "--list-groups"], options);
    assert.match(output, /^expressions\/record-field-alignment 2$/m);
    assert.match(output, /^errors \d+$/m);
    const invalid = spawnSync(process.execPath, [script, "--group", "unknown"], options);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /Unknown group/);
});

test("a version-pinned output brings its input into the matching compiler run", () => {
    const { fixture } = catalog().find(entry => entry.file.endsWith("/trailing-slash-comment-kinds.md"));
    const selected = version => selectBlocks(fixture, version, true).filter(block => block.eligible);
    assert.deepEqual(selected("0.79.0").map(b => b.block), [fixture.input, fixture.outputs[1]]);
    assert.deepEqual(selected("0.80.0").map(b => b.block), [fixture.input, fixture.outputs[0]]);
    assert.deepEqual(selected("0.81.0"), []);
    assert.deepEqual(selectBlocks(fixture, "0.79.0", true, true), selected("0.79.0").slice(0, 1));
});

test("group verdicts, version exclusions and JSON counts describe the selected blocks", () => {
    const input = { file: "a.md", line: 4, section: "Input", options: {} };
    const error = { file: "error.md", line: 8, section: "Input", expected };
    const output = { ...input, line: 10, section: "Output" };
    const skipped = [{ ...input, file: "old.md" }];
    function report(options, exclusions = skipped) {
        const lines = [];
        reportResults([input, error, output], exclusions, {
            expectedErrors: 1, failures: [{ ...output, diagnostics: [] }],
        }, "0.81.0", options, (...args) => lines.push(args));
        return lines;
    }
    const grouped = report({ group: "comments" });
    assert.deepEqual(grouped.slice(0, -1), [
        ["PASS  a.md:4 (Input)"], ["EXPECTED ERROR E6518  error.md:8 (Input)"],
        ["a.md", "Output (input passed)", "line", 10, "{}", "unexpected success"],
        ["Outside the Flix 0.81.0 selection (1 block):"], ["  old.md:4 (Input)"],
    ]);
    assert.equal(grouped.filter(args => args.includes("Output (input passed)")).length, 1);
    assert.ok(grouped.some(([line]) => line === "  old.md:4 (Input)"));
    assert.deepEqual(grouped.at(-1), [{ checked: 3, passed: 1, expectedErrors: 1,
        failed: 1, failedInputs: 0, outputOnlyFailures: 1 }]);
    assert.ok(report({}).every(([line]) => !String(line).startsWith("PASS")));
    assert.ok(report({ "pinned-only": true }).every(([line]) => !String(line).includes("old.md")));
    assert.ok(report({}, []).every(([line]) => !String(line).startsWith("Outside the Flix")));
    for (const pinnedOnly of [true, false]) {
        const [[json]] = report({ json: true, "pinned-only": pinnedOnly });
        const parsed = JSON.parse(json);
        assert.deepEqual(parsed.skipped, skipped);
        assert.equal(parsed.counts.skipped, parsed.skipped.length);
    }
});

test("compiler-rejected formatted examples belong in the errors chapter", () => {
    const { fixture } = catalog().find(entry => entry.file === "errors/operation-result-kinds.md");
    const source = fixture.lines.join("\n");
    for (const prefix of ["", "/work/errors/test/fixtures/", "C:\\work\\test\\fixtures\\"]) {
        assert.doesNotThrow(() => parseFixture(source, prefix + "errors/example.md"));
        for (const chapter of ["declarations/", "declarations/errors/"]) {
            assert.throws(() => parseFixture(source, prefix + chapter + "example.md"), /errors chapter/);
        }
    }
});

test("a stub environment is explicit and cannot refer outside its directory", () => {
    const { fixture } = catalog().find(entry => entry.file.endsWith("/align-record-access-call.md"));
    assert.deepEqual(fixture.meta.compiler.stubs, ["ball", "color"]);
    const source = fixture.lines.join("\n");
    for (const value of ["../color", "ball", "123"]) {
        assert.throws(() => parseFixture(source.replace("[ball, color]", `[ball, ${value}]`)), /invalid compiler stubs/);
    }
});

test("the compiler checks input and output independently and scopes companion sources", {
    skip: !process.env.FLIX_AUDIT_JAR && "set FLIX_AUDIT_JAR to the 0.81.0 JAR",
}, async () => {
    const { checkCases } = await import("../scripts/audit-fixture-flix.mjs");
    const example = { file: "color.md", section: "Input", code: "def f(): Int32 = Color.white()\n",
        packages: [], stubs: ["color"] };
    const progress = [];
    const result = await checkCases([
        example,
        { ...example, section: "Output", code: "def f(): Int32 = Color.white(,)\n" },
        { ...example, file: "missing.md", stubs: [] },
        { ...example, file: "recursive.md", stubs: [], code: "def recur(x: Int32): Int32 = if (x == 0) 0 else recur(x - 1)\n" },
    ], process.env.FLIX_AUDIT_JAR, count => progress.push(count));
    assert.deepEqual(progress, [0, 1, 2, 3, 4]);
    assert.deepEqual(result.failures.map(item => [item.file, item.section]), [
        ["color.md", "Output"], ["missing.md", "Input"],
    ]);
    assert.ok(result.failures[1].diagnostics.some(d => d.message.includes("Color.white")));
});
