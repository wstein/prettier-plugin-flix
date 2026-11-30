let formatter;

self.addEventListener("message", async ({ data }) => {
    const { id, source, options, asset } = data;
    let formatFlixPreview;
    let scrollTokenAnchors;
    try {
        formatter ??= import(new URL(asset, self.location.href));
        const module = await formatter;
        await module.loadFormatterGrammar(options);
        formatFlixPreview = module.formatFlixPreview;
        scrollTokenAnchors = module.scrollTokenAnchors;
    } catch {
        // Forget a failed import so the next message can retry in this worker.
        formatter = undefined;
        self.postMessage({ id, failure: "load" });
        return;
    }
    try {
        const result = await formatFlixPreview(source, options);
        // Recovery can preserve invalid spans; only a complete successful format
        // supplies token correspondence. A mismatch falls back to line mapping.
        if (!result.error && result.output !== undefined && scrollTokenAnchors) {
            try {
                result.anchors = scrollTokenAnchors(source, result.output, options);
            } catch {
                result.anchors = null;
            }
        }
        self.postMessage({ id, ...result });
    } catch (error) {
        self.postMessage({ id, error: { message: error.message, location: error.loc?.start } });
    }
});
