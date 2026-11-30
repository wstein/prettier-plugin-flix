import assert from "node:assert/strict";
import test from "node:test";
import { STATIC_PATTERNS } from "../scripts/audit-fixture-flix.mjs";

function hits(code) {
    const found = [];
    for (const line of code.split("\n")) {
        for (const pattern of STATIC_PATTERNS) {
            if (pattern.test(line)) found.push(pattern.id);
        }
    }
    return found;
}

test("static patterns flag misplaced Flixdoc after an arrow", () => {
    assert.deepEqual(
        hits("def f() = { let x = a |> f(x -> /// note\n g(x)); x }"),
        ["trailing-flixdoc-on-code", "flixdoc-after-arrow"],
    );
});

test("static patterns flag trailing Flixdoc on a definition body", () => {
    assert.deepEqual(hits("def lone(): Int32 = 4 ///"), ["trailing-flixdoc-on-code"]);
});

test("static patterns flag Flixdoc after an opening brace", () => {
    assert.deepEqual(hits("enum Doc { /// Documentation."), ["trailing-flixdoc-on-code", "flixdoc-after-open-brace"]);
});

test("leading Flixdoc and //// are not flagged", () => {
    assert.deepEqual(hits("/// Documentation\ndef documented(): Int32 = 6\ndef a(): Int32 = 1 //// Four\n"), []);
});
