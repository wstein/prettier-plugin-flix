import test from "node:test";
import assert from "node:assert/strict";
import { variantPresentation } from "../scripts/catalog-variant.mjs";

const base = { printWidth: 80, tabWidth: 4, useTabs: false, flixVersion: "0.81.0" };

test("width-only variants name their effective width and omit the redundant change note", () => {
    assert.deepEqual(variantPresentation(base, { ...base, printWidth: 100 }, false), {
        widthOnly: true, width: 100, note: "",
    });
    assert.deepEqual(variantPresentation(base, { ...base, printWidth: 40 }, true), {
        widthOnly: true, width: 40, note: "",
    });
});

test("mixed and unchanged-width variants retain their metadata and generic heading", () => {
    assert.deepEqual(variantPresentation(base, { ...base, printWidth: 100, tabWidth: 2 }, false), {
        widthOnly: false, width: 100,
        note: "Changes the preferred line width from 80 to 100 columns. Changes each indentation level from 4 to 2 columns.",
    });
    assert.deepEqual(variantPresentation(base, { ...base, useTabs: true }, false), {
        widthOnly: false, width: 80, note: "Uses tabs for indentation.",
    });
    assert.equal(variantPresentation(base, { ...base }, false).widthOnly, false);
    assert.equal(variantPresentation(base, { ...base, printWidth: 100, flixVersion: "0.80.0" }, false).widthOnly, false);
});
