/** Pair equal code-token sequences, ignoring optional trailing commas. */
export function pairTokenAnchors(before, after) {
    const withoutTrailingCommas = (tokens) => tokens.filter((token, index) =>
        !(token.text === "," && [")", "]", "}"].includes(tokens[index + 1]?.text)));
    const left = withoutTrailingCommas(before);
    const right = withoutTrailingCommas(after);
    if (!left.length || left.length !== right.length || left.some((token, index) => token.text !== right[index].text)) return null;
    return left.map((token, index) => [token.line, right[index].line]);
}
