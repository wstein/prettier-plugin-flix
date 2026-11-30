import assert from "node:assert/strict";
import test from "node:test";
import { STATIC_PATTERNS, prepareAuditSnippet } from "../scripts/audit-fixture-flix.mjs";

function hits(code) {
    const found = [];
    for (const line of code.split("\n")) {
        for (const pattern of STATIC_PATTERNS) {
            if (pattern.test(line)) found.push(pattern.id);
        }
    }
    return found;
}

test("prepareAuditSnippet leaves untyped handler params unbound of _value rewrite", () => {
    const src = `eff Ask {
    def ask(): Int32
}
def f(): Int32 =
    run { Ask.ask() } with handler Ask {
        def ask(k) = k(1)
        def tell(msg, k) = { println(msg); k() }
    }
`;
    const { code, locals } = prepareAuditSnippet(src);
    assert.match(code, /\bdef ask\(k\) = k\(1\)/);
    assert.match(code, /\bdef tell\(msg, k\) =/);
    assert.doesNotMatch(code, /k_value/);
    assert.doesNotMatch(locals, /\bk_value\b/);
    assert.doesNotMatch(locals, /\bdef k\b/);
});

test("prepareAuditSnippet still rewrites free pipeline values to name()", () => {
    const { code, locals } = prepareAuditSnippet("def main(): Unit = { a |> println }");
    assert.match(code, /\ba\(\)\s*\|>/);
    assert.match(locals, /\bdef a\(\): Int32 = 0/);
});

test("prepareAuditSnippet wraps untyped ordinary def expressions for Unit return", () => {
    const { code } = prepareAuditSnippet("def f() = 1 + 2\n");
    assert.match(code, /\bdef f\(\): Unit =\s*\{\s*let _audit = \(1 \+ 2\); \(\) \}/);
});

test("prepareAuditSnippet does not wrap already-ascribed defs", () => {
    const { code } = prepareAuditSnippet("def f(): Int32 = 1\n");
    assert.match(code, /\bdef f\(\): Int32 = 1/);
    assert.doesNotMatch(code, /discard/);
});

test("prepareAuditSnippet unshadows outer def when body calls same name with args", () => {
    const { code, locals } = prepareAuditSnippet("def f() = { let x = a |> f(x -> g(x)); x }\n");
    assert.match(code, /\bdef _audit_f\(\): Unit =/);
    assert.match(locals, /\bdef f\(/);
    assert.match(locals, /\bdef a\(\)/);
    assert.match(locals, /\bdef g\(/);
});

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
