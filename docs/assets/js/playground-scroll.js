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

/** Interpolate monotone pixel anchors, including the actual scroll boundaries. */
export function mapScrollPosition(position, sourceMax, targetMax, anchors) {
    if (sourceMax <= 0 || targetMax <= 0) return 0;
    const points = [[0, 0]];
    for (const [source, target] of anchors) {
        const previous = points[points.length - 1];
        if (source > previous[0] && target > previous[1] && source < sourceMax && target < targetMax) {
            points.push([source, target]);
        }
    }
    points.push([sourceMax, targetMax]);
    const x = Math.max(0, Math.min(sourceMax, position));
    for (let index = 1; index < points.length; index++) {
        const [end, targetEnd] = points[index];
        if (x > end) continue;
        const [start, targetStart] = points[index - 1];
        return targetStart + (x - start) * (targetEnd - targetStart) / (end - start);
    }
    return targetMax;
}

export function linkEditorScroll(input, output, canSync, signal, tokenAnchors = () => null) {
    const views = [input, output];
    const lastTop = views.map((view) => view.scrollDOM.scrollTop);
    let documents;
    let changes;
    let points;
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

        // replaceCode swaps document identity, so the map rebuilds on the next sync.
        const current = views.map((view) => view.state.doc);
        if (!documents || current.some((doc, index) => doc !== documents[index])) {
            documents = current;
            const [before, after] = documents;
            changes = buildLineChanges(before, after);
            const pairs = matchDeclarationAnchors(declarationAnchors(before), declarationAnchors(after));
            points = [
                pairs,
                pairs.map(([a, b]) => [b, a]).sort((a, b) => a[0] - b[0]),
            ];
        }

        const limits = views.map((view) => Math.max(0, view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight));
        const anchors = tokenAnchors();
        if (anchors?.length) {
            if (!pixelCache || pixelCache.anchors !== anchors ||
                current.some((doc, index) => doc !== pixelCache.documents[index]) ||
                limits.some((limit, index) => limit !== pixelCache.limits[index])) {
                pixelCache = {
                    anchors, documents: current, limits,
                    points: anchors.map(([a, b]) => [lineTop(views[0], a), lineTop(views[1], b)]),
                };
            }
            const pixelPoints = from === 0 ? pixelCache.points : pixelCache.points.map(([a, b]) => [b, a]);
            target.scrollDOM.scrollTop = mapScrollPosition(source.scrollDOM.scrollTop, limits[from], limits[to], pixelPoints);
            lastTop[to] = target.scrollDOM.scrollTop;
            return;
        }
        // Initial and recovered previews have no validated token correspondence.
        // Keep the existing line mapping, with exact top and bottom positions.
        if (source.scrollDOM.scrollTop <= 0 || source.scrollDOM.scrollTop >= limits[from]) {
            target.scrollDOM.scrollTop = source.scrollDOM.scrollTop <= 0 ? 0 : limits[to];
            lastTop[to] = target.scrollDOM.scrollTop;
            return;
        }
        const height = Math.max(0, source.scrollDOM.scrollTop - source.documentPadding.top);
        const block = source.lineBlockAtHeight(height);
        const line = lineIndex(source.state.doc, block.from) + (height - block.top) / block.height;
        const anchored = mapLineByAnchors(line, points[from]);
        const mapped = Math.max(0, Math.min(
            target.state.doc.lines - 1,
            anchored !== null ? anchored : mapLine(line, changes, from, to),
        ));
        const index = Math.floor(mapped);
        const targetBlock = target.lineBlockAt(target.state.doc.line(index + 1).from);
        target.scrollDOM.scrollTop = targetBlock.top + (mapped - index) * targetBlock.height +
            Math.min(source.scrollDOM.scrollTop, target.documentPadding.top);

        // Record the actual position after browser clamping so its scroll event cannot feed back.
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
    resync.suspend = () => { suspended = true; };
    return resync;
}
