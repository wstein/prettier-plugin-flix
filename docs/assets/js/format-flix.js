import { format } from "prettier/standalone";
import { CharStream, CommonTokenStream } from "antlr4ng";
import { grammarIdForVersion, resolveFlixVersion } from "../../../dist/flix-version.js";
import { pairTokenAnchors } from "./playground-token-anchors.js";
import flix, { defaultOptions, recoverFormatting } from "prettier-plugin-flix";
import { grammarForId, loadFormatterGrammar } from "./browser-grammar.js";

export { loadFormatterGrammar };

/**
 * CodeMirror documents often end with a trailing newline. An EOF error then
 * lands on empty trailing lines; point at the end of the last content line.
 */
export function locationForSource(source, location) {
    if (!location) return location;
    const lines = source.split(/\r?\n/);
    if (location.line !== lines.length || lines.at(-1).trim() !== "") return location;
    let line = location.line;
    while (line > 1 && lines[line - 1].trim() === "") line -= 1;
    return { line, column: Array.from(lines[line - 1]).length + 1 };
}

export async function formatFlix(source, options) {
    await loadFormatterGrammar(options);
    return format(source, { ...options, parser: "flix", plugins: [flix] });
}

export async function formatFlixPreview(source, options) {
    try {
        return { output: await formatFlix(source, options) };
    } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        const output = await recoverFormatting(source, { ...defaultOptions, useTabs: false, ...options }, formatFlix);
        return {
            output,
            error: { message: error.message, location: locationForSource(source, error.loc?.start) },
        };
    }
}

/** Corresponding source and final-output code tokens, or null if they differ. */
export function scrollTokenAnchors(source, output, options) {
    const { Lexer } = grammarForId(grammarIdForVersion(resolveFlixVersion(options?.flixVersion)));
    function tokens(text) {
        const lines = text.split("\n").map((line) => Array.from(line).length);
        const lexer = new Lexer(CharStream.fromString(text));
        lexer.removeErrorListeners();
        const stream = new CommonTokenStream(lexer);
        stream.fill();
        return stream.getTokens().filter((token) => token.channel === 0 && token.type !== Lexer.EOF)
            .map((token) => ({
                text: token.text,
                line: token.line - 1 + token.column / Math.max(1, lines[token.line - 1]),
            }));
    }
    return pairTokenAnchors(tokens(source), tokens(output));
}
