import { ParserRuleContext, TerminalNode } from "antlr4ng";
import { doc, util, type Doc } from "prettier";
import { grammarForId, type FlixLexerClass } from "./grammar.js";
import { ignoredDeclarationEnd, type Comment, type FlixRoot, type TokenInfo } from "./parse.js";
import { hasAdjacentRowComments, isRowLineComment, LINE_COMMENT_GAP } from "./comment-layout.js";

const { align, breakParent, conditionalGroup, group, indent, line, softline, hardline, join, ifBreak, lineSuffix, literalline } = doc.builders;
const { willBreak } = doc.utils;

type Node = ParserRuleContext | TerminalNode;

const isTerm = (n: Node | null | undefined): n is TerminalNode => n instanceof TerminalNode;
const ttype = (t: TerminalNode): number => t.symbol.type;
// Bundlers that pack both grammar trees rename the second `FooContext` to `FooContext2`.
const kind = (n: Node): string => (isTerm(n) ? "<token>" : n.constructor.name.replace(/Context\d*$/, ""));
const kids = (n: Node): Node[] => (isTerm(n) ? [] : ((n.children ?? []) as Node[]));

/** Flix 0.80 places types without a kind ascription inside a single-child rule. */
const withoutTypeWrapper = (n: Node): Node => {
    while (["UnascribedType", "TypeAndEffect", "OperationPlainType", "OperationTypeResult"].includes(kind(n)) && kids(n).length === 1) n = kids(n)[0];
    return n;
};

function isTupleLiteral(node: Node): boolean {
    while (!isTerm(node)) {
        if (kind(node) === "TuplePrimary") return true;
        const children = kids(node);
        if (children.length !== 1) return false;
        node = children[0];
    }
    return false;
}

function firstTerm(n: Node): TerminalNode | null {
    if (isTerm(n)) return n;
    for (const c of kids(n)) {
        const t = firstTerm(c);
        if (t) return t;
    }
    return null;
}

function lastTerm(n: Node): TerminalNode | null {
    if (isTerm(n)) return n;
    const cs = kids(n);
    for (let i = cs.length - 1; i >= 0; i--) {
        const t = lastTerm(cs[i]);
        if (t) return t;
    }
    return null;
}

/** Last terminal that precedes `n` in document order. */
function prevTerm(n: Node): TerminalNode | null {
    let cur: Node = n;
    while (cur.parent) {
        const sibs = kids(cur.parent as Node);
        for (let i = sibs.indexOf(cur) - 1; i >= 0; i--) {
            const t = lastTerm(sibs[i]);
            if (t) return t;
        }
        cur = cur.parent as Node;
    }
    return null;
}

/** First terminal that follows `n` in document order. */
function nextTerm(n: Node): TerminalNode | null {
    let cur: Node = n;
    while (cur.parent) {
        const sibs = kids(cur.parent as Node);
        for (let i = sibs.indexOf(cur) + 1; i < sibs.length; i++) {
            const t = firstTerm(sibs[i]);
            if (t) return t;
        }
        cur = cur.parent as Node;
    }
    return null;
}

/** Characters that make up user operators; two adjacent runs of them would lex as one token. */
const OP_CHARS = "+-*<>=!&|^$";

/** Brace lists printed without inner padding: `use A.{b, c}`, `List#{1, 2}`. */
const NO_PAD = new Set(["UseClause", "ImportClause", "CollectionLiteral"]);
/**
 * Record braces without inner padding (`{x = T}`, `{x = 1 | r}`), matching Flix
 * `flatPad`. Effect sets and schema braces keep a space. A single bare field
 * `{ x }` is parsed as RecordOperation but printed with padding like a block.
 * An open record that starts with `|` keeps a leading space only (`{ | a}`).
 */
const RECORD_NO_PAD = new Set(["RecordType", "RecordPattern", "RecordOperation"]);
/** Bracket lists whose items are separated by `;` rather than `,`. */
const SEMI_LISTS = new Set(["ForFragments", "ParYieldExpr"]);
/** Brace lists whose items are whole rules laid out one per line. */
const MEMBERS = new Set([
    "MatchRule", "CatchRule", "HandlerRule", "SelectRule", "NewBody", "EnumCase", "TraitMember",
    "InstanceMember", "OpDeclaration", "Declaration", "UsesOrImports", "DatalogConstraint",
]);
/** Rules shaped `head (= | =>) body`, laid out with the body hugged or indented. */
const EQ_BODY = new Set([
    "DefDeclaration", "ValDeclaration", "AliasDeclaration", "AssocTypeDeclaration", "LocalDefExpr",
    "HandlerRule", "NewBody", "MatchRule", "CatchRule", "SelectRule", "LetExpr", "LambdaExpr",
]);
const BINARY = new Set([
    "UserOpExpr", "AngledPlusExpr", "MultExpr", "AddExpr", "ConsExpr", "ConsPattern",
    "CompareExpr", "EqualityExpr", "AndExpr", "OrExpr",
]);
/** Own-separator nodes: they emit their trailing space or newline themselves. */
const SELF_SPACED = new Set(["DeclPrefix", "AnnotationList", "ModifierList"]);
/** Declaration blocks whose blank line after `{` stays, as in the built-in Flix formatter. */
const BLANK_AFTER_BRACE = new Set(["ModDeclaration", "TraitDeclaration", "InstanceDeclaration", "EffDeclaration", "StructDeclaration"]);
const DECLARATION_BLOCKS = new Set(["ModDeclaration", "TraitDeclaration", "InstanceDeclaration", "EffDeclaration"]);

type CachedBody = {
    doc: Doc;
    consumed: number[];
    lineStart: number[];
    handlerOpeners: number[];
    alignment: boolean;
};
type BodyDocCache = WeakMap<Map<number, TokenInfo>, WeakMap<Node, Map<string, CachedBody>>>;

export class Printer {
    hasAlignmentCandidates = false;
    private flat = 0;
    private consumed = new Set<number>();
    /** Tokens that start a line in the output, so own-line comments need no extra line break. */
    private lineStart = new Set<number>();
    private handlerArgumentOpeners = new Set<number>();
    /** When positive, single-statement blocks stay vertical. Used to measure a lambda hug that breaks its block. */
    private forceVerticalBlocks = 0;
    /** First token of the match-arm guard being printed; its operator chain indents one level deeper than the body. */
    private matchGuardStart: TerminalNode | null = null;
    /**
     * When positive, a trailing block comment that ends its source line does
     * not force a hard break. Match-arm alignment measures with this set so a
     * comment that moved to a line end is not treated differently on pass two.
     */
    private softTrailBreaks = 0;

    private readonly L: FlixLexerClass;
    private readonly OPEN_TO_CLOSE: Map<number, number>;
    private readonly HASH_COLLECTIONS: Set<number>;
    private readonly TIGHT_OPERATORS: Set<number>;
    private readonly BODY_ARROWS: Set<number>;
    private readonly CALL_LIKE: Set<number>;

    constructor(
        private root: FlixRoot,
        private printWidth: number,
        private tabWidth: number,
        private alignmentIndent?: ReadonlyMap<number, number>,
        private readonly bodyDocs: BodyDocCache = new WeakMap(),
    ) {
        const L = grammarForId(root.grammarId).Lexer;
        this.L = L;
        this.OPEN_TO_CLOSE = new Map([
            [this.L.LPAREN, this.L.RPAREN],
            [this.L.LBRACK, this.L.RBRACK],
            [this.L.LBRACE, this.L.RBRACE],
            [this.L.HASH_LBRACE, this.L.RBRACE],
            [this.L.HASH_LPAREN, this.L.RPAREN],
            [this.L.HASH_BAR, this.L.BAR_HASH],
        ]);
        this.HASH_COLLECTIONS = new Set([this.L.ARRAY_HASH, this.L.LIST_HASH, this.L.MAP_HASH, this.L.SET_HASH, this.L.VECTOR_HASH]);
        this.TIGHT_OPERATORS = new Set([this.L.ARROW_TIGHT, this.L.COLON_COLON_TIGHT]);
        this.BODY_ARROWS = new Set([this.L.EQUAL, this.L.ARROW_THICK_R, this.L.ARROW_WS]);
        this.CALL_LIKE = new Set([
            this.L.NAME_LOWERCASE, this.L.NAME_UPPERCASE, this.L.NAME_MATH, this.L.STATIC_UPPER, this.L.ANNOTATION, this.L.HOLE_NAMED,
            this.L.HOLE_VARIABLE, this.L.SUPER, this.L.CHECKED_CAST, this.L.CHECKED_ECAST, this.L.UNCHECKED_CAST,
        ]);
    }

    private isAccessDot(t: TerminalNode): boolean {
        return (ttype(t) === this.L.DOT || ttype(t) === this.L.DOT_WS) && kind(t.parent as Node) === "Dot";
    }

    // ------------------------------------------------------------------ tokens

    private src(t: TerminalNode): string {
        const s = t.symbol;
        if (s.type === this.L.EOF) return "";
        return this.root.codePoints.slice(s.start, s.stop + 1).join("");
    }

    private info(t: TerminalNode): TokenInfo | undefined {
        return this.root.info.get(t.symbol.tokenIndex);
    }

    private commentText(c: Comment): Doc {
        if (c.isLine) return c.text;
        const lines = c.text.split("\n");
        if (lines.length === 1) return c.text;
        if (lines.slice(1).every((l) => /^\s*\*/.test(l))) {
            return join(hardline, lines.map((l, i) => (i === 0 ? l : " " + l.trim())));
        }
        return join(literalline, lines);
    }

    private isFlixdoc(comment: Comment): boolean {
        return comment.isDoc;
    }

    private leadDoc(info: TokenInfo, closing: boolean, inlineGap = " "): Doc[] {
        const parts: Doc[] = [];
        info.lead.forEach((c, i) => {
            if (i > 0 && c.nl >= 2) parts.push(hardline);
            parts.push(this.commentText(c));
            parts.push(c.isLine || c.nlNext > 0 ? hardline : inlineGap);
        });
        // Flixdoc stays glued to the declaration (or its leading annotation).
        // Ordinary `//` headers may keep a blank line before the code.
        const last = info.lead.at(-1);
        if (info.lead.length > 0 && info.nlAfter >= 2 && !closing && !(last && this.isFlixdoc(last))) {
            parts.push(hardline);
        }
        return parts;
    }

    private trailDoc(info: TokenInfo, gap = " "): Doc[] {
        return info.trail.map((c) => {
            const comment = this.commentText(c);
            const spacing = gap && c.isLine && !c.isDoc ? LINE_COMMENT_GAP : gap;
            // Line comments (and their end-of-line placement) stay in a suffix so
            // they do not affect fit. Block comments always count toward width so
            // a comment that ends a line after the first pass is measured the same
            // way when it trailed with code on its right in the input.
            if (c.isLine) return lineSuffix([spacing, comment]);
            return [spacing, comment];
        });
    }

    private tokenLeadingDoc(t: TerminalNode): Doc[] {
        const info = this.info(t);
        const idx = t.symbol.tokenIndex;
        if (!info?.lead.length || this.consumed.has(idx)) return [];
        if (this.touchesTightOperator(t)) {
            // Keep adjacent block comments glued to `->` or `::`, and end line comments.
            return this.leadDoc(info, false, "");
        }
        // An own-line comment must start its own line even when a space was planned here.
        const before = !this.lineStart.has(idx) && info.lead[0].nl > 0 ? [hardline] : [];
        const previous = prevTerm(t);
        const touchesDot = this.isAccessDot(t) || (previous !== null && ttype(previous) === this.L.DOT && this.isAccessDot(previous));
        return [...before, ...this.leadDoc(info, false, touchesDot ? "" : " ")];
    }

    /** Print comments above an expression outside its fit group. */
    private takeLeadingOwnLineComments(t: TerminalNode | null): Doc[] {
        if (!t || (this.info(t)?.lead[0]?.nl ?? 0) === 0) return [];
        const leading = this.tokenLeadingDoc(t);
        this.consumed.add(t.symbol.tokenIndex);
        return leading;
    }

    /**
     * Leading comments before a match arm, including an inline block comment that is
     * still on the opener's line in the input. Those leave the measured head so arm
     * alignment matches the pass where the comment is already on its own line (#137).
     */
    private takeLeadingMatchArmComments(t: TerminalNode | null): Doc[] {
        if (!t) return [];
        const leading = this.tokenLeadingDoc(t);
        this.consumed.add(t.symbol.tokenIndex);
        return leading;
    }

    /** The token with its leading comments, without trailing comments. */
    private tokCore(t: TerminalNode): Doc {
        return [...this.tokenLeadingDoc(t), this.src(t)];
    }

    /**
     * A separator (`,` `;`) printed right after the token `prev`. When `prev` ends its line with a
     * comment and the separator has a trailing comment of its own, the two would fuse into one
     * comment at the end of the line; the separator's comments then go on lines of their own.
     */
    private separatorTok(prev: TerminalNode | null, sep: TerminalNode): Doc {
        const info = this.info(sep);
        if (prev === null || !this.hasLineTrail(prev) || !info || info.trail.length === 0) return this.tok(sep);
        return [this.tokCore(sep), info.trail.map((c) => [hardline, this.commentText(c)])];
    }

    private touchesTightOperator(t: TerminalNode): boolean {
        if (this.TIGHT_OPERATORS.has(ttype(t))) return true;
        const p = prevTerm(t);
        return p !== null && this.TIGHT_OPERATORS.has(ttype(p));
    }

    private tokTrail(t: TerminalNode): Doc {
        // `a.// c\nb`: the comment must touch the dot. Datalog terminators use whitespace instead.
        if (ttype(t) === this.L.DOT && this.isAccessDot(t)) {
            const info = this.info(t);
            return info ? this.trailDoc(info, "") : "";
        }
        const info = this.info(t);
        // A space before a glued line comment would change the operator token.
        const gap = this.TIGHT_OPERATORS.has(ttype(t)) ? "" : " ";
        return info ? this.trailDoc(info, gap) : "";
    }

