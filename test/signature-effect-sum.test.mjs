import assert from "node:assert/strict";
import test from "node:test";
import { fingerprint, fmt, programProblems } from "./lib.mjs";

const effects = "(ef - Logger) + Fs.FileWrite + Fs.FileRead + Abort + Net.Http";
const signature = `def f(): a -> b -> a \\ ${effects}`;

async function check(source, printWidth) {
    const output = await fmt(source, { printWidth });
    assert.deepEqual(programProblems(fingerprint(source), fingerprint(output)), []);
    assert.equal(await fmt(output, { printWidth }), output);
    return output;
}

test("vertical effects keep comments on the equals and inside the body", async () => {
    const output = await check(signature + " = // note\nx -> _ -> /*c*/ x", 40);
    assert.match(output, /\+ Net\.Http =  \/\/ note\n    x -> _ -> \/\*c\*\/ x/);
    const bodyComment = await check(signature + " = x -> _ -> /*c*/ x", 40);
    assert.match(bodyComment, /\+ Net\.Http =\n    x -> _ -> \/\*c\*\/ x/);
});

test("operation return types wrap their effect sums", async () => {
    const output = await check(`eff E { def f(): a -> b -> a \\ ${effects} }`, 40);
    assert.match(output, /\\ \(ef - Logger\)\n            \+ Fs\.FileWrite/);
});

test("effect continuation reserves room for the equals at the exact fit", async () => {
    const source = "def f(): a -> b -> a \\ FileWrite + FileRead + Abort + Net = x -> _ -> x";
    assert.match(await check(source, 41), /\\ FileWrite\n        \+ FileRead/);
    assert.match(await check(source, 42), /\\ FileWrite \+ FileRead \+ Abort \+ Net =/);
});

test("long arrow chains retain their own wrap when the effect also overflows", async () => {
    const type = "Longgggggggggggg";
    const source = `def f(): ${type} -> ${type} -> ${type} \\ ${effects} = x -> _ -> x`;
    const output = await check(source, 40);
    assert.doesNotMatch(output, /\n        \+ Fs\.FileWrite\n/);
    assert.match(output, /Longgggggggggggg ->\n/);
});

test("a following constraint list owns the equals trailer", async () => {
    const source = "def f(): a -> b -> a \\ FileWrite + FileRead + Abort + Net with Order[a], Order[b], Order[c], Order[d] = x -> _ -> x";
    assert.match(await check(source, 40), /\n    \\ FileWrite \+ FileRead \+ Abort \+ Net\n    with/);
});
