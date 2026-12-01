import { buildDiffChunks } from "./playground-diff-chunks.js";

function lineIndex(doc, position) {
    // A chunk may end one position past the document when it includes its last line.
    return position > doc.length ? doc.lines : doc.lineAt(position).number - 1;
}

function mapLine(line, changes, from, to) {
    let offset = 0;
    for (const change of changes) {
        const [start, end] = change[from];
        const [targetStart, targetEnd] = change[to];
        if (line < start) break;
        if (line < end) {
            return targetStart + (line - start) * (targetEnd - targetStart) / (end - start);
        }
        offset = targetEnd - end;
    }
    return line + offset;
}

/** Declaration starters used as sync calibration points (allows module indent). */
const DECL_ANCHOR = /^\s*(?:pub\s+)?(def|law|enum|struct|alias|trait|instance|eff|mod|rel|lat|type)\b(?:\s+alias)?\s*(`[^`]+`|[A-Za-z_][\w']*)?/;

/**
 * Collect declaration anchors from a CodeMirror document.
 * Keys are kind + name so matching survives wrapping that rewrites the rest of the line.
 */
export function declarationAnchors(doc) {
    const anchors = [];
    for (let number = 1; number <= doc.lines; number++) {
        const text = doc.line(number).text;
        const match = DECL_ANCHOR.exec(text);
        if (!match) continue;
        const kind = match[1] === "type" && /^\s*(?:pub\s+)?type\s+alias\b/.test(text) ? "alias" : match[1];
        const name = match[2] ?? "";
        anchors.push({ line: number - 1, key: `${kind}\0${name}` });
    }
    return anchors;
}

/** Pair source and target anchors that share the same kind+name, in document order. */
export function matchDeclarationAnchors(before, after) {
    const pending = new Map();
    for (const anchor of after) {
        const queue = pending.get(anchor.key);
        if (queue) queue.push(anchor.line);
        else pending.set(anchor.key, [anchor.line]);
    }
    const pairs = [];
    for (const anchor of before) {
        const queue = pending.get(anchor.key);
        if (!queue?.length) continue;
        pairs.push([anchor.line, queue.shift()]);
    }
    return pairs;
}

/**
 * Map a (possibly fractional) line using matched declaration anchors as fixed points.
 * Returns null when there are no pairs so callers can fall back to diff mapping.
 */
export function mapLineByAnchors(line, points) {
    if (!points.length) return null;
    for (const [source, target] of points) {
        if (line === source) return target;
    }
    if (line < points[0][0]) return points[0][1] + (line - points[0][0]);
    const last = points[points.length - 1];
    if (line > last[0]) return last[1] + (line - last[0]);
    for (let index = 0; index < points.length - 1; index++) {
        const [start, targetStart] = points[index];
        const [end, targetEnd] = points[index + 1];
        if (line > end) continue;
        if (end === start) return targetStart;
        return targetStart + (line - start) * (targetEnd - targetStart) / (end - start);
    }
    return line;
}

function buildLineChanges(before, after) {
    return buildDiffChunks(before, after).map((chunk) => [
        [lineIndex(before, chunk.fromA), lineIndex(before, chunk.toA)],
        [lineIndex(after, chunk.fromB), lineIndex(after, chunk.toB)],
    ]);
}

/** Map a source line onto the target document, preferring declaration anchors. */
export function mapSyncedLine(line, before, after, from = 0, to = 1) {
    const pairs = matchDeclarationAnchors(declarationAnchors(before), declarationAnchors(after));
    const points = pairs.map((pair) => [pair[from], pair[to]]).sort((a, b) => a[0] - b[0]);
    const anchored = mapLineByAnchors(line, points);
    if (anchored !== null) return anchored;
    return mapLine(line, buildLineChanges(before, after), from, to);
}

/** Build one reversible interpolation over positions both viewports can reach. */
export function createScrollMapping(sourceMax, targetMax, anchors) {
    if (sourceMax <= 0 || targetMax <= 0) return () => 0;
    const points = [[0, 0]];
    for (const [source, target] of anchors) {
        const previous = points.at(-1);
        if (source > previous[0] && target > previous[1] && source < sourceMax && target < targetMax) {
            points.push([source, target]);
        }
    }

    // Token positions describe content, but scrollTop stops a viewport before
    // the end of that content. Keep the token-aligned prefix and interpolate
    // the tail at up to twice the faster of 1:1 and whole-document scrolling.
    const forwardLimit = 2 * Math.max(1, targetMax / sourceMax);
    const reverseLimit = 2 * Math.max(1, sourceMax / targetMax);
    while (points.length > 1) {
        const [source, target] = points.at(-1);
        const dx = sourceMax - source;
        const dy = targetMax - target;
        if (dy <= forwardLimit * dx && dx <= reverseLimit * dy) break;
        points.pop();
    }
    points.push([sourceMax, targetMax]);

    return (position, from = 0) => {
        const to = 1 - from;
        const last = points.at(-1);
        if (position <= 0) return 0;
        if (position >= last[from]) return last[to];
        let low = 0;
        let high = points.length - 1;
        while (high - low > 1) {
            const middle = Math.floor((low + high) / 2);
            if (points[middle][from] <= position) low = middle;
            else high = middle;
        }
        const start = points[low], end = points[high];
        const fraction = (position - start[from]) / (end[from] - start[from]);
        return start[to] + fraction * (end[to] - start[to]);
    };
}

export function linkEditorScroll(input, output, canSync, signal, tokenAnchors = () => null) {
    const views = [input, output];
    const lastTop = views.map((view) => view.scrollDOM.scrollTop);
    let pixelCache;
    let suspended = false;

    function lineTop(view, line) {
        const bounded = Math.max(0, Math.min(view.state.doc.lines - 1, line));
        const index = Math.floor(bounded);
        const block = view.lineBlockAt(view.state.doc.line(index + 1).from);
        return view.documentPadding.top + block.top + (bounded - index) * block.height;
    }

    function sync(from) {
        const to = 1 - from;
        const source = views[from];
        const target = views[to];
        if (!canSync() || !target.scrollDOM.clientHeight) return;

        const current = views.map(view => view.state.doc);
        const heights = views.map(view => view.scrollDOM.clientHeight);
        const limits = views.map((view, index) => Math.max(0, view.scrollDOM.scrollHeight - heights[index]));
        if (!limits[from]) return;
        const anchors = tokenAnchors();
        if (!pixelCache || pixelCache.anchors !== anchors || views.some((_, i) =>
            current[i] !== pixelCache.documents[i] || heights[i] !== pixelCache.heights[i] || limits[i] !== pixelCache.limits[i])) {
            const [before, after] = current;
            let pairs = anchors;
            if (!pairs?.length) {
                pairs = matchDeclarationAnchors(declarationAnchors(before), declarationAnchors(after));
                if (!pairs.length) pairs = buildLineChanges(before, after).flatMap(([a, b]) =>
                    [[a[0], b[0]], [a[1], b[1]]]);
            }
            const pixels = pairs.map(([a, b]) => [lineTop(views[0], a), lineTop(views[1], b)]);
            pixelCache = { anchors, documents: current, heights, limits,
                map: createScrollMapping(limits[0], limits[1], pixels) };
        }
        target.scrollDOM.scrollTop = pixelCache.map(source.scrollDOM.scrollTop, from);
        lastTop[to] = target.scrollDOM.scrollTop;
    }

    views.forEach((view, index) => {
        view.scrollDOM.addEventListener("scroll", () => {
            const top = view.scrollDOM.scrollTop;
            if (top === lastTop[index]) return;
            lastTop[index] = top;
            if (!suspended) sync(index);
        }, { passive: true, signal });
    });

    const resync = () => {
        suspended = false;
        sync(0);
    };
    resync.revealCursor = () => {
        suspended = false;
        const anchors = tokenAnchors();
        if (!canSync() || !anchors?.length || !output.scrollDOM.clientHeight) return;
        const head = input.state.selection.main.head;
        const line = input.state.doc.lineAt(head);
        // Worker anchors use a fraction of the line in Unicode code points.
        // At end of line, keep the caret on this side of the next line's first token.
        const position = head === line.to ? line.number : line.number - 1 +
            Array.from(line.text.slice(0, head - line.from)).length / Array.from(line.text).length;
        let low = 0, high = anchors.length;
        while (low < high) {
            const mid = Math.floor((low + high) / 2);
            const beforeCaret = head === line.to ? anchors[mid][0] < position : anchors[mid][0] <= position;
            if (beforeCaret) low = mid + 1;
            else high = mid;
        }
        let index = Math.max(0, low - 1);
        // In leading indentation prefer this line's first token.
        if (low < anchors.length && anchors[index][0] < line.number - 1 && anchors[low][0] < line.number) index = low;
        const target = Math.floor(anchors[index][1]);
        const block = output.lineBlockAt(output.state.doc.line(target + 1).from);
        const scroller = output.scrollDOM;
        const top = output.documentPadding.top + block.top;
        const bottom = top + block.height;
        const margin = Math.min(block.height, scroller.clientHeight / 4);
        if (top < scroller.scrollTop) scroller.scrollTop = top - margin;
        else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = bottom + margin - scroller.clientHeight;
        lastTop[1] = scroller.scrollTop;
    };
    resync.suspend = () => { suspended = true; };
    return resync;
}