    /**
     * A `//` comment (or a block comment that ends its line) ends the line: whatever follows
     * the token must start a new line. Soft trail breaks apply to measurement only. A source
     * newline between a block comment and a list separator is ignored: formatted output puts
     * the comment and comma on one line, and forcing a break here is not idempotent (#137).
     */
    private hasLineTrail(t: TerminalNode): boolean {
        return !!this.info(t)?.trail.some((c) =>
            c.isLine || (c.nlNext > 0 && !this.nextIsListSep(t) &&
                (this.softTrailBreaks === 0 || this.nextHasOwnLineComment(t))));
    }

    /**
     * Soft trail breaks apply to the measurement only: a block comment that ends its line still
     * forces the break when an own-line comment follows, so that comment stays on its own line.
     */
    private nextHasOwnLineComment(t: TerminalNode): boolean {
        const next = nextTerm(t);
        return next !== null && (this.info(next)?.lead.length ?? 0) > 0;
    }

    /** True when the next token is `,` or `;` (argument / collection separators). */
    private nextIsListSep(t: TerminalNode): boolean {
        const next = nextTerm(t);
        if (next === null) return false;
        const type = ttype(next);
        return type === this.L.COMMA || type === this.L.SEMI;
    }

    /**
     * What to print after `t`: `soft` (a space, a line, nothing), unless `t` carries a trailing
     * comment that ends its line. That comment is deferred to the end of the output line, so a
     * space here would let the following tokens move in front of it; a hard break (indented when
     * `indented`) flushes it where it was written.
     */
    private after(t: TerminalNode | null, soft: Doc, indented = false): Doc {
        if (t !== null && this.hasLineTrail(t)) return indented ? indent(hardline) : hardline;
        return soft;
    }

    tok(t: TerminalNode): Doc {
        return [this.tokCore(t), this.tokTrail(t)];
    }

    /** Own-line comments in front of a closing token, to be printed inside the block. */
    private takeClosingComments(t: TerminalNode): Doc[] {
        const info = this.info(t);
        if (!info || info.lead.length === 0 || this.consumed.has(t.symbol.tokenIndex)) return [];
        this.consumed.add(t.symbol.tokenIndex);
        const out: Doc[] = [];
        info.lead.forEach((c, i) => {
            if (i > 0 && c.nl >= 2) out.push(hardline);
            out.push(this.commentText(c));
            if (i < info.lead.length - 1) out.push(hardline);
        });
        return out;
    }

    /** Marks the first token of `n` as starting an output line. Call before printing `n`. */
    private ls<T extends Node>(n: T): T {
        const t = firstTerm(n);
        if (t) this.lineStart.add(t.symbol.tokenIndex);
        return n;
    }

    private blankBefore(t: TerminalNode | null): boolean {
        const info = t && this.info(t);
        if (!info) return false;
        return (info.lead.length > 0 ? info.lead[0].nl : info.nlAfter) >= 2;
    }

    private onNewLine(t: TerminalNode | null): boolean {
        const info = t && this.info(t);
        return !!info && info.nlBefore > 0;
    }

    private multiline(n: Node): boolean {
        const a = firstTerm(n);
        const b = lastTerm(n);
        return !!a && !!b && a.symbol.line !== b.symbol.line;
    }

    // ----------------------------------------------------------------- spacing

    private gap(a: TerminalNode, b: TerminalNode, parentKind: string): "" | " " {
        const ta = ttype(a);
        const tb = ttype(b);
        const sa = this.src(a);
        const sb = this.src(b);
        if (OP_CHARS.includes(sa.charAt(sa.length - 1)) && OP_CHARS.includes(sb.charAt(0))) return " ";
        if (ta === this.L.DOT_WS && this.isAccessDot(a)) {
            // An own-line comment already separates the dot from the next token.
            // A space before its hard break still counts toward Prettier's group fit.
            return (this.info(b)?.lead[0]?.nl ?? 0) > 0 ? "" : " ";
        }
        if (tb === this.L.COMMA || tb === this.L.SEMI || tb === this.L.RPAREN || tb === this.L.RBRACK || tb === this.L.COLON) return "";
        if (ta === this.L.LPAREN || ta === this.L.LBRACK || ta === this.L.HASH_LPAREN) return "";
        if (ta === this.L.DOT || ta === this.L.DOT_WS || tb === this.L.DOT || tb === this.L.DOT_WS) return "";
        if (ta === this.L.HASH || tb === this.L.HASH) return "";
        if (this.TIGHT_OPERATORS.has(ta) || this.TIGHT_OPERATORS.has(tb)) return "";
        if (tb === this.L.LBRACE && this.HASH_COLLECTIONS.has(ta)) return "";
        if ((tb === this.L.LPAREN || tb === this.L.LBRACK) && this.callLike(a)) return "";
        if (parentKind === "SignExpr" && (ta === this.L.PLUS || ta === this.L.MINUS)) return "";
        if ((parentKind === "UnaryType" || parentKind === "OperationUnaryType") && ta === this.L.TILDE) return "";
        if (parentKind === "InfixCallExpr") {
            if (ta === this.L.BACKTICK) return this.isOpeningBacktick(a) ? "" : " ";
            if (tb === this.L.BACKTICK) return this.isOpeningBacktick(b) ? " " : "";
        }
        if (parentKind === "PredicateAndArity" && (ta === this.L.SLASH || tb === this.L.SLASH)) {
            // A leading `/*` or `//` glued after `/` would start a line comment.
            const lead = this.info(b)?.lead[0];
            if (ta === this.L.SLASH && lead && lead.nl === 0 && lead.text.startsWith("/")) return " ";
            return "";
        }
        if (parentKind === "CaseSetType" && (ta === this.L.ANGLE_L || tb === this.L.ANGLE_R)) return "";
        if (parentKind === "PrimaryPattern" && ta === this.L.MINUS) return "";
        return " ";
    }

    private isOpeningBacktick(t: TerminalNode): boolean {
        const sibs = kids(t.parent as Node).filter((c) => isTerm(c) && ttype(c) === this.L.BACKTICK);
        return sibs[0] === t;
    }

    private callLike(a: TerminalNode): boolean {
        const t = ttype(a);
        if (this.CALL_LIKE.has(t)) return true;
        const pk = a.parent ? kind(a.parent as Node) : "";
        if (t === this.L.RPAREN) return pk === "ArgumentList" || pk === "ParenPrimary";
        if (t === this.L.RBRACK) return pk === "IndexExpr" || pk === "TypeArgs";
        // Operator definitions and imports: `def <><(a, b)`, `use A.{<><}`.
        const gp = a.parent?.parent ? kind(a.parent.parent as Node) : "";
        return (pk === "GenericOperator" || pk === "UserDefinedOperator") &&
            (gp === "DefinitionName" || gp === "UseName");
    }

    // ------------------------------------------------------------- sequences

    /** Prints `children` left to right, spacing tokens and grouping bracket pairs. */
    private seq(children: Node[], parentKind: string): Doc {
        const out: Doc[] = [];
        let prevTerm: TerminalNode | null = null;
        let prevChild: Node | null = null;
        let i = 0;
        while (i < children.length) {
            const ch = children[i];
            let piece: Doc;
            let first: TerminalNode | null;
            let last: TerminalNode | null;
            let step = 1;
            const close = isTerm(ch) && this.OPEN_TO_CLOSE.has(ttype(ch)) ? this.findClose(children, i) : -1;
            if (close > 0) {
                first = ch as TerminalNode;
                piece = [
                    this.takeLeadingOwnLineComments(first),
                    this.delimited(children, i, close, parentKind),
                ];
                last = children[close] as TerminalNode;
                step = close - i + 1;
            } else {
                piece = isTerm(ch) ? this.tok(ch) : this.print(ch);
                first = firstTerm(ch);
                last = lastTerm(ch);
            }
            if (prevTerm && first && !(prevChild && SELF_SPACED.has(kind(prevChild)))) {
                if (this.hasLineTrail(prevTerm)) {
                    // Match the cons-expression indent after a glued line comment on
                    // an access dot or a tight `::` (including in patterns). Wrap the
                    // next piece so own-line comments leading it stay indented too.
                    const indentContinuation =
                        (ttype(prevTerm) === this.L.DOT && this.isAccessDot(prevTerm)) ||
                        ttype(prevTerm) === this.L.COLON_COLON_TIGHT;
                    out.push(indentContinuation ? indent([hardline, piece]) : [hardline, piece]);
                    if (last) prevTerm = last;
                    prevChild = children[i + step - 1];
                    i += step;
                    continue;
                }
                const g = this.gap(prevTerm, first, parentKind);
                if (g) out.push(g);
            }
            out.push(piece);
            if (last) prevTerm = last;
            prevChild = children[i + step - 1];
            i += step;
        }
        return out;
    }

    private findClose(children: Node[], i: number): number {
        const open = ttype(children[i] as TerminalNode);
        const close = this.OPEN_TO_CLOSE.get(open)!;
        let depth = 0;
        for (let j = i + 1; j < children.length; j++) {
            const c = children[j];
            if (!isTerm(c)) continue;
            if (ttype(c) === open) depth++;
            else if (ttype(c) === close) {
                if (depth === 0) return j;
                depth--;
            }
        }
        return -1;
    }

    private splitOn(inner: Node[], sep: number): { items: Node[][]; seps: TerminalNode[] } {
        const items: Node[][] = [[]];
        const seps: TerminalNode[] = [];
        for (const n of inner) {
            if (isTerm(n) && ttype(n) === sep) {
                items.push([]);
                seps.push(n);
            } else {
                items[items.length - 1].push(n);
            }
        }
        return { items, seps };
    }

    private joinWithSeps(docs: Doc[], seps: Doc[], afters: Doc[]): Doc[] {
        return docs.flatMap((d, i) => (i < docs.length - 1 ? [d, seps[i], afters[i]] : [d]));
    }

    private hasComment(t: TerminalNode, ignoreTrailing = false, ignoreLead = false): boolean {
        const info = this.info(t);
        return !!info && ((!ignoreLead && info.lead.length > 0) ||
            (!ignoreTrailing && info.trail.length > 0));
    }

    /** Whether any token of `n` carries a comment. */
    private subtreeHasComment(n: Node): boolean {
        if (isTerm(n)) return this.hasComment(n);
        return kids(n).some((c) => this.subtreeHasComment(c));
    }

    /**
     * What separates `else` from a plain (not hugged) else branch. A line comment after `else` is
     * deferred to the end of the output line; when the branch holds comments of its own, they would
     * print in front of it and swap the order, so the branch starts on a new line.
     */
    private elseGap(elseTok: TerminalNode, elseNode: Node): Doc {
        const lineComment = !!this.info(elseTok)?.trail.some((c) => c.isLine);
        return lineComment && this.subtreeHasComment(elseNode) ? hardline : line;
    }

    /** Measure atoms and supported single-line map or record values. */
    private inlineWidth(n: Node, rowEnd: TerminalNode | null = null, extra?: "list" | "record",
        rowStart?: TerminalNode | null): number | undefined {
        // Leading comments on the row start sit before the measured column (map keys,
        // string atoms). Ignore them so an inline `/* c */` before the key on pass 1
        // matches the own-line lead after the opener wraps on pass 2 (#137).
        if (isTerm(n)) return this.hasComment(n, n === rowEnd, n === rowStart) ? undefined : util.getStringWidth(this.src(n));
        const cs = kids(n);
        if (cs.length === 1) return this.inlineWidth(cs[0], rowEnd, extra, rowStart);
        if (extra === "list" && kind(n) === "CollectionLiteral" && isTerm(cs[0]) && ttype(cs[0]) === this.L.LIST_HASH) {
            return this.flatListWidth(cs, rowEnd);
        }
        if (extra === "record" && kind(n) === "AddExpr") {
            const [left, operator, right] = cs;
            const leftWidth = this.inlineWidth(left);
            const rightWidth = this.inlineWidth(right, rowEnd);
            if (leftWidth !== undefined && rightWidth !== undefined && isTerm(operator) && !this.hasComment(operator)) {
                return leftWidth + this.src(operator).length + 2 + rightWidth;
            }
            return;
        }
        if (extra === "record" && kind(n) === "Qname") {
            if (cs.some((child) => this.inlineWidth(child, rowEnd) === undefined)) return;
            const printed = this.forkForRowEnd(lastTerm(n) === rowEnd ? rowEnd : null).print(n);
            const { formatted } = doc.printer.printDocToString(printed, {
                printWidth: this.printWidth, tabWidth: this.tabWidth,
            });
            if (/[\r\n]/.test(formatted)) return;
            return util.getStringWidth(formatted);
        }
        if (extra === "record" && kind(n) === "RecordSelectExpr" && cs.length === 3) {
            const [base, hash, field] = cs;
            const baseWidth = this.inlineWidth(base, null, "record");
            const fieldWidth = this.inlineWidth(field, rowEnd);
            if (baseWidth !== undefined && fieldWidth !== undefined && isTerm(hash) && !this.hasComment(hash)) {
                return baseWidth + 1 + fieldWidth;
            }
            return;
        }
        if (extra === "record" && kind(n) === "ApplyExpr" && cs.length === 2 && kind(cs[1]) === "ArgumentList") {
            const args = kids(cs[1]);
            if (args.length !== 2 || !args.every(isTerm)) return;
            const targetWidth = this.inlineWidth(cs[0], null, "record");
            if (targetWidth === undefined) return;
            const close = args[1] as TerminalNode;
            const printed = this.forkForRowEnd(close === rowEnd ? rowEnd : null).print(cs[1]);
            const { formatted } = doc.printer.printDocToString(printed, {
                printWidth: this.printWidth, tabWidth: this.tabWidth,
            });
            if (/[\r\n]/.test(formatted)) return;
            return targetWidth + util.getStringWidth(formatted);
        }
        if (kind(n) !== "PlainString" || !cs.every((t) => isTerm(t) && !this.hasComment(t, t === rowEnd, t === rowStart))) return;
        const spelling = (cs as TerminalNode[]).map((t) => this.src(t)).join("");
        if (!/[\t\r\n]/.test(spelling)) return util.getStringWidth(spelling);
    }

