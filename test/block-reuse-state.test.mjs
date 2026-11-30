import test from "node:test";
import assert from "node:assert/strict";
import { doc } from "prettier";
import { parseFlix } from "../dist/parse.js";
import { Printer } from "../dist/print.js";

const render = (value) => doc.printer.printDocToString(value, { printWidth: 20, tabWidth: 4 }).formatted;

function setup(source) {
    const root = parseFlix(source);
    const printer = new Printer(root, 20, 4);
    let block;
    const tokens = [];
    function visit(node) {
        if (node.constructor.name === "PrimaryExpressionContext" && node.children?.[0]?.constructor.name === "BlockPrimaryContext" && printer.isPipeCallbackBody(node)) block = node;
        for (const child of node.children ?? []) visit(child);
    }
    visit(root.tree);
    assert.ok(block, "example must contain a pipeline callback block");
    function collect(node) {
        if (node.symbol) tokens.push(node);
        for (const child of node.children ?? []) collect(child);
    }
    collect(block);
    return { root, printer, block, tokens };
}

function compareContexts(source, configure, tokenFilter = () => false) {
    const { root, printer, block, tokens } = setup(source);
    const token = tokens.find(tokenFilter);
    const warm = printer.forkPrinter();
    const warmOutput = render(warm.print(block));
    const next = printer.forkPrinter();
    configure(next, token);
    const actual = render(next.print(block));
    const fresh = new Printer(root, 20, 4);
    configure(fresh, token);
    const expected = render(fresh.print(block));
    assert.notEqual(warmOutput, expected, "context must affect the output");
    assert.equal(actual, expected, "reuse must not cross different contexts");
}

test("block reuse distinguishes flat and vertical printing", () => {
    compareContexts("def f() = {let x = a |> f(y -> {let z = a |> f(q -> q); z}); x}",
        (printer) => { printer.flat = 1; });
    compareContexts("def f() = {let x = a |> f(y -> {foo(y)}); x}",
        (printer) => { printer.forceVerticalBlocks = 1; });
});

test("block reuse distinguishes softened comment trails", () => {
    compareContexts("def f() = {let x = a |> f(y -> {let z = match Pair(a /* note */\n) -> x; z}); x}",
        (printer) => { printer.softTrailBreaks = 1; });
});

test("block reuse distinguishes consumed comments and line starts", () => {
    compareContexts("def f() = {let x = a |> f(y -> { /* note */ let z = 1; z}); x}",
        (printer, token) => { printer.consumed.add(token.symbol.tokenIndex); },
        (token) => token.symbol.text === "let");
    compareContexts("def f() = {let x = a |> f(y -> {let g: A -> B -> C = x; g}); x}",
        (printer, token) => { printer.lineStart.add(token.symbol.tokenIndex); },
        (token) => token.symbol.text === "A");
});

test("block reuse distinguishes handler argument openers", () => {
    compareContexts("def f() = {let x = a |> f(y -> {let z = foo(a, b, c, d); z}); x}",
        (printer, token) => { printer.handlerArgumentOpeners.add(token.symbol.tokenIndex); },
        (token) => token.symbol.text === "(");
});

test("block reuse replays comments, line starts, handler openers and alignment", () => {
    const sources = [
        "def f() = {let x = a |> f(y -> {let z = 1;\n // note\n z}); x}",
        "def f() = {let x = a |> f(y -> {run { let z = y; z } with Handler(foo(a, b)); y}); x}",
        "def f() = {let x = a |> f(y -> {match y {case A => 1 case Long => 2}}); x}",
    ];
    const observed = new Set();
    for (const source of sources) {
        const { printer, block } = setup(source);
        const warm = printer.forkPrinter();
        const expected = render(warm.print(block));
        const reused = printer.forkPrinter();
        assert.equal(render(reused.print(block)), expected);
        for (const field of ["consumed", "lineStart", "handlerArgumentOpeners"]) {
            assert.deepEqual([...reused[field]].sort((a, b) => a - b), [...warm[field]].sort((a, b) => a - b), field);
            if (warm[field].size) observed.add(field);
        }
        assert.equal(reused.hasAlignmentCandidates, warm.hasAlignmentCandidates);
        if (warm.hasAlignmentCandidates) observed.add("alignment");
    }
    assert.deepEqual([...observed].sort(), ["alignment", "consumed", "handlerArgumentOpeners", "lineStart"]);
});

test("block reuse distinguishes a pipeline used as a match guard", () => {
    compareContexts("def f() = {let x = a |> f(y -> {let z = a |> f(q -> q); z}); x}",
        (printer, token) => { printer.matchGuardStart = token; },
        (token) => token.symbol.text === "a");
});

test("block reuse separates the row-end comment measurement fork", () => {
    const { root, printer, block, tokens } = setup("def f() = {let x = a |> f(y -> {let z = foo(a /* note */); z}); x}");
    const rowEnd = tokens.find((token) => token.symbol.text === "a" && root.info.get(token.symbol.tokenIndex)?.trail.length);
    assert.ok(rowEnd);
    const ordinary = printer.forkPrinter();
    const original = render(ordinary.print(block));
    const measured = printer.forkForRowEnd(rowEnd);
    const actual = render(measured.print(block));
    const fresh = new Printer(measured.root, 20, 4);
    const expected = render(fresh.print(block));
    assert.notEqual(original, expected);
    assert.equal(actual, expected);
});

test("block reuse includes comments on both boundary tokens in its context", () => {
    compareContexts("def f() = {let x = a |> f(y -> /* lead */ {let z = 1; z}); x}",
        (printer, token) => { printer.consumed.add(token.symbol.tokenIndex); },
        (token) => token.symbol.text === "{");
    compareContexts("def f() = {let x = a |> f(y -> {let z = 1; z\n // note\n }); x}",
        (printer, token) => { printer.consumed.add(token.symbol.tokenIndex); },
        (token) => token.symbol.text === "}");
});

test("block reuse treats equal line-start sets independently of insertion order", () => {
    const { printer, block, tokens } = setup("def f() = {let x = a |> f(y -> {let z = foo(a, b, c, d); z}); x}");
    const indices = tokens.slice(1, 4).map((token) => token.symbol.tokenIndex);
    const warm = printer.forkPrinter();
    const reused = printer.forkPrinter();
    indices.forEach((index) => warm.lineStart.add(index));
    [...indices].reverse().forEach((index) => reused.lineStart.add(index));
    const original = Printer.prototype.print;
    let visits = 0;
    Printer.prototype.print = function (node) { visits++; return original.call(this, node); };
    try {
        const expected = render(warm.print(block));
        const warmVisits = visits;
        visits = 0;
        assert.equal(render(reused.print(block)), expected);
        assert.ok(visits * 2 < warmVisits, `warm visits ${warmVisits}, reused visits ${visits}`);
    } finally {
        Printer.prototype.print = original;
    }
});
