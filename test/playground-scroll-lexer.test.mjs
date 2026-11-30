import test from "node:test";
import assert from "node:assert/strict";
import { formatFlix, loadFormatterGrammar, scrollTokenAnchors } from "../docs/assets/js/format-flix.js";

test("the loaded Flix lexer pairs tokens with final formatted positions", async () => {
    const source = 'def f(): String = {\n let message = "🚉";\n let longer = message;\n longer\n}\n';
    const options = { printWidth: 40 };
    await loadFormatterGrammar(options);
    const output = await formatFlix(source, options);
    const pairs = scrollTokenAnchors(source, output, options);
    assert.ok(pairs?.length > 8);
    assert.ok(pairs.every(([a, b], i) => i === 0 || (a >= pairs[i - 1][0] && b >= pairs[i - 1][1])));
    assert.equal(scrollTokenAnchors(source, output.replace('longer', 'changed'), options), null);
});