    private flatListWidth(children: Node[], rowEnd: TerminalNode | null): number | undefined {
        const tokens = [children[0], children[1], children[children.length - 1]];
        if (tokens.some((token) => !isTerm(token) || this.hasComment(token, token === rowEnd))) return;
        let width = "List#{}".length;
        if (children.length === 3) return width;

        const { items, seps } = this.splitOn(children.slice(2, -1), this.L.COMMA);
        if (seps.some((separator) => this.hasComment(separator))) return;
        for (const item of items) {
            if (item.length !== 1) return;
            const itemWidth = this.inlineWidth(item[0]);
            if (itemWidth === undefined) return;
            width += itemWidth;
        }
        return width + 2 * seps.length;
    }

    // Keep a direct row annotation in the group. Classify a comment
    // moved by separatorTok the same way on the first and second passes.
    private alignmentGroups<T>(
        items: T[],
        first: (item: T) => TerminalNode | null,
        seps?: TerminalNode[],
        last?: (item: T) => TerminalNode | null,
    ): T[][] {
        const groups: T[][] = [];
        let group: T[] = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const token = first(item);
            const prevSep = seps && i > 0 ? seps[i - 1] : null;
            const prevLast = last && i > 0 ? last(items[i - 1]) : null;
            const sepBoundary = prevSep !== null && prevLast !== null && this.hasLineTrail(prevLast) &&
                this.info(prevSep)?.trail.some((comment) => !isRowLineComment(comment));
            const info = token !== null ? this.info(token) : undefined;
            const splitBefore = group.length > 0 && (
                this.blankBefore(token) ||
                (info?.lead.length && !hasAdjacentRowComments(info)) ||
                sepBoundary
            );
            if (splitBefore) {
                groups.push(group);
                group = [];
            }
            group.push(item);
        }
        if (group.length) groups.push(group);
        return groups;
    }

    private alignEntries(items: Node[][], seps: TerminalNode[], layoutId: symbol): Doc[] | undefined {
        if (this.flat > 0 || items.length < 2) return;
        const rows = [];
        for (const item of items) {
            if (item.length !== 1) return;
            const entryKind = kind(item[0]);
            if (entryKind !== "MapEntry" && entryKind !== "RecordOpField") return;
            const [left, delimiter, right, ...rest] = kids(item[0]);
            const expected = entryKind === "MapEntry" ? this.L.ARROW_THICK_R : this.L.EQUAL;
            if (rest.length || !right || !isTerm(delimiter) || ttype(delimiter) !== expected || this.hasComment(delimiter)) return;
            const leftWidth = this.inlineWidth(left, null, undefined, firstTerm(left));
            // Suffix comments stay with their entry and take no space in the code columns.
            const end = lastTerm(right);
            const rightWidth = this.inlineWidth(right, end, entryKind === "MapEntry" ? "list" : "record");
            if (leftWidth === undefined || rightWidth === undefined) return;
            rows.push({ left, delimiter, right, end, leftWidth, rightWidth });
        }

        const column = rows.reduce((max, row) => Math.max(max, row.leftWidth), 0);
        const shortest = rows.reduce((min, row) => Math.min(min, row.leftWidth), column);
        const padding = column - shortest;
        if (padding === 0) return;
        this.hasAlignmentCandidates = true;
        const measured = rows.map(({ delimiter, rightWidth }, i) =>
            column + this.src(delimiter).length + 2 + rightWidth + (seps[i] ? 1 : 0) +
            this.rowIndent(delimiter),
        );
        if (measured.some((width) => width > this.printWidth)) return;

        return rows.map(({ left, delimiter, right, leftWidth }) => [
            this.print(this.ls(left)),
            ifBreak(" ".repeat(column - leftWidth + 1), " ", { groupId: layoutId }),
            this.tok(delimiter),
            " ",
            this.print(right),
        ]);
    }

    private rowIndent(delimiter: TerminalNode): number {
        return this.alignmentIndent?.get(delimiter.symbol.tokenIndex) ?? 2 * this.tabWidth;
    }

    private printListItem(item: Node[], parentKind: string): Doc {
        if (item.length === 0) return "";
        const [field, bar, ...base] = item;
        this.ls(field);
        const hasRowTail = parentKind === "RecordOperation" || parentKind === "RecordType" ||
            parentKind === "RecordPattern" || parentKind === "TupleType" ||
            parentKind === "SchemaType" || parentKind === "SchemaRowType";
        if (this.flat === 0 && hasRowTail && isTerm(bar) && ttype(bar) === this.L.BAR && !this.hasComment(bar)) {
            return [
                this.print(field),
                group([this.after(lastTerm(field), line), this.seq([bar, ...base], parentKind)]),
            ];
        }
        return this.seq(item, parentKind);
    }

    /** Prints `open inner close` with its items laid out as a list or as vertical members. */
    private delimited(children: Node[], i: number, j: number, parentKind: string, groupList = true): Doc {
        const open = children[i] as TerminalNode;
        const close = children[j] as TerminalNode;
        const inner = children.slice(i + 1, j);
        const openType = ttype(open);
        const braces = openType === this.L.LBRACE || openType === this.L.HASH_LBRACE || openType === this.L.HASH_BAR;
        // Bare `{ x }` is RecordOperation in the grammar; Flix still prints it with padding.
        const recordFields = inner.filter((n) => !isTerm(n) && kind(n) === "RecordOpField");
        const recordHasBar = inner.some((n) => isTerm(n) && ttype(n) === this.L.BAR);
        const blockLikeRecord = parentKind === "RecordOperation" && !recordHasBar && recordFields.length === 1 &&
            kids(recordFields[0]).every((n) => !isTerm(n) || (ttype(n) !== this.L.EQUAL && ttype(n) !== this.L.PLUS && ttype(n) !== this.L.MINUS));
        const wantsNoPad = (NO_PAD.has(parentKind) || RECORD_NO_PAD.has(parentKind)) && !blockLikeRecord;
        // Open record `{ | a}`: Flix keeps a space after `{` only, not before `}`.
        const firstInner = inner.length > 0 ? firstTerm(inner[0]) : null;
        const openRecordBar = wantsNoPad && RECORD_NO_PAD.has(parentKind) && firstInner !== null && ttype(firstInner) === this.L.BAR;
        const padLeading = braces && (!wantsNoPad || openRecordBar);
        const padTrailing = braces && !wantsNoPad;
        const comments = this.takeClosingComments(close);
        const closeCore = this.tokCore(close);
        const closeTrail = this.tokTrail(close);
        const closeDoc = closeCore;

        if (inner.length === 0 && comments.length === 0) {
            const openDoc = this.tok(open);
            if (this.hasLineTrail(open)) return [openDoc, hardline, closeCore, closeTrail];
            return [openDoc, closeCore, closeTrail];
        }
        const preserveBlankAfterOpen = openType === this.L.LBRACE && BLANK_AFTER_BRACE.has(parentKind);
        const enumBody = openType === this.L.LBRACE && parentKind === "EnumDeclarationTail";
        const openTrail = enumBody ? this.info(open)?.trail ?? [] : [];
        const lastOpenComment = openTrail.at(-1);
        // A gap after an opener comment separates body content. It is not an
        // opening blank line, which enums drop.
        const moveOpenComments = lastOpenComment?.isLine && !this.isFlixdoc(lastOpenComment) &&
            lastOpenComment.nlNext >= 2;
        const openDoc = moveOpenComments ? this.tokCore(open) : this.tok(open);
        // The closing token owns all comments on the next pass in a comment-only
        // body. Match the one-comment-per-line layout of takeClosingComments.
        const bodyHeader = moveOpenComments
            ? [
                join(inner.length === 0 ? hardline : " ", openTrail.map((comment) => this.commentText(comment))),
                hardline, hardline,
            ]
            : [];
        if (inner.length === 0 && comments.length > 0) {
            // Comment-only braces/parens: the first comment belongs to the closing
            // token. Break once after the opener.
            // Keep a source blank only for declaration braces (BLANK_AFTER_BRACE).
            // Expression braces, schema #{…}, and (…)/parameter lists drop it,
            // matching flix format.
            const keepSourceBlank = preserveBlankAfterOpen && this.blankBefore(close);
            const blankAfterOpen = keepSourceBlank ? hardline : "";
            return [openDoc, indent([hardline, blankAfterOpen, bodyHeader, comments]), hardline, closeCore, closeTrail];
        }

        const leadingSline = padLeading ? line : softline;
        const trailingSline = padTrailing ? line : softline;
        const flatLeading: Doc = this.flat > 0 ? (padLeading ? " " : "") : leadingSline;
        const flatTrailing: Doc = this.flat > 0 ? (padTrailing ? " " : "") : trailingSline;
        const innerLast = inner.length > 0 ? lastTerm(inner[inner.length - 1]) : null;
        const firstSline = this.after(open, flatLeading);
        const compactHandlerClose = this.handlerArgumentOpeners.has(open.symbol.tokenIndex) && comments.length === 0;
        const lastSline = this.after(innerLast, compactHandlerClose ? "" : flatTrailing);
        const tail: Doc[] = comments.length > 0 ? [hardline, ...comments] : [];

        const ruleKids = inner.filter((n) => !isTerm(n));
        const isMembers =
            (openType === this.L.LBRACE || openType === this.L.HASH_LBRACE) &&
            ruleKids.length > 0 &&
            ruleKids.every((n) => MEMBERS.has(kind(n))) &&
            inner.every((n) => !isTerm(n) || ttype(n) === this.L.COMMA);
        const sourceMultiline = open.symbol.line !== close.symbol.line;

        if (isMembers || (parentKind === "StructDeclaration" && openType === this.L.LBRACE)) {
            const structSplit = parentKind === "StructDeclaration" ? this.splitOn(inner, this.L.COMMA) : null;
            const entries = structSplit ? structSplit.items.filter((x) => x.length > 0) : [];
            if (!structSplit) {
                for (const rule of ruleKids) {
                    const previous = entries.at(-1);
                    const first = firstTerm(rule);
                    const last = previous && lastTerm(previous[previous.length - 1]);
                    if (kind(rule) === "EnumCase" && previous && last && ttype(last) === this.L.COMMA &&
                        first && ttype(first) === this.L.NAME_UPPERCASE) previous.push(rule);
                    else entries.push([rule]);
                }
            }
            const trailingComma = parentKind === "StructDeclaration" && isTerm(inner[inner.length - 1]);
            const layoutId = Symbol();
            const entryDocs = this.alignMatchRules(ruleKids, layoutId) ?? entries.map((entry) => {
                if (entry.length > 1 && kind(entry[0]) === "EnumCase") {
                    const first = this.ls(entry[0]);
                    // An opener comment leads the first case on the next pass.
                    // Keep its hardlines outside the group that fits the cases.
                    return [
                        this.takeLeadingOwnLineComments(firstTerm(first)),
                        group([
                            this.print(first),
                            indent(entry.slice(1).map((item, i) => [
                                this.after(lastTerm(entry[i]), line), this.print(this.ls(item)),
                            ])),
                        ]),
                    ];
                }
                return this.seq([this.ls(entry[0]), ...entry.slice(1)], kind(entry[0]));
            });
            const docs: Doc[] = [];
            entries.forEach((entry, k) => {
                const node = entry[0];
                if (k > 0) {
                    const blank = this.blankBefore(firstTerm(node));
                    const prevLast = lastTerm(entries[k - 1][entries[k - 1].length - 1]);
                    docs.push(sourceMultiline || blank ? hardline : this.after(structSplit ? structSplit.seps[k - 1] : prevLast, line));
                    if (blank) docs.push(hardline);
                }
                docs.push(entryDocs[k]);
                if (structSplit && (k < entries.length - 1 || trailingComma)) {
                    docs.push(this.separatorTok(lastTerm(entry[entry.length - 1]), structSplit.seps[k]));
                }
            });
            const vertical = sourceMultiline || comments.length > 0;
            const blankAfterOpen = sourceMultiline && preserveBlankAfterOpen &&
                this.blankBefore(firstTerm(entries[0][0]));
            return [group([
                openDoc, indent([vertical ? hardline : firstSline, blankAfterOpen ? hardline : "", bodyHeader, docs, tail]),
                vertical ? hardline : lastSline, closeDoc,
            ], { id: layoutId, shouldBreak: vertical }), closeTrail];
        }

        const sepType = SEMI_LISTS.has(parentKind) ? this.L.SEMI : this.L.COMMA;
        const split = this.splitOn(inner, sepType);
        let items = split.items;
        let trailingTok: TerminalNode | null = null;
        if (items.length > 1 && items[items.length - 1].length === 0) {
            items = items.slice(0, -1);
            trailingTok = split.seps[split.seps.length - 1];
        }
        const collection = children[i - 1];
        const isMap = parentKind === "CollectionLiteral" && isTerm(collection) && ttype(collection) === this.L.MAP_HASH;
        const tupleRows = parentKind === "CollectionLiteral" && !isMap &&
            items.length > 1 && items.every((item) => item.length === 1 && isTupleLiteral(item[0]));
        const layoutId = Symbol();
        const alignable = isMap || parentKind === "RecordOperation";
        const mayAlign = alignable &&
            !this.hasComment(open) && !this.hasComment(close, true) &&
            !split.seps.some((t) => this.hasComment(t, true));
        let offset = 0;
        let aligned = false;
        const groups = mayAlign
            ? this.alignmentGroups(
                items,
                (it) => it[0] ? firstTerm(it[0]) : null,
                split.seps,
                (it) => it.length > 0 ? lastTerm(it[it.length - 1]) : null,
            )
            : [items];
        // Syntax decides whether a final brace-closed argument can hug. A
        // trailing lambda also needs room on the line where the call starts.
        const lastItem = items[items.length - 1];
        const lastTok = lastItem.length > 0 ? lastTerm(lastItem[lastItem.length - 1]) : null;
        const finalArgument = lastItem[0] && kind(lastItem[0]) === "Argument" ? kids(lastItem[0])[0] : undefined;
        // A comment at any boundary (opener, separator, first or last token of an argument) needs the
        // line break or space the group layout provides; hugging would move it past the call.
        const boundaryTokens = [
            open,
            ...split.seps,
            ...items.flatMap((it) => (it.length > 0 ? [firstTerm(it[0]), lastTerm(it[it.length - 1])] : [])),
        ];
        const commentAtBoundary = boundaryTokens.some((t) => t !== null && this.hasComment(t));
        // Records must not hug: a nested `{...}` field would otherwise keep the
        // whole record on one line and overflow. Calls/collections still may.
        const hugCandidate =
            !padLeading && !RECORD_NO_PAD.has(parentKind) && comments.length === 0 && !commentAtBoundary &&
            sepType === this.L.COMMA && lastTok !== null && ttype(lastTok) === this.L.RBRACE &&
            !items.slice(0, -1).some((it) => it.length > 0 && lastTerm(it[it.length - 1]) !== null && ttype(lastTerm(it[it.length - 1])!) === this.L.RBRACE);
        const canRelaxLambda = hugCandidate && finalArgument && kind(finalArgument) === "LambdaExpr";
        // Hug alternatives are built from copies that have not yet taken the comments, so
        // both alternatives see the same comments and line starts as the broken form.
        const blockPrinter = canRelaxLambda ? this.forkForVerticalBlocks() : undefined;
        // Soften EOL block-comment trails in the lambda head (params / match pattern) so
        // hug fit matches across passes. Bodies after => / -> clear softTrailBreaks, so
        // those comments keep their line breaks when the soft docs are printed.
        const hugMeasurePrinter = canRelaxLambda ? this.forkForHugMeasure() : undefined;
        const docs = groups.flatMap((rows) => {
            const formatted = mayAlign ? this.alignEntries(rows, split.seps.slice(offset, offset + rows.length), layoutId) : undefined;
            offset += rows.length;
            aligned ||= formatted !== undefined;
            return formatted ?? rows.map((item) => this.printListItem(item, parentKind));
        });
        const itemLast = (it: Node[]): TerminalNode | null => (it.length > 0 ? lastTerm(it[it.length - 1]) : null);
        const sepDocs = split.seps.slice(0, docs.length - 1).map((t, k) => this.separatorTok(itemLast(items[k]), t));
        // After a separator the next item starts on a new line if a comment ends the line there.
        const sepAfters = split.seps.slice(0, docs.length - 1).map((t, k) => {
            const next = items[k + 1][0];
            if ((alignable || tupleRows) && next && this.blankBefore(firstTerm(next))) return [hardline, hardline];
            return this.hasLineTrail(t) || (itemLast(items[k]) !== null && this.hasLineTrail(itemLast(items[k])!))
                ? hardline : this.flat > 0 ? " " : line;
        });

        const matchCallback = canRelaxLambda && kind(kids(finalArgument).at(-1)!) === "MatchExpr" &&
            willBreak(docs[docs.length - 1]);
        const huggable = hugCandidate && !(items.length > 1 && matchCallback) && !docs.slice(0, -1).some(willBreak);
        let hugged: Doc | undefined;
        let huggedBroken: Doc | undefined;
        if (huggable) {
            if (hugMeasurePrinter) {
                const hugDocs = [...docs.slice(0, -1), hugMeasurePrinter.printListItem(lastItem, parentKind)];
                hugged = [openDoc, this.joinWithSeps(hugDocs, sepDocs, sepDocs.map(() => " ")), closeDoc];
                if (blockPrinter) {
                    blockPrinter.softTrailBreaks = this.softTrailBreaks + 1;
                    const brokenDocs = [...docs.slice(0, -1), blockPrinter.printListItem(lastItem, parentKind)];
                    huggedBroken = [openDoc, this.joinWithSeps(brokenDocs, sepDocs, sepDocs.map(() => " ")), closeDoc];
                }
            } else {
                hugged = [openDoc, this.joinWithSeps(docs, sepDocs, sepDocs.map(() => " ")), closeDoc];
            }
        }
        if (hugged && (!finalArgument || kind(finalArgument) !== "LambdaExpr" || !groupList)) {
            return [hugged, closeTrail];
        }

        const list: Doc[] = this.joinWithSeps(docs, sepDocs, sepAfters);
        if (trailingTok) {
            const ti = this.info(trailingTok);
            const quiet = !ti || (ti.lead.length === 0 && ti.trail.length === 0);
            list.push(quiet ? ifBreak(this.src(trailingTok), "") : this.tok(trailingTok));
        }
        list.push(...tail);
        // Keep a source-broken `{` body vertical for padded braces and for
        // no-pad record `{...}` forms. Do not use `wantsNoPad` alone:
        // CollectionLiteral braces are also no-pad (`Array#{...}`) and should
        // still flatten when short enough.
        const preserveMultiline =
            ((padLeading || RECORD_NO_PAD.has(parentKind)) && openType === this.L.LBRACE) ||
            (isMap && aligned);
        const innerFirst = inner.length > 0 ? firstTerm(inner[0]) : null;
        const forceBreak = preserveMultiline && this.flat === 0 &&
            innerFirst !== null && innerFirst.symbol.line > open.symbol.line;
        const contents: Doc = [
            openDoc, indent([firstSline, list]), trailingTok && this.hasLineTrail(trailingTok) ? hardline : lastSline, closeDoc,
        ];
        if (hugged) {
            // A conditional group's alternatives do not propagate forced
            // breaks. Preserve the enclosing layout of a multiline callback.
            const propagateBreak = willBreak(hugged) ? breakParent : "";
            return [conditionalGroup(huggedBroken ? [hugged, huggedBroken, contents] : [hugged, contents], { id: layoutId }), propagateBreak, closeTrail];
        }
        return [
            groupList ? group(contents, { id: layoutId, shouldBreak: forceBreak || comments.length > 0 }) : contents,
            closeTrail,
        ];
    }

    private forkPrinter(): Printer {
        const printer = new Printer(this.root, this.printWidth, this.tabWidth, this.alignmentIndent, this.bodyDocs);
        printer.flat = this.flat;
        printer.forceVerticalBlocks = this.forceVerticalBlocks;
        printer.softTrailBreaks = this.softTrailBreaks;
        printer.consumed = new Set(this.consumed);
        printer.lineStart = new Set(this.lineStart);
        printer.handlerArgumentOpeners = new Set(this.handlerArgumentOpeners);
        return printer;
    }

    /** Ignore a row-end trail that may move to the following comma on the next pass. */
    private forkForRowEnd(rowEnd: TerminalNode | null): Printer {
        const printer = this.forkPrinter();
        const info = rowEnd && this.info(rowEnd);
        if (rowEnd && info?.trail.length) {
            printer.root = { ...this.root, info: new Map(this.root.info) };
            printer.root.info.set(rowEnd.symbol.tokenIndex, { ...info, trail: [] });
        }
        return printer;
    }

    private forkForVerticalBlocks(): Printer {
        const printer = this.forkPrinter();
        printer.forceVerticalBlocks = this.forceVerticalBlocks + 1;
        return printer;
    }

    /** Soften EOL block-comment trails in a lambda head (params / match pattern). */
    private forkForHugMeasure(): Printer {
        const printer = this.forkPrinter();
        printer.softTrailBreaks = this.softTrailBreaks + 1;
        return printer;
    }

    // ------------------------------------------------------------- dispatch

    print(n: Node): Doc {
        if (isTerm(n)) return this.tok(n);
        return this.isPipeCallbackBody(n) ? this.printCachedBody(n) : this.printUncached(n);
    }

    private printUncached(n: ParserRuleContext): Doc {
        const k = kind(n);
        if (k === "Declaration") {
            const end = ignoredDeclarationEnd(this.root, n);
            if (end !== undefined) {
                const first = firstTerm(n)!;
                const raw = this.root.codePoints.slice(first.symbol.start, end).join("");
                return [this.tokenLeadingDoc(first), join(literalline, raw.split("\n"))];
            }
        }
        if (EQ_BODY.has(k) && this.hasBodyArrow(n)) return this.printEqBody(n);
        if (BINARY.has(k)) return this.printBinary(n);
        switch (k) {
            case "CompilationUnit": return this.printUnit(n);
            case "ArrowType": return this.printArrowType(n);
            case "OperationArrowType": return this.printArrowType(n);
            case "Statement": return this.printStatement(n);
            case "UseExpr": return this.printUseExpr(n);
            case "Block": return this.printBlock(n);
            case "MatchLambdaExpr": return this.printMatchLambda(n);
            case "IfExpr": return this.printIf(n);
            case "ForeachExpr": return this.printForeach(n);
            case "ForYieldExpr": return this.printForYield(n);
            case "ParYieldExpr": return this.printParYield(n);
            case "FixpointExpr": return this.printFixpoint(n);
            case "WithClause": return this.printWithClause(n);
            case "DatalogConstraint": return this.printConstraint(n);
            case "RunWithExpr": return this.printRunWith(n);
            case "DefDeclaration":
            case "OpDeclaration": return this.printSignature(n, kids(n));
            case "DeclPrefix": return this.seq(kids(n), k);
            case "AnnotationList": return this.printAnnotations(n);
            case "ModifierList": return kids(n).map((m) => [this.print(m), this.after(lastTerm(m), " ")]);
            case "PlainString":
            case "InterpolatedString": return this.printString(n);
            case "DebugPrimary": return kids(n).map((c) => this.print(c));
            default: return this.seq(kids(n), k);
        }
    }

    printRoot(): Doc {
        return this.print(this.root.tree);
    }

    private printUnit(n: ParserRuleContext): Doc {
        const cs = kids(n);
        const eof = cs[cs.length - 1] as TerminalNode;
        const items = cs.slice(0, -1);
        const itemDocs = items.map((it) => this.print(this.ls(it)));
        const docs: Doc[] = [];
        items.forEach((it, k) => {
            if (k > 0) {
                const blank = this.blankBefore(firstTerm(it));
                docs.push(hardline);
                if (blank) docs.push(hardline);
            }
            docs.push(itemDocs[k]);
        });
        const info = this.info(eof);
        if (info && info.lead.length > 0) {
            if (items.length > 0) {
                docs.push(hardline);
                if (this.blankBefore(eof)) docs.push(hardline);
            }
            info.lead.forEach((c, i) => {
                if (i > 0) docs.push(hardline, ...(c.nl >= 2 ? [hardline] : []));
                docs.push(this.commentText(c));
            });
        }
        if (info) docs.push(...this.trailDoc(info));
        return docs.length > 0 ? [docs, hardline] : "";
    }

    // ------------------------------------------------------------ statements

    private statementParts(n: ParserRuleContext): { expr: Node; semi: TerminalNode | null }[] {
        const cs = kids(n);
        const parts: { expr: Node; semi: TerminalNode | null }[] = [];
        for (const c of cs) {
            if (isTerm(c)) {
                if (parts.length > 0) parts[parts.length - 1].semi = c;
            } else {
                parts.push({ expr: c, semi: null });
            }
        }
        return parts;
    }

    private printParts(parts: { expr: Node; semi: TerminalNode | null }[], from: number): Doc[] {
        const out: Doc[] = [];
        for (let k = from; k < parts.length; k++) {
            if (k > from) {
                out.push(hardline);
                if (this.blankBefore(firstTerm(parts[k].expr))) out.push(hardline);
            }
            out.push(this.print(this.ls(parts[k].expr)));
            if (parts[k].semi) out.push(this.separatorTok(lastTerm(parts[k].expr), parts[k].semi!));
        }
        return out;
    }

    private printStatement(n: ParserRuleContext): Doc {
        return this.printParts(this.statementParts(n), 0);
    }

    private printUseExpr(n: ParserRuleContext): Doc {
        const children = kids(n);
        if (this.flat > 0) return this.seq(children, kind(n));
        const [clause, semi, expr] = children;
        return [
            this.print(clause), this.separatorTok(lastTerm(clause), semi as TerminalNode),
            hardline, ...this.restSeparator(expr), this.print(this.ls(expr)),
        ];
    }

    private isMultiStatement(n: ParserRuleContext): boolean {
        const parts = this.statementParts(n);
        return parts.length > 1 || (parts.length === 1 && ["LetExpr", "LocalDefExpr", "UseExpr"].includes(kind(parts[0].expr)));
    }

    /** A single-argument pipeline callback body is printed in multiple alternatives. */
    private isPipeCallbackBody(n: Node): boolean {
        const lambda = n.parent as Node | null;
        if (!lambda || kind(lambda) !== "LambdaExpr") return false;
        const argument = lambda.parent as Node | null;
        const args = argument?.parent as Node | null;
        const call = args?.parent as Node | null;
        const pipe = call?.parent as Node | null;
        if (!pipe) return false;
        return this.compactPipeParts(pipe)?.body === n;
    }

    /** Reuse a callback body document across alternative printers with the same relevant state. */
    private printCachedBody(n: ParserRuleContext): Doc {
        // Every parsed expression has a first and last terminal.
        const first = firstTerm(n)!.symbol.tokenIndex;
        const last = lastTerm(n)!.symbol.tokenIndex;
        let roots = this.bodyDocs.get(this.root.info);
        if (!roots) {
            roots = new WeakMap();
            this.bodyDocs.set(this.root.info, roots);
        }
        let entries = roots.get(n);
        if (!entries) {
            entries = new Map();
            roots.set(n, entries);
        }
        const relevant = (set: Set<number>): string => [...set].filter((index) => index >= first && index <= last).sort((a, b) => a - b).join(",");
        const key = [this.flat > 0, this.forceVerticalBlocks > 0, this.softTrailBreaks > 0,
            this.matchGuardStart?.symbol.tokenIndex ?? -1, relevant(this.consumed),
            relevant(this.lineStart), relevant(this.handlerArgumentOpeners)].join("|");
        const cached = entries.get(key);
        if (cached) {
            cached.consumed.forEach((index) => this.consumed.add(index));
            cached.lineStart.forEach((index) => this.lineStart.add(index));
            cached.handlerOpeners.forEach((index) => this.handlerArgumentOpeners.add(index));
            this.hasAlignmentCandidates ||= cached.alignment;
            return cached.doc;
        }
        const consumed = new Set(this.consumed);
        const lineStart = new Set(this.lineStart);
        const handlerOpeners = new Set(this.handlerArgumentOpeners);
        const value = this.printUncached(n);
        entries.set(key, {
            doc: value,
            consumed: [...this.consumed].filter((index) => !consumed.has(index)),
            lineStart: [...this.lineStart].filter((index) => !lineStart.has(index)),
            handlerOpeners: [...this.handlerArgumentOpeners].filter((index) => !handlerOpeners.has(index)),
            alignment: this.hasAlignmentCandidates,
        });
        return value;
    }

    private printBlock(n: ParserRuleContext): Doc {
        const cs = kids(n);
        const open = cs[0] as TerminalNode;
        const close = cs[cs.length - 1] as TerminalNode;
        const stmt = cs.length === 3 ? (cs[1] as ParserRuleContext) : null;
        const comments = this.takeClosingComments(close);
        if (!stmt && comments.length === 0) return [this.tok(open), this.tok(close)];
        const body: Doc[] = [];
        if (stmt) body.push(this.print(stmt));
        if (comments.length > 0) body.push(...(stmt ? [hardline, ...comments] : comments));
        const vertical =
            comments.length > 0 ||
            this.forceVerticalBlocks > 0 ||
            open.symbol.line !== close.symbol.line ||
            (stmt !== null && this.isMultiStatement(stmt));
        // The closing brace's trailing comment follows the group: inside it, its forced line break
        // would expand a block that otherwise fits on one line.
        const closeCore = this.tokCore(close);
        const closeTrail = this.tokTrail(close);
        if (vertical) return [this.tok(open), indent([hardline, body]), hardline, closeCore, closeTrail];
        return [group([this.tok(open), indent([line, body]), line, closeCore]), closeTrail];
    }

    // --------------------------------------------------------------- if / body

    private isBlockExpr(n: Node): boolean {
        const cs = kids(n);
        if (kind(n) === "PrimaryExpression" && cs.length === 1) return this.isBlockExpr(cs[0]);
        if (kind(n) === "BlockPrimary") return true;
        if (kind(n) === "Expr" || kind(n) === "PrimaryExpr") return cs.length === 1 && this.isBlockExpr(cs[0]);
        return false;
    }

    /**
     * `match pattern -> body`. Same spacing as seq, but hug soft-trail applies only to the
     * pattern so an EOL block comment there does not change the printed arrow or body.
     */
    private printMatchLambda(n: ParserRuleContext): Doc {
        const cs = kids(n);
        if (this.softTrailBreaks === 0 || cs.length < 4) return this.seq(cs, kind(n));
        const head = this.seq(cs.slice(0, 2), kind(n));
        const soft = this.softTrailBreaks;
        this.softTrailBreaks = 0;
        try {
            const patLast = lastTerm(cs[1]);
            const arrow = cs[2] as TerminalNode;
            const bodyFirst = firstTerm(cs[3]);
            return [
                head,
                this.after(patLast, patLast && bodyFirst ? this.gap(patLast, arrow, kind(n)) : " "),
                this.tok(arrow),
                this.after(arrow, bodyFirst ? this.gap(arrow, bodyFirst, kind(n)) : " "),
                this.print(cs[3]),
            ];
        } finally {
            this.softTrailBreaks = soft;
        }
    }

    private printIf(n: ParserRuleContext, groupChain = true): Doc {
        const cs = kids(n);
        // IF LPAREN expr RPAREN expr (ELSE expr)?
        const ifTok = cs[0] as TerminalNode;
        const closeParen = cs[3] as TerminalNode;
        const head: Doc = [this.tok(ifTok), this.after(ifTok, " ", true), this.delimited(cs, 1, 3, "IfExpr")];
        const thenNode = cs[4];
        const elseTok = cs[5] as TerminalNode | undefined;
        const elseNode = cs[6];
        const thenHug = this.isBlockExpr(thenNode);
        const thenDoc = this.print(thenHug ? thenNode : this.ls(thenNode));
        const hugs = (e: Node) => this.isBlockExpr(e) || kind(e) === "IfExpr";
        const thenLast = lastTerm(thenNode);
        if (thenHug) {
            const parts: Doc[] = [head, this.after(closeParen, " ", true), thenDoc];
            if (elseTok) {
                parts.push(this.after(thenLast, " "), this.tok(elseTok));
                const elseDoc = this.print(hugs(elseNode) ? elseNode : this.ls(elseNode));
                parts.push(hugs(elseNode) ? [this.after(elseTok, " ", true), elseDoc] : group(indent([this.elseGap(elseTok, elseNode), elseDoc])));
            }
            return parts;
        }
        const parts: Doc[] = [head, indent([this.after(closeParen, line), thenDoc])];
        if (elseTok) {
            this.lineStart.add(elseTok.symbol.tokenIndex); // a line break precedes `else` here
            const elseDoc = kind(elseNode) === "IfExpr" ? this.printIf(elseNode as ParserRuleContext, false) :
                this.print(hugs(elseNode) ? elseNode : this.ls(elseNode));
            parts.push(this.after(thenLast, line), this.tok(elseTok), hugs(elseNode) ? [this.after(elseTok, " ", true), elseDoc] : indent([this.elseGap(elseTok, elseNode), elseDoc]));
        }
        return groupChain ? group(parts) : parts;
    }

    private printForeach(n: ParserRuleContext): Doc {
        const children = kids(n);
        const [keyword, fragments, body] = children;
        if (this.flat > 0 || this.isBlockExpr(body)) return this.seq(children, kind(n));
        return group([
            this.seq([keyword, fragments], kind(n)),
            indent([this.after(lastTerm(fragments), line), this.print(this.ls(body))]),
        ]);
    }

    private hasBodyArrow(n: ParserRuleContext): boolean {
        return kids(n).some((c) => isTerm(c) && this.BODY_ARROWS.has(ttype(c)));
    }

    private printForYield(n: ParserRuleContext): Doc {
        const [keyword, fragments, yieldKeyword, body] = kids(n);
        if (this.flat > 0) return this.seq(kids(n), kind(n));
        const parts = kids(fragments);
        return group(this.yieldDocs(keyword, parts, "ForFragments", yieldKeyword, body));
    }

    private printParYield(n: ParserRuleContext, afterEquals = false): Doc {
        const children = kids(n);
        if (this.flat > 0) return this.seq(children, kind(n));
        const [keyword, ...parts] = children.slice(0, -2);
        const [yieldKeyword, body] = children.slice(-2);
        const leading = this.takeLeadingOwnLineComments(firstTerm(keyword));
        const value = this.yieldDocs(keyword, parts, "ParYieldExpr", yieldKeyword, body);
        const compact = group(value);
        if (!afterEquals) return [leading, compact];

        // Keep the opener on the binding line when possible. Move the whole
        // expression only if there is no room even for `par (`.
        return conditionalGroup([
            [" ", compact],
            [" ", group(value, { shouldBreak: true })],
            indent([line, compact]),
        ]);
    }

    private yieldDocs(keyword: Node, parts: Node[], k: string, yieldKeyword: Node, body: Node): Doc {
        // Include the yield expression when deciding whether the bindings fit.
        return [
            this.print(keyword), this.after(lastTerm(keyword), " "),
            this.delimited(parts, 0, parts.length - 1, k, false),
            this.after(lastTerm(parts.at(-1)!), " "), this.print(yieldKeyword),
            this.after(lastTerm(yieldKeyword), " ", true), this.print(body),
        ];
    }

    private printFixpoint(n: ParserRuleContext): Doc {
        const children = kids(n);
        const [keyword, sources, ...clauses] = children;
        if (this.flat > 0 || !isTerm(keyword)) return this.seq(children, kind(n));
        const type = ttype(keyword);
        const isQuery = type === this.L.QUERY || type === this.L.PQUERY;
        if (!isQuery && type !== this.L.SOLVE && type !== this.L.PSOLVE && type !== this.L.INJECT) {
            return this.seq(children, kind(n));
        }

        // A comment lifted off the previous statement's semicolon becomes an
        // own-line lead on the next pass. Keep its break outside the clause group.
        const leading = this.takeLeadingOwnLineComments(keyword);
        const sourceItems = kids(sources);
        const head = sourceItems.length > 1 ? this.printFixpointList(keyword, sourceItems) : this.seq([keyword, sources], kind(n));
        if (clauses.length === 0) return [leading, head];
        if (!isQuery) {
            const [clauseKeyword, ...items] = clauses;
            const tail = this.printFixpointList(this.ls(clauseKeyword as TerminalNode), items);
            return [leading, group([head, indent([this.after(lastTerm(sources), line), tail])])];
        }

        const body = clauses.map((clause, index) => {
            const [clauseKeyword, ...items] = kids(this.ls(clause));
            const content = isTerm(clauseKeyword) && ttype(clauseKeyword) === this.L.FROM && items.length > 1
                ? this.printFixpointList(clauseKeyword, items)
                : this.print(clause);
            return [index === 0 ? "" : this.after(lastTerm(clauses[index - 1]), line), group(content)];
        });
        // Break at the whole query's boundary first. The clauses can still
        // share a line after moving to an indented continuation.
        return [leading, group([head, indent([this.after(lastTerm(sources), line), group(body)])])];
    }

    private printFixpointList(keyword: TerminalNode, nodes: Node[]): Doc {
        const { items, seps } = this.splitOn(nodes, this.L.COMMA);
        const entries = items.map(([item], i) => {
            const comma = seps[i];
            const end = lastTerm(item);
            return [
                this.print(this.ls(item)),
                comma ? this.separatorTok(end, comma) : "",
                comma ? this.after(end, this.after(comma, line)) : "",
            ];
        });
        return [this.tok(keyword), group(indent([this.after(keyword, line), entries]))];
    }

    private printConstraint(n: ParserRuleContext): Doc {
        const children = kids(n);
        const [head, implication] = children;
        if (this.flat > 0 || !isTerm(implication) || ttype(implication) !== this.L.COLON_MINUS) {
            return this.seq(children, kind(n));
        }
        const dot = children[children.length - 1] as TerminalNode;
        const { items, seps } = this.splitOn(children.slice(2, -1), this.L.COMMA);
        const vertical = items.length > 1 && items.every(([predicate]) => this.onNewLine(firstTerm(predicate)));
        const bodyBreak = vertical ? hardline : line;
        const predicates = items.map((item, i) => {
            const predicate = item[0];
            const end = lastTerm(predicate);
            const comma = seps[i];
            return [
                this.print(this.ls(predicate)),
                comma ? this.separatorTok(end, comma) : "",
                this.after(end, comma ? this.after(comma, bodyBreak) : ""),
            ];
        });
        return group([
            this.seq([head, implication], kind(n)),
            indent([this.after(implication, bodyBreak), group([predicates, this.tok(dot)])]),
        ]);
    }

    private printRunWith(n: ParserRuleContext): Doc {
        const children = kids(n);
        const k = kind(n);
        if (this.flat > 0 || children.length === 2) return this.seq(children, k);

        const [runKeyword, body, firstWith, firstHandler] = children;
        const head = this.seq([runKeyword, body], k);
        const bodyEnd = lastTerm(body);
        const ownLineComment = isTerm(firstWith) && (this.info(firstWith)?.lead[0]?.nl ?? 0) > 0;
        const hasBlock = this.isBlockExpr(body);
        const canAttach = hasBlock && bodyEnd !== null && !this.hasLineTrail(bodyEnd) && !ownLineComment;
        if (canAttach && kind(firstHandler) === "ApplyExpr") {
            const args = kids(kids(firstHandler)[1]);
            const [open, argument] = args;
            if (args.length === 3 && isTerm(open) && kids(argument).length === 1 && kind(kids(argument)[0]) === "ApplyExpr") {
                this.handlerArgumentOpeners.add(open.symbol.tokenIndex);
            }
        }
        const firstClause = this.seq([this.ls(firstWith), firstHandler], k);
        const rest: Doc[] = [];
        for (let i = 4; i < children.length; i += 2) {
            const [withKeyword, handler] = children.slice(i, i + 2);
            rest.push(hardline, this.seq([this.ls(withKeyword), handler], k));
        }
        if (!canAttach) {
            if (rest.length === 0 && !hasBlock && bodyEnd && !this.hasLineTrail(bodyEnd) && !ownLineComment) {
                return group([head, line, firstClause]);
            }
            return [head, hardline, firstClause, rest];
        }

        // Keep the keyword with the closing brace and let the handler wrap internally.
        // Later clauses start under the first `with` in `} with`.
        return [head, " ", firstClause, align(2, rest)];
    }

    private alignMatchRules(rules: Node[], layoutId: symbol): Doc[] | undefined {
        if (this.flat > 0 || rules.length < 2 || !rules.every((rule) => kind(rule) === "MatchRule")) return;
        return this.alignmentGroups(rules, firstTerm).flatMap((group) => this.alignMatchGroup(group, layoutId));
    }

    private alignMatchGroup(rules: Node[], layoutId: symbol): Doc[] {
        const hasTrailingBlockComment = rules.some((rule) => {
            const first = firstTerm(rule)!.symbol.tokenIndex;
            const last = lastTerm(rule)!.symbol.tokenIndex;
            for (let index = first; index <= last; index++) {
                if (this.root.info.get(index)?.trail.some((comment) => !comment.isLine)) return true;
            }
            return false;
        });
        // Soft trail breaks apply to the measurement only: the rows that are printed keep the
        // line break after a block comment that ends its line.
        const buildRows = () => rules.map((rule) => {
            this.ls(rule);
            const leading = this.takeLeadingMatchArmComments(firstTerm(rule));
            return { leading, ...this.eqBodyDocs(rule as ParserRuleContext) };
        });
        let measured: ReturnType<typeof buildRows> | undefined;
        if (hasTrailingBlockComment) {
            const consumedBefore = new Set(this.consumed);
            this.softTrailBreaks++;
            try {
                measured = buildRows();
            } finally {
                this.softTrailBreaks--;
                this.consumed = consumedBefore;
            }
        }
        const rows = buildRows();
        const options = { printWidth: this.printWidth, tabWidth: this.tabWidth };
        const measure = (value: Doc): number => {
            const { formatted } = doc.printer.printDocToString(value, options);
            return formatted.includes("\n") ? Infinity : util.getStringWidth(formatted);
        };
        // A pattern with alternative layouts can fit alone and still wrap in the arm.
        // Padding the other arms to its standalone width would not survive the next pass.
        const hasConditionalGroup = (value: Doc): boolean => !!
            doc.utils.findInDoc(value, (part) => (typeof part === "object" && "expandedStates" in part && !!part.expandedStates) || undefined, false);
        const staysFlat = ({ head, gap, tail }: { head: Doc; gap: Doc; tail: Doc }, rowIndent: number): boolean => {
            if (!hasConditionalGroup(head)) return true;
            const inContext = { ...options, printWidth: this.printWidth - rowIndent };
            return doc.printer.printDocToString([head, gap, tail], inContext).formatted
                .startsWith(doc.printer.printDocToString(head, options).formatted);
        };
        const widths = (measured ?? rows).map((row) => (staysFlat(row, this.rowIndent(row.arrow)) ? measure(row.head) : Infinity));
        const column = Math.max(...widths);
        if (!Number.isFinite(column) || widths.every((width) => width === column)) {
            return rows.map(({ leading, head, gap, tail }) => [leading, head, gap, tail]);
        }
        // A multiline body can start below its arrow. Align only when every arm
        // that is still compact stays compact after padding; otherwise a short
        // body would wrap solely to align arrows (#154).
        this.hasAlignmentCandidates = true;
        const indents = rows.map(({ arrow }) => this.rowIndent(arrow));
        const armWidths = rows.map(({ head, gap, tail }, i) => measure([head, gap, tail]) + indents[i]);
        const compactArmsStay = armWidths.every((width, i) =>
            width > this.printWidth || width + column - widths[i] <= this.printWidth);
        const hasWrappedArm = armWidths.some((width) => width > this.printWidth);
        const modestPadding = widths.every((width) => column - width <= 16);
        // Align when padded compact arms still fit. If another arm already wraps,
        // also keep padding modest so a short body is not stretched across the line.
        const fits = column + " =>".length + Math.max(...indents) <= this.printWidth &&
            rows.every(({ gap }) => gap === " ") && compactArmsStay &&
            (!hasWrappedArm || modestPadding);
        return rows.map(({ leading, head, gap, tail }, i) => [
            leading,
            head,
            fits ? ifBreak(" ".repeat(column - widths[i] + 1), gap, { groupId: layoutId }) : gap,
            tail,
        ]);
    }

    private compactPipeParts(n: Node): { left: Node; op: TerminalNode; callee: Node; open: TerminalNode; params: Node; arrow: TerminalNode; body: Node; close: TerminalNode } | undefined {
        const [left, op, call] = kids(n);
        if (!call || !isTerm(op) || !["|>", "!>"].includes(this.src(op)) || kind(call) !== "ApplyExpr") return;
        // ApplyExpr and ArgumentList have fixed children in the grammar.
        const [callee, args] = kids(call);
        const argumentList = kids(args);
        if (argumentList.length !== 3) return;
        const [open, arg, close] = argumentList;
        const [lambda, ...other] = kids(arg);
        if (other.length || kind(lambda) !== "LambdaExpr") return;
        const [params, arrow, body] = kids(lambda);
        return { left, op, callee, open: open as TerminalNode, params, arrow: arrow as TerminalNode, body, close: close as TerminalNode };
    }

    private compactPipeDoc(n: Node, root = true): Doc {
        const p = this.compactPipeParts(n)!;
        const body = this.compactPipeParts(p.body) ? this.compactPipeDoc(p.body, false) : this.print(this.ls(p.body));
        const expanded: Doc = [this.print(p.left), " ", this.print(p.op), " ", this.print(p.callee),
            this.tok(p.open), this.print(p.params), " ", this.tok(p.arrow), indent([hardline, body]), this.tok(p.close)];
        return root ? expanded : conditionalGroup([expanded, this.forkPrinter().print(n)]);
    }

    private pipeArrowComment(n: Node): TerminalNode | undefined {
        const parts = this.compactPipeParts(n);
        if (!parts) return;
        const info = this.info(parts.arrow);
        if (!info || info.trail.length !== 1) return;
        const comment = info.trail[0];
        // A block comment is eligible only when its body already starts on the next line.
        if (!comment.isLine && (comment.nlNext === 0 || comment.text.includes("\n"))) return;
        // One inline block comment in the parameter head stays before the arrow.
        const leading = info.lead;
        if (info.trail[0].isDoc && leading.length > 0) return;
        if (leading.length > 0 && (leading.length !== 1 || leading[0].nl !== 0 || leading[0].text.includes("\n"))) return;
        const otherComments = (node: Node): boolean => isTerm(node)
            ? node !== parts.arrow && this.hasComment(node)
            : kids(node).some(otherComments);
        return otherComments(n) ? undefined : parts.arrow;
    }

    private pipeArrowCommentDoc(n: Node, split: boolean): Doc {
        const p = this.compactPipeParts(n)!;
        const comment = this.info(p.arrow)!.trail[0];
        const step: Doc = [this.print(p.op), " ", this.print(p.callee), this.tok(p.open),
            this.print(p.params), " ", this.tokCore(p.arrow), comment.isLine && !comment.isDoc ? LINE_COMMENT_GAP : " ", this.commentText(comment),
            indent([hardline, this.print(this.ls(p.body))]), comment.isLine && !comment.isDoc ? "" : hardline, this.tok(p.close)];
        // The split alternative starts with a hardline, so its fit check stops
        // before the callback head. Fit that head separately on the next line.
        const fallbackStep: Doc = [this.print(p.op), " ", this.forkPrinter().print(kids(n)[2])];
        return [this.print(p.left), split ? indent([hardline, conditionalGroup([step, fallbackStep])]) : [" ", step]];
    }

    /** Widths of the split pipeline and lambda heads, including the printed arrow comment. */
    private pipeCommentHeadWidths(n: Node): { step: number; lambda: number } | undefined {
        const p = this.compactPipeParts(n)!;
        const fork = this.forkPrinter();
        const comment = fork.info(p.arrow)!.trail[0];
        const render = (value: Doc): number | undefined => {
            const text = doc.printer.printDocToString(value, { printWidth: 100000, tabWidth: this.tabWidth }).formatted;
            return text.includes("\n") ? undefined : util.getStringWidth(text);
        };
        const lambda = render([fork.print(p.params), " ", fork.tokCore(p.arrow), comment.isLine && !comment.isDoc ? LINE_COMMENT_GAP : " ", fork.commentText(comment)]);
        const call = render([fork.print(p.op), " ", fork.print(p.callee), fork.tok(p.open)]);
        return lambda === undefined || call === undefined ? undefined : { step: call + lambda, lambda };
    }

    /** The body column through definition and nested if blocks, when structurally known. */
    private definitionBlockIndent(binding: Node): number | undefined {
        let child = binding;
        let blocks = 0;
        for (let parent = binding.parent as Node | null; parent; parent = parent.parent as Node | null) {
            const k = kind(parent);
            if (k === "DefDeclaration") {
                return blocks > 0 ? this.declarationIndent(parent as ParserRuleContext) + blocks * this.tabWidth : undefined;
            }
            if (k === "Block") blocks++;
            else if (k === "IfExpr") {
                const children = kids(parent);
                if (children[4] !== child && children[6] !== child) return;
            } else if (!["Statement", "BlockPrimary", "PrimaryExpression"].includes(k)) return;
            child = parent;
        }
        return;
    }

    private pipeCommentOpener(n: Node): Doc {
        const p = this.compactPipeParts(n)!;
        const comment = this.info(p.arrow)!.trail[0];
        return [this.print(p.left), " ", this.print(p.op), " ", this.print(p.callee), this.tok(p.open),
            indent([hardline, this.print(p.params), " ", this.tokCore(p.arrow), comment.isLine && !comment.isDoc ? LINE_COMMENT_GAP : " ", this.commentText(comment),
                indent([hardline, this.print(this.ls(p.body))])]), comment.isLine && !comment.isDoc ? "" : hardline, this.tok(p.close)];
    }

    /** Places `body` after `arrow`: hugged on the arrow's line when it spans lines, else wrapped. */
    private placeBody(body: Node, arrow: TerminalNode): Doc {
        const f = firstTerm(body);
        const l = lastTerm(body);
        const sameLine = !!f && f.symbol.line === arrow.symbol.line;
        // Hug when the author kept the body on the arrow's line and it closes with a brace.
        if (sameLine && l !== null && ttype(l) === this.L.RBRACE) return [this.after(arrow, " ", true), this.print(body)];
        if (this.flat === 0 && kind(body) === "ParYieldExpr" && ttype(arrow) === this.L.EQUAL &&
            !this.hasLineTrail(arrow) && f && !this.hasComment(f, true)) {
            return this.printParYield(body as ParserRuleContext, true);
        }
        const binding = arrow.parent as Node;
        const bindingStart = firstTerm(binding);
        // A comment before `let` may move from the preceding token to `let` on
        // the second pass. Keep the ordinary layout when it attaches to `let`.
        const commentBeforeBinding = bindingStart && this.hasComment(bindingStart);
        // A trailing comment on the call can attach to its semicolon after printing.
        const separator = l && nextTerm(l);
        const commentOnSeparator = separator && this.hasComment(separator);
        const pipeBody = kind(body) === "UserOpExpr";
        const arrowComment = pipeBody && kind(binding) === "LetExpr" && !commentBeforeBinding && !commentOnSeparator && !this.hasComment(arrow)
            ? this.pipeArrowComment(body) : undefined;
        if (arrowComment) {
            const inline = this.forkPrinter().pipeArrowCommentDoc(body, false);
            const split = this.forkPrinter().pipeArrowCommentDoc(body, true);
            const fallback = this.print(this.ls(body));
            const bodyIndent = this.definitionBlockIndent(binding);
            const widths = bodyIndent === undefined ? undefined : this.pipeCommentHeadWidths(body);
            const needsOpener = widths !== undefined && bodyIndent !== undefined &&
                bodyIndent + this.tabWidth + widths.step > this.printWidth &&
                bodyIndent + this.tabWidth + widths.lambda <= this.printWidth;
            const opener = needsOpener ? this.forkPrinter().pipeCommentOpener(body) : undefined;
            return conditionalGroup([[this.after(arrow, " ", true), inline],
                ...(opener ? [[this.after(arrow, " ", true), opener]] : []),
                [this.after(arrow, " ", true), split], indent([this.after(arrow, line), fallback])]);
        }
        const compact = pipeBody && kind(binding) === "LetExpr" && !commentBeforeBinding && !commentOnSeparator &&
            this.compactPipeParts(body) && !this.subtreeHasComment(body) && !this.hasComment(arrow)
            ? this.forkPrinter().compactPipeDoc(body) : undefined;
        const d = this.print(this.ls(body));
        if (compact) return conditionalGroup([[this.after(arrow, " ", true), d], [" ", compact], indent([this.after(arrow, line), d])]);
        if (sameLine && willBreak(d)) return [this.after(arrow, " ", true), d];
        return group(indent([this.after(arrow, line), d]));
    }

    /** `head = body`, `case p => body`, `x -> body`; `let` and local `def` own the rest of their block. */
    private printEqBody(n: ParserRuleContext): Doc {
        const { head, gap, tail } = this.eqBodyDocs(n);
        return [head, gap, tail];
    }

    private eqBodyDocs(n: ParserRuleContext): { head: Doc; gap: Doc; tail: Doc; arrow: TerminalNode } {
        const cs = kids(n);
        const k = kind(n);
        const ai = cs.findIndex((c) => isTerm(c) && this.BODY_ARROWS.has(ttype(c)));
        const arrow = cs[ai] as TerminalNode;
        const headLast = ai > 0 ? lastTerm(cs[ai - 1]) : null;
        const head = k === "DefDeclaration" ? this.printDefinitionHead(n, cs, ai) :
            k === "MatchRule" ? this.printMatchRuleHead(cs, ai) : this.seq(cs.slice(0, ai), k);
        const gap = this.after(headLast, " ", true);
        if (typeof head === "object" && "type" in head && head.type === "label" && head.label === "vertical-effect-sum") {
            const body = cs[ai + 1];
            return { head, gap, arrow, tail: [this.tok(arrow), indent([hardline, this.print(body)])] };
        }
        return { head, gap, arrow, tail: [this.tok(arrow), this.printEqBodyTail(cs, ai, k, arrow)] };
    }

    /** `case pattern if guard` with deeper wrap indent for the guard's own operator chain. */
    private printMatchRuleHead(children: Node[], arrowIndex: number): Doc {
        const head = children.slice(0, arrowIndex);
        const ifIndex = head.findIndex((child) => isTerm(child) && ttype(child) === this.L.IF);
        if (ifIndex < 0 || ifIndex === head.length - 1) return this.seq(head, "MatchRule");
        const prefix = this.seq(head.slice(0, ifIndex + 1), "MatchRule");
        const guard = head[ifIndex + 1];
        const afterIf = this.after(lastTerm(head[ifIndex]), " ");
        const outer = this.matchGuardStart;
        this.matchGuardStart = firstTerm(guard);
        try {
            // Do not mark the guard as a line start: an own-line comment after `if`
            // must keep its break (ls would glue it onto the `if` line).
            return [prefix, afterIf, this.print(guard)];
        } finally {
            this.matchGuardStart = outer;
        }
    }

    private printDefinitionHead(n: ParserRuleContext, children: Node[], arrowIndex: number): Doc {
        const head = children.slice(0, arrowIndex);
        const typeIndex = head.findIndex((child) => kind(child) === "TypeAndEffect");
        const type = typeIndex < 0 ? undefined : withoutTypeWrapper(kids(head[typeIndex])[0]);
        const schema = type && kind(type) === "SimpleType" ? kids(type)[0] : undefined;
        const arrow = children[arrowIndex] as TerminalNode;
        // Reserve lead comments on `=` plus ` = body...`, not only ` =`, so a block
        // comment between the effect set and `=` matches pass 2 (#92).
        const equalsTrailer = this.signatureEqualsTrailerWidth(arrow);
        const ownLineEquals = this.info(arrow)?.lead.some((comment) => comment.nl > 0) ?? false;
        const huggedBodyTrailer = ownLineEquals
            ? 0
            : this.signatureHuggedBodyTrailerWidth(n, arrow, children[arrowIndex + 1]);
        if (!schema || kind(schema) !== "SchemaType") {
            return this.printSignature(n, head, equalsTrailer, huggedBodyTrailer);
        }
        const parts = kids(schema);
        const { items, seps } = this.splitOn(parts.slice(1, -1), this.L.COMMA);
        const first = firstTerm(n)!;
        const last = lastTerm(schema)!;
        if (items.length < 2) return this.seq(head, kind(n));
        for (let index = first.symbol.tokenIndex; index <= last.symbol.tokenIndex; index++) {
            const info = this.root.info.get(index);
            if (info && (info.lead.length || info.trail.length)) return this.seq(head, kind(n));
        }

        const prefix = this.seq(head.slice(0, typeIndex), kind(n));
        const fallback = this.print(schema);
        const suffix = this.seq(head.slice(typeIndex + 1), kind(n));
        const withSuffix: Doc[] = typeIndex === head.length - 1 ? [] : [" ", suffix];
        const ordinary = [prefix, " ", fallback, ...withSuffix];
        const open = this.tok(parts[0] as TerminalNode);
        const close = this.tok(parts[parts.length - 1] as TerminalNode);
        const rows = items.map((item, i) => [this.seq(item, "SchemaType"), seps[i] ? this.tok(seps[i]) : ""]);
        const render = (value: Doc): string => doc.printer.printDocToString(
            value, { printWidth: this.printWidth, tabWidth: this.tabWidth },
        ).formatted;
        const prefixText = render([prefix, " ", open, " "]);
        const rowTexts = rows.map(render);
        const lastRowSuffix = render([" ", close, ...withSuffix]);
        if ([prefixText, ...rowTexts, lastRowSuffix].some((text) => text.includes("\n"))) return ordinary;

        const column = util.getStringWidth(prefixText);
        const available = this.printWidth - this.declarationIndent(n) - column;
        const endWidth = util.getStringWidth(lastRowSuffix) + equalsTrailer + huggedBodyTrailer;
        const widths = rowTexts.map(util.getStringWidth);
        const compactWidth = widths.reduce((sum, width) => sum + width, rows.length - 1) + endWidth;
        if (compactWidth <= available || widths.some((width, i) =>
            width + (i === rows.length - 1 ? endWidth : 0) > available)) return ordinary;

        return [
            prefix, " ", open, " ", rows[0],
            align(column, [hardline, join(hardline, rows.slice(1))]),
            " ", close, ...withSuffix,
        ];
    }

    /**
     * Width of the gap, lead comments on `=`, and `=` that share the signature's
     * last line. An own-line lead still reserves the gap before the break.
     */
    private signatureEqualsTrailerWidth(arrow: TerminalNode): number {
        const info = this.info(arrow);
        if (!info?.lead.length) return util.getStringWidth(" =");
        let suffix = " ";
        for (const comment of info.lead) {
            // The gap before the own-line break still counts in the doc printer's fit.
            if (comment.nl > 0) return util.getStringWidth(" ");
            suffix += comment.text + " ";
        }
        return util.getStringWidth(suffix + "=");
    }

    /**
     * Extra width after ` =` when the body already shares that line in the source.
     * Counted only for effect-annotated signatures so a break before an effect set
     * leaves room for the hugged body (#92).
     */
    private signatureHuggedBodyTrailerWidth(
        n: ParserRuleContext,
        arrow: TerminalNode,
        body: Node | undefined,
    ): number {
        if (!body) return 0;
        const first = firstTerm(body);
        if (!first || first.symbol.line !== arrow.symbol.line) return 0;
        const fork = this.forkPrinter();
        const printed = fork.print(body);
        // Count only bodies that placeBody keeps on the `=` line in every pass; a body
        // that may move below `=` is gone from that line in pass 2.
        const last = lastTerm(body);
        if ((!last || ttype(last) !== this.L.RBRACE) && !willBreak(printed)) return 0;
        const printWidth = Math.max(1, this.printWidth - this.declarationIndent(n));
        const formatted = doc.printer.printDocToString(printed, {
            printWidth,
            tabWidth: this.tabWidth,
        }).formatted;
        const firstLine = formatted.split("\n")[0] ?? "";
        // Space before `=` plus the hugged first line. When that line is only the first
        // body token and the rest breaks away (e.g. `= match` then an own-line comment),
        // the doc fit still counts the gap before the break (#201), the same as the
        // own-line lead gap on `=` itself.
        let width = 1 + util.getStringWidth(firstLine);
        if (firstLine === first.getText()) {
            width += util.getStringWidth(" ");
        }
        return width;
    }

    private printWithClause(n: ParserRuleContext): Doc {
        const children = kids(n);
        if (this.flat > 0 || children.length < 4) return this.seq(children, kind(n));

        const [keyword, ...constraints] = children;
        const { items, seps } = this.splitOn(constraints, this.L.COMMA);
        const rows = items.map(([constraint], index) => {
            const separator = seps[index];
            const end = lastTerm(constraint);
            return [
                this.print(this.ls(constraint)),
                separator ? this.separatorTok(end, separator) : "",
                separator ? this.after(end, this.after(separator, line)) : "",
            ];
        });
        // One indent under `with`, matching the body column after `=`, so wrapped
        // constraints do not burn an extra indent of horizontal width.
        return [this.print(keyword), group(indent([this.after(lastTerm(keyword), line), rows]))];
    }

    private declarationIndent(n: ParserRuleContext): number {
        let indentation = 0;
        for (let parent = n.parent; parent; parent = parent.parent) {
            if (DECLARATION_BLOCKS.has(kind(parent as Node))) indentation += this.tabWidth;
        }
        return indentation;
    }

    private printSignature(
        n: ParserRuleContext,
        children: Node[],
        equalsTrailer = 0,
        huggedBodyTrailer = 0,
    ): Doc {
        const parentKind = kind(n);
        const typeIndex = children.findIndex((child) => kind(child) === "TypeAndEffect" || kind(child) === "OperationPlainType");
        if (this.flat > 0 || typeIndex < 0) return this.seq(children, parentKind);
        const typeAndEffect = kids(children[typeIndex]);
        const type = withoutTypeWrapper(typeAndEffect[0]);
        const clauses = children.slice(typeIndex + 1);
        let arrowTail: Node = type;
        while (kind(arrowTail) === "ArrowType" || kind(arrowTail) === "OperationArrowType") {
            arrowTail = withoutTypeWrapper(kids(arrowTail)[2]);
        }
        const arrowEffect = (kind(arrowTail) === "TypeAndEffect" || kind(arrowTail) === "OperationTypeResult") && kids(arrowTail).length > 1;
        const hasEffect = typeAndEffect.length > 1 || kind(type) === "EffectAnnotatedType" || arrowEffect;
        if (!hasEffect && clauses.length === 0 && kind(type) !== "ApplyType" && kind(type) !== "OperationApplyType") return this.seq(children, parentKind);
        const first = firstTerm(n)!;
        const last = lastTerm(children[children.length - 1])!;
        for (let index = first.symbol.tokenIndex; index <= last.symbol.tokenIndex; index++) {
            const info = this.root.info.get(index);
            if (info && (info.trail.length || (index !== first.symbol.tokenIndex && info.lead.length))) {
                return this.seq(children, parentKind);
            }
        }

        const [result, slash, effect] = typeAndEffect.length > 1 ? [type, ...typeAndEffect.slice(1)] : arrowEffect ? [type, ...kids(arrowTail).slice(1)] : hasEffect ? kids(type) : [type];
        const prefix = this.seq(children.slice(0, typeIndex), parentKind);
        const resultDoc = arrowEffect && typeAndEffect.length === 1 ? this.printArrowType(result as ParserRuleContext, true) : this.print(result);
        const parts: Doc[] = [resultDoc];
        if (hasEffect) parts.push(this.seq([slash, effect], "EffectAnnotatedType"));
        parts.push(...clauses.map((clause) => this.print(clause)));
        const ordinary: Doc = [prefix, " ", join(" ", parts)];

        // Count a hugged body only for braced effect sets: a too-tight break before
        // `\ { ... }` wraps the set once `= region ...` shares the line, and pass 2 joins
        // instead (#92). Simple effects like `\ a` keep the old ` =`-only trailer.
        const effectOpen = hasEffect ? firstTerm(effect) : null;
        const bracedEffect = effectOpen !== null &&
            (ttype(effectOpen) === this.L.LBRACE || ttype(effectOpen) === this.L.HASH_LBRACE);
        const trailerWidth = equalsTrailer + (bracedEffect ? huggedBodyTrailer : 0);
        const width = this.printWidth - this.declarationIndent(n);
        const options = { printWidth: Math.max(1, width), tabWidth: this.tabWidth };
        const render = (value: Doc): string => doc.printer.printDocToString(value, options).formatted;
        const rows = parts.map(render);
        const prefixWidth = util.getStringWidth(render(prefix).split("\n").at(-1)!);
        // A result type that is an arrow chain moves to its own continuation line as a
        // whole. Measure widths only; the chosen document is built from the parts.
        const chainOnOwnLine = (): Doc | null => {
            // Only a chain of two or more arrows moves; a single arrow keeps the layout
            // of the ordinary signature wrap. Arrows nest to the right: `a -> (b -> c)`.
            let arrows = 0;
            for (let type: Node = result; kind(type) === "ArrowType" || kind(type) === "OperationArrowType"; type = withoutTypeWrapper(kids(type as ParserRuleContext)[2])) arrows++;
            if (arrows < 2) return null;
            // A chain always has a clause or an effect after it; the bare chain returns early.
            const more = join(" ", parts.slice(1));
            const rest = rows.slice(1);
            const chain = this.tabWidth + util.getStringWidth(rows[0]);
            // Break a long effect sum at its outer operators before splitting an operand.
            const sum = effect && withoutTypeWrapper(effect);
            const sumKind = sum && kind(sum);
            if (chain <= width && sum && (sumKind === "EffectSumType" || sumKind === "OperationSumType")) {
                const effectWidth = this.tabWidth + util.getStringWidth(rows[1]);
                const effectOverflows = effectWidth + (clauses.length ? 0 : trailerWidth) > width;
                const clauseNeedsLine = clauses.length > 0 &&
                    this.tabWidth + util.getStringWidth(rest.join(" ")) + trailerWidth > width;
                if (effectOverflows || clauseNeedsLine) {
                    let effectDoc = parts[1];
                    if (effectOverflows) {
                        const tails: Doc[] = [];
                        let operand = sum;
                        while (kind(operand) === sumKind) {
                            const [left, operator, right] = kids(operand);
                            tails.unshift([hardline, this.print(operator), " ", this.print(right)]);
                            operand = left;
                        }
                        effectDoc = [this.print(slash), " ", this.print(operand), indent(tails)];
                    }
                    const inline = prefixWidth + 1 + util.getStringWidth(rows[0]) + 2 <= width;
                    const continuation = inline ? [] : [hardline, parts[0]];
                    return doc.builders.label("vertical-effect-sum", [prefix, inline ? [" ", parts[0]] : "", indent([
                        ...continuation, hardline, effectDoc,
                        ...parts.slice(2).map(clause => [hardline, clause]),
                    ])]);
                }
            }
            // The remaining parts share the next line with `=` and the body column.
            if (chain <= width &&
                this.tabWidth + util.getStringWidth(rest.join(" ")) + trailerWidth <= width) {
                return [prefix, indent([hardline, parts[0], hardline, more])];
            }
            // Otherwise the first word of the remaining parts follows the chain on its line.
            const word = 1 + util.getStringWidth(rows[1].split(/[ \n]/)[0]);
            if (chain + word > width) return null;
            // A chain that stays on the signature line up to the next word keeps its place.
            if (prefixWidth + 1 + util.getStringWidth(rows[0]) + word <= width) return null;
            return [prefix, indent([hardline, parts[0]]), " ", more];
        };
        if (rows.some((row) => row.includes("\n"))) return chainOnOwnLine() ?? ordinary;
        if (prefixWidth + 1 + util.getStringWidth(rows.join(" ")) + trailerWidth <= width) return ordinary;

        // Prefer breaking at the outer clause, then the effect, then the result
        // type. Keep individual parts compact if they fit on the continuation with
        // the `=` trailer (and hugged body) that shares that line.
        for (let i = parts.length - 1; i >= 0; i--) {
            const left = i === 0 ? "" : " " + rows.slice(0, i).join(" ");
            const right = rows.slice(i).join(" ");
            if (prefixWidth + util.getStringWidth(left) > width ||
                this.tabWidth + util.getStringWidth(right) + trailerWidth > width) continue;
            return [prefix, i === 0 ? "" : [" ", join(" ", parts.slice(0, i))], indent([hardline, join(" ", parts.slice(i))])];
        }
        return chainOnOwnLine() ?? ordinary;
    }

    private printEqBodyTail(cs: Node[], ai: number, k: string, arrow: TerminalNode): Doc {
        const body = cs[ai + 1];
        const rest = cs.slice(ai + 2);
        const restDoc = rest.length > 0 ? this.seq(rest, k) : "";
        const comma = rest.length > 0 && isTerm(rest[0]) && ttype(rest[0] as TerminalNode) === this.L.COMMA;
        const tailDoc: Doc = rest.length > 0 ? (comma ? restDoc : [" ", restDoc]) : "";

        // Keep hug soft-trail for a nested match-lambda pattern only; clear it for MatchExpr
        // and other bodies so scrutinee / arm / guard EOL block comments keep their breaks.
        const place = (expr: Node): Doc => {
            if (kind(expr) === "MatchLambdaExpr") return this.placeBody(expr, arrow);
            const soft = this.softTrailBreaks;
            this.softTrailBreaks = 0;
            try {
                return this.placeBody(expr, arrow);
            } finally {
                this.softTrailBreaks = soft;
            }
        };

        if (kind(body) !== "Statement") return [place(body), tailDoc];

        const stmt = body as ParserRuleContext;
        const parts = this.statementParts(stmt);
        if (k === "LetExpr" || k === "LocalDefExpr") {
            // The statement is the remainder of the enclosing block: only its first expression
            // belongs to this binding.
            const first = parts[0];
            const out: Doc[] = [place(first.expr)];
            if (first.semi) out.push(this.separatorTok(lastTerm(first.expr), first.semi));
            if (parts.length > 1) out.push(hardline, ...this.restSeparator(parts[1].expr), ...this.printParts(parts, 1));
            return [out, tailDoc];
        }
        if (this.isMultiStatement(stmt)) {
            const soft = this.softTrailBreaks;
            this.softTrailBreaks = 0;
            try {
                return [indent([hardline, this.printStatement(stmt)]), tailDoc];
            } finally {
                this.softTrailBreaks = soft;
            }
        }
        const only = parts[0];
        const out: Doc[] = [place(only.expr)];
        if (only.semi) out.push(this.separatorTok(lastTerm(only.expr), only.semi));
        return [out, tailDoc];
    }

    private restSeparator(next: Node): Doc[] {
        return this.blankBefore(firstTerm(next)) ? [hardline] : [];
    }

    // --------------------------------------------------------------- operators

    private printArrowType(n: ParserRuleContext, omitFinalEffect = false): Doc {
        const children = kids(n);
        if (this.flat > 0) return this.seq(children, "ArrowType");

        const [first, arrow, result] = children;
        // An inline type after a signature prefix needs a hanging indent.
        const firstToken = firstTerm(first);
        const atLineStart = firstToken !== null && this.lineStart.has(firstToken.symbol.tokenIndex);
        const head = this.seq([first, arrow], "ArrowType");
        const continuation: Doc[] = [];
        let previousArrow = arrow;
        let rest = withoutTypeWrapper(result);
        // Flix associates arrow types to the right. Parenthesized types and
        // effect annotations keep their own layout.
        while (kind(rest) === "ArrowType" || kind(rest) === "OperationArrowType") {
            const [parameter, nextArrow, remaining] = kids(rest);
            continuation.push(
                this.after(lastTerm(previousArrow), line),
                this.seq([this.ls(parameter), nextArrow], "ArrowType"),
            );
            previousArrow = nextArrow;
            rest = withoutTypeWrapper(remaining);
        }
        if (omitFinalEffect && (kind(rest) === "TypeAndEffect" || kind(rest) === "OperationTypeResult") && kids(rest).length > 1) rest = kids(rest)[0];
        continuation.push(indent([this.after(lastTerm(previousArrow), line), this.print(this.ls(rest))]));
        // `placeBody` keeps a type that a comment breaks on the line of its `=`.
        const previous = firstToken === null ? null : prevTerm(firstToken);
        const hugged = previous !== null && this.BODY_ARROWS.has(ttype(previous)) &&
            previous.symbol.line === firstToken!.symbol.line &&
            willBreak([head, continuation]);
        // A head that breaks inside its own brackets keeps a fitting rest on its last line.
        return group([head, group(atLineStart && !hugged ? continuation : indent(continuation))]);
    }

    private printBinary(n: ParserRuleContext): Doc {
        const k = kind(n);
        const rightAssoc = k === "ConsExpr" || k === "ConsPattern";
        const operands: Node[] = [];
        const ops: Node[] = [];
        const isPipe = (operator: Node): boolean =>
            k === "UserOpExpr" && isTerm(operator) && ["|>", "!>"].includes(this.src(operator));
        const collect = (m: ParserRuleContext): void => {
            const [l, op, r] = kids(m);
            if (rightAssoc) {
                operands.push(l);
                ops.push(op);
                if (kind(r) === k) collect(r as ParserRuleContext);
                else operands.push(r);
            } else {
                if (kind(l) === k && isPipe(kids(l)[1]) === isPipe(op)) collect(l as ParserRuleContext);
                else operands.push(l);
                ops.push(op);
                operands.push(r);
            }
        };
        collect(n);
        const leading = this.takeLeadingOwnLineComments(firstTerm(operands[0]));
        if (rightAssoc) return [leading, this.printConsExprOrPattern(operands, ops)];
        if (isPipe(ops[0])) {
            const first = this.print(operands[0]);
            const breakPoint = this.flat > 0 ? " " : line;
            const steps = ops.map((op, i) => [
                this.after(lastTerm(operands[i]), breakPoint),
                this.print(this.ls(op)),
                this.after(lastTerm(op), " "),
                this.print(operands[i + 1]),
            ]);
            const pipeContinuation = this.matchGuardStart !== null && firstTerm(n) === this.matchGuardStart
                ? (value: Doc) => indent(indent(value))
                : indent;
            return [leading, group([first, pipeContinuation(steps)])];
        }

        // Break before the operator so continuations are leading (`\n + x`), matching
        // flix format's prettyBinary rather than trailing (`+ \n x`). An own-line comment
        // after the operator keeps a trailing form so the comment stays attached and
        // formatting stays idempotent (flix format does the same when afterOp is present).
        const links = ops.map((op, i) => {
            const breakPoint = this.flat > 0 ? " " : line;
            const operand = operands[i + 1];
            const opTerm = lastTerm(op);
            const operandFirst = firstTerm(operand);
            const commentAfterOp = (opTerm !== null && this.hasLineTrail(opTerm)) ||
                (operandFirst !== null && (this.info(operandFirst)?.lead[0]?.nl ?? 0) > 0);
            if (commentAfterOp) {
                return {
                    before: this.after(lastTerm(operands[i]), " "),
                    operator: this.print(op),
                    after: this.after(lastTerm(op), hardline),
                    operand: this.print(this.ls(operand)),
                };
            }
            return {
                before: this.after(lastTerm(operands[i]), breakPoint),
                operator: this.print(this.ls(op)),
                after: this.after(lastTerm(op), " "),
                operand: this.print(this.ls(operand)),
            };
        });
        const first = this.print(operands[0]);
        // Match-arm guards wrap one level deeper than the arm body so the
        // continuation stays visually separate from the statement under `=>`.
        const continuation = this.matchGuardStart !== null && firstTerm(n) === this.matchGuardStart
            ? (value: Doc) => indent(indent(value))
            : indent;
        const linkDoc = ({ before, operator, after, operand }: typeof links[number]): Doc =>
            [before, operator, after, operand];
        if (k !== "AddExpr" || !ops.every((op) => isTerm(op) && ttype(op) === this.L.PLUS)) {
            return [leading, group([first, continuation(links.map(linkDoc))])];
        }

        // A newline literal acts as a separator. Keep `+ "\n"` with the preceding text when
        // that segment fits; the next `+ operand` starts a new leading-operator segment.
        const segments: Doc[][] = [[first]];
        for (const [i, link] of links.entries()) {
            const left = firstTerm(operands[i]);
            const right = lastTerm(operands[i]);
            const newline = i > 0 && left && right && right.symbol.stop - left.symbol.start === 3 &&
                this.root.codePoints.slice(left.symbol.start, right.symbol.stop + 1).join("") === '"\\n"';
            if (newline) segments.push([link.before, link.operator, link.after, link.operand]);
            else segments[segments.length - 1].push(link.before, link.operator, link.after, link.operand);
        }
        const [head, ...tail] = segments;
        if (tail.length === 0) return [leading, group([first, continuation(head.slice(1))])];
        return [leading, group([
            group([head[0], continuation(head.slice(1))]),
            continuation(tail.map((parts) => group(parts))),
        ])];
    }

    /** True when the operator is list cons `::` (tight or spaced), not append `:::`. */
    private isConsColonColon(op: Node): boolean {
        return isTerm(op) && (ttype(op) === this.L.COLON_COLON || ttype(op) === this.L.COLON_COLON_TIGHT);
    }

    /**
     * Format each `::` run separately in chains that also contain list append.
     * `:::` stays spaced and starts its continuation line.
     */
    private printConsExprOrPattern(operands: Node[], ops: Node[]): Doc {
        if (ops.every((op) => this.isConsColonColon(op))) return this.printConsChain(operands, ops);

        const breakPoint = this.flat > 0 ? " " : line;
        const parts: Doc[] = [];
        let start = 0;
        for (let i = 0; i <= ops.length; i++) {
            const op = i < ops.length ? ops[i] : null;
            const append = op !== null && isTerm(op) && ttype(op) === this.L.COLON_COLON_COLON;
            if (!append && i < ops.length) continue;
            const segOperands = operands.slice(start, i + 1);
            const segOps = ops.slice(start, i);
            parts.push(segOps.length === 0
                ? this.print(this.ls(operands[start]))
                : this.printConsChain(segOperands, segOps));
            if (append && op !== null) {
                // Leading `:::` matches binary ops. An own-line comment after the
                // operator keeps a trailing break so the comment does not join with a
                // single space and then re-gap to LINE_COMMENT_GAP on the next pass.
                const opTerm = lastTerm(op);
                const nextFirst = firstTerm(operands[i + 1]);
                const commentAfterOp = (opTerm !== null && this.hasLineTrail(opTerm)) ||
                    (nextFirst !== null && (this.info(nextFirst)?.lead[0]?.nl ?? 0) > 0);
                if (commentAfterOp) {
                    parts.push(
                        this.after(lastTerm(operands[i]), " "),
                        this.print(op),
                        this.after(lastTerm(op), hardline),
                    );
                } else {
                    // `ls(op)` marks the operator as a line start so a lead comment on
                    // the continuation does not insert an extra hardline (blank line).
                    parts.push(
                        this.after(lastTerm(operands[i]), breakPoint),
                        this.print(this.ls(op)),
                        this.after(lastTerm(op), " "),
                    );
                }
                start = i + 1;
            }
        }
        return group([parts[0], indent(parts.slice(1))]);
    }

    /** List cons is spaced, except where a glued comment requires a tight operator. */
    private printConsChain(operands: Node[], ops: Node[]): Doc {
        const first = this.print(operands[0]);
        // A chain that opens a match-arm guard wraps one level deeper than the arm body.
        const continuation = this.matchGuardStart !== null && firstTerm(operands[0]) === this.matchGuardStart
            ? (value: Doc) => indent(indent(value))
            : indent;
        const breakPoint = this.flat > 0 ? " " : line;
        const links = ops.map((op, i): Doc => {
            const operand = operands[i + 1];
            if (isTerm(op) && ttype(op) === this.L.COLON_COLON_TIGHT && this.consHasGluedComment(op, operand)) {
                // The enclosing indent positions a break after a glued line comment.
                return [
                    this.after(lastTerm(operands[i]), ""),
                    this.print(op),
                    this.after(op, ""),
                    this.print(this.ls(operand)),
                ];
            }

            const firstOperand = firstTerm(operand);
            const hasOwnLineCommentBefore = (this.info(op as TerminalNode)?.lead[0]?.nl ?? 0) > 0;
            const hasOwnLineCommentAfter = firstOperand !== null && (this.info(firstOperand)?.lead[0]?.nl ?? 0) > 0;
            return [
                this.after(lastTerm(operands[i]), hasOwnLineCommentBefore ? hardline : breakPoint),
                this.print(this.ls(op)),
                this.after(lastTerm(op), hasOwnLineCommentAfter ? hardline : " "),
                this.print(this.ls(operand)),
            ];
        });
        return group([first, continuation(links)]);
    }

    /** True when a tight `::` has a comment with no whitespace between the comment and the operator. */
    private consHasGluedComment(op: TerminalNode, right: Node): boolean {
        const info = this.info(op);
        if (info && (info.trail.length > 0 || info.lead.some((comment) => comment.nl === 0))) return true;
        const next = firstTerm(right);
        const lead = next && this.info(next)?.lead;
        return !!lead && lead.some((comment) => comment.nl === 0);
    }

    // ------------------------------------------------------- annotations, strings

    private printAnnotations(n: ParserRuleContext): Doc {
        const anns = kids(n);
        const out: Doc[] = [];
        anns.forEach((a, i) => {
            out.push(this.print(a));
            const next = i + 1 < anns.length ? firstTerm(anns[i + 1]) : nextTerm(n);
            const lastTok = lastTerm(a);
            out.push(this.onNewLine(next) || (lastTok !== null && this.hasLineTrail(lastTok)) ? hardline : " ");
        });
        return out;
    }

    private printString(n: ParserRuleContext): Doc {
        const out: Doc[] = [];
        for (const c of kids(n)) {
            if (isTerm(c)) {
                out.push(this.tok(c));
            } else {
                this.flat++;
                out.push(this.print(c));
                this.flat--;
            }
        }
        return out;
    }
}
