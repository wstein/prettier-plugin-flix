import test from "node:test";
import assert from "node:assert/strict";
import { pairTokenAnchors } from "../docs/assets/js/playground-token-anchors.js";
import { mapScrollPosition } from "../docs/assets/js/playground-scroll.js";

const token = (text, line) => ({ text, line });

test("corresponding tokens anchor intermediate lines and optional trailing commas", () => {
    const source = [token("def", 0), token("(", 0.2), token("x", 0.4), token(",", 0.5), token(")", 0.6), token("end", 4)];
    const formatted = [token("def", 0), token("(", 0.2), token("x", 2), token(")", 3), token("end", 10)];
    assert.deepEqual(pairTokenAnchors(source, formatted), [[0, 0], [0.2, 0.2], [0.4, 2], [0.6, 3], [4, 10]]);
    assert.equal(pairTokenAnchors(source, [token("different", 0)]), null);
    assert.equal(pairTokenAnchors([token("a", 0)], [token("b", 0)]), null);
    assert.equal(pairTokenAnchors([], []), null);
});

test("scroll interpolation honors both scroll bounds and intermediate anchors", () => {
    const points = [[25, 80], [50, 180], [75, 220]];
    assert.equal(mapScrollPosition(0, 100, 300, points), 0);
    assert.equal(mapScrollPosition(100, 100, 300, points), 300);
    assert.equal(mapScrollPosition(50, 100, 300, points), 180);
    assert.equal(mapScrollPosition(62.5, 100, 300, points), 200);
    assert.equal(mapScrollPosition(180, 300, 100, points.map(([a, b]) => [b, a])), 50);
    assert.equal(mapScrollPosition(99, 100, 300, []), 297);
    assert.equal(mapScrollPosition(20, 0, 300, points), 0);
    assert.equal(mapScrollPosition(120, 100, 300, points), 300);
    assert.equal(mapScrollPosition(60, 100, 300, [[20, 120], [40, 100], [80, 240]]), 200);
});

test("linked views keep bounds, token positions, reformatting and horizontal offsets in sync", async () => {
    const { linkEditorScroll } = await import("../docs/assets/js/playground-scroll.js");
    const makeView = (max) => {
        const listeners = new Map();
        const scrollDOM = {
            scrollTop: 0, scrollLeft: 17, scrollHeight: max + 100, clientHeight: 100,
            addEventListener: (type, listener) => listeners.set(type, listener),
        };
        return {
            scrollDOM, listeners, state: { doc: { lines: 50, line: (number) => ({ from: number - 1 }) } },
            documentPadding: { top: 0 },
            lineBlockAt: (position) => ({ top: position * 10, height: 10 }),
        };
    };
    const input = makeView(100);
    const output = makeView(300);
    let enabled = true;
    let anchors = [[2, 8], [5, 18], [7, 22]];
    const resync = linkEditorScroll(input, output, () => enabled, new AbortController().signal, () => anchors);
    const fire = (view, top) => { view.scrollDOM.scrollTop = top; view.listeners.get("scroll")(); };
    fire(input, 100);
    assert.equal(output.scrollDOM.scrollTop, 300);
    fire(output, 0);
    assert.equal(input.scrollDOM.scrollTop, 0);
    fire(input, 50);
    assert.equal(output.scrollDOM.scrollTop, 180);
    output.listeners.get("scroll")();
    assert.equal(input.scrollDOM.scrollTop, 50);
    output.scrollDOM.scrollHeight = 500;
    anchors = [[2, 8], [5, 28], [7, 32]];
    fire(input, 60);
    assert.equal(output.scrollDOM.scrollTop, 300);
    assert.equal(output.scrollDOM.scrollLeft, 17);
    resync.suspend();
    fire(output, 0);
    assert.equal(input.scrollDOM.scrollTop, 60);
    resync();
    assert.equal(output.scrollDOM.scrollTop, 300);
    enabled = false;
    fire(input, 70);
    assert.equal(output.scrollDOM.scrollTop, 300);
});
