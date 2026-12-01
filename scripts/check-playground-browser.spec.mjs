import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const siteRoot = fileURLToPath(new URL("../docs/public", import.meta.url));
const basePath = "/prettier-plugin-flix/";
const contentTypes = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "text/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".wasm": "application/wasm",
};

let server;
let siteUrl;
let unavailableFormatter;
const requestedGrammars = new Set();

// Keep the same base path as GitHub Pages so fixture URLs and worker imports
// exercise the files that will actually be deployed.
test.beforeAll(async () => {
    await readFile(resolve(siteRoot, "playground/index.html"));
    server = createServer(async (request, response) => {
        try {
            const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
            const grammar = path.match(/\/grammar-(079|080|081)-[A-Z0-9]+\.js$/);
            if (grammar) requestedGrammars.add(grammar[1]);
            if (unavailableFormatter?.test(path)) {
                response.writeHead(404).end();
                return;
            }
            const relative = path.slice(basePath.length);
            const file = resolve(siteRoot, relative, ...(path.endsWith("/") ? ["index.html"] : []));
            if (!path.startsWith(basePath) || !file.startsWith(siteRoot + sep)) {
                response.writeHead(404).end();
                return;
            }
            const body = await readFile(file);
            response.writeHead(200, {
                "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream",
            }).end(body);
        } catch (error) {
            response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
        }
    });
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    siteUrl = `http://127.0.0.1:${server.address().port}${basePath}`;
});

test.afterAll(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
});

test.use({
    browserName: "chromium",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
});

test("catalog and Playground publish share previews and keep the mobile brand link compact", async ({ page }) => {
    const deployedOrigin = "https://wstein.github.io";
    await page.setViewportSize({ width: 320, height: 760 });

    for (const [path, catalogPath] of [
        ["", ""],
        ["formatting/", ""],
        ["flix/0.80.0/playground/", "flix/0.80.0/"],
    ]) {
        await page.goto(siteUrl + path);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", await page.title());
        await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", deployedOrigin + basePath + path);
        const image = basePath + catalogPath + "branding/social-preview.png";
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", deployedOrigin + image);
        expect((await page.request.get(new URL(image, siteUrl).href)).ok()).toBe(true);

        const toolbar = page.getByRole("navigation", { name: "Site" });
        const brand = toolbar.getByRole("link", { name: "Prettier Plugin for Flix", exact: true });
        const logo = brand.locator("img");
        await expect(logo).toHaveAttribute("alt", "");
        await expect(logo).toHaveAttribute("src", basePath + catalogPath + "branding/favicon.svg");
        await expect(logo).toHaveJSProperty("naturalWidth", 16);
        expect((await logo.boundingBox()).width).toBe(20);
        expect(await toolbar.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);
    }
});

test("the catalog switcher preserves the page, query, and fragment in both directions", async ({ page }) => {
    const suffix = "formatting/?from=guide#line-width-and-indentation";
    const picker = page.getByLabel("Flix syntax version for this catalog");
    for (const [prefix, initial] of [["", "0.81.0"], ["flix/0.80.0/", "0.80.0"], ["flix/0.81.0/", "0.81.0"]]) {
        await page.goto(siteUrl + prefix + suffix);
        await expect(picker).toHaveValue(initial);
        await picker.selectOption("0.79.0");
        await expect(page).toHaveURL(siteUrl + "flix/0.79.0/" + suffix);
        await expect(picker).toHaveValue("0.79.0");
        await picker.selectOption("0.81.0");
        await expect(page).toHaveURL(siteUrl + suffix);
    }
});

test("catalog version links work with JavaScript disabled", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
        const page = await context.newPage();
        await page.goto(siteUrl + "flix/0.79.0/formatting/");
        await expect(page.getByLabel("Flix syntax version for this catalog")).toBeHidden();
        await page.getByRole("link", { name: "0.81.0 (default)", exact: true }).click();
        await expect(page).toHaveURL(siteUrl + "formatting/");
        await page.getByRole("link", { name: "0.79.0", exact: true }).click();
        await expect(page).toHaveURL(siteUrl + "flix/0.79.0/formatting/");
    } finally {
        await context.close();
    }
});

test("inline search finds both documentation pages and still finds fixtures", async ({ page }) => {
    await page.goto(siteUrl);
    const search = page.getByRole("search", { name: "Catalog" });
    const input = search.getByRole("searchbox");
    const results = search.locator(".site-search-dropdown");

    await input.fill("formatting style");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    const style = results.getByRole("link", { name: /Flix formatting style/ });
    await expect(style).toHaveAttribute("href", basePath + "formatting/");
    await input.press("ArrowDown");
    await expect(style).toBeFocused();
    await style.press("Enter");
    await expect(page).toHaveURL(/\/formatting\/$/);

    await page.setViewportSize({ width: 390, height: 760 });
    await input.fill("comprehensions and parallel bindings");
    await expect(style).toBeVisible();
    await input.press("Escape");
    await expect(results).toBeHidden();
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(input).toBeFocused();

    await input.fill("before and after");
    await expect(results.getByRole("link", { name: /Before and after/ })).toHaveAttribute("href", basePath + "examples/");
    await input.press("Enter");
    await expect(page).toHaveURL(/\/examples\/$/);

    await input.fill("block comments at the end of a line");
    await expect(results.getByRole("link", { name: /Block comments at the end of a line/ }))
        .toHaveAttribute("href", basePath + "comments/#trailing-block-comment");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await input.clear();
    await expect(results).toBeHidden();
});

test("width output names its columns and keeps the configured handoff", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(siteUrl + "declarations/#arrow-return-with-list");
    const fixture = page.locator("#arrow-return-with-list");
    const variant = fixture.locator("details").filter({ has: page.getByText("Output at 100 columns", { exact: true }) });
    const summary = variant.locator("summary");
    await expect(summary).toBeVisible();
    await summary.click();
    await expect(variant).toHaveAttribute("open", "");
    const caption = variant.locator("figcaption");
    const link = caption.getByRole("link", { name: "Open with these settings" });
    const code = variant.locator("pre");
    await expect(caption.locator(".fixture-variant-setting")).toHaveCount(0);
    await expect(caption.locator(".fixture-variant-description")).toHaveCount(0);
    await expect(link).toBeVisible();
    const boxes = async () => Promise.all([caption, link, code].map((item) => item.boundingBox()));
    let [captionBox, linkBox, codeBox] = await boxes();
    expect(Math.abs(captionBox.x + captionBox.width - linkBox.x - linkBox.width)).toBeLessThan(2);
    expect(codeBox.y).toBeGreaterThan(captionBox.y + captionBox.height);

    await page.setViewportSize({ width: 390, height: 844 });
    [captionBox, linkBox, codeBox] = await boxes();
    expect(codeBox.y).toBeGreaterThan(linkBox.y + linkBox.height);
    await link.click();
    await expect(page).toHaveURL(/playground\/\?.*variant=1/);
    await expect(page.getByRole("textbox", { name: "Flix input" })).toContainText("pub def lift5");
    await expect(page.getByLabel("Line width")).toHaveValue("100");
});

test("the catalog gives embedded editors room and aligns the header with the chapters", async ({ page }) => {
    const heading = page.getByRole("heading", { name: "Before and after", exact: true });
    const chapters = page.getByRole("navigation", { name: "Documentation" });
    const siteLink = page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Prettier Plugin for Flix" });
    const fixture = page.locator("[data-embedded-playground]").first();
    const input = fixture.locator(".playground-pane").first();
    const preview = fixture.locator(".playground-pane").last();

    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(siteUrl + "examples/");
    await expect(heading).toBeVisible();
    const guide = chapters.getByRole("list", { name: "Start here" });
    await expect(guide.getByRole("link")).toHaveText([
        "Formatting style",
        "Format references",
        "Before and after",
        "Playground",
    ]);
    await expect(guide.getByRole("link", { name: "Before and after" })).toHaveAttribute("aria-current", "page");
    const constructs = chapters.getByRole("list", { name: "By construct" });
    await expect(constructs.locator(":scope > li > a")).toHaveText(["Declarations", "Expressions", "Datalog", "Strings"]);
    await expect(constructs.getByRole("list", { name: "Declarations" }).getByRole("link"))
        .toHaveText(["Modules and members", "Signatures and effect sets", "Types and constraints"]);
    await expect(constructs.getByRole("list", { name: "Expressions" }).getByRole("link"))
        .toHaveText(["Calls and pipelines", "Operators and control flow", "Alignment", "Other constructs"]);
    await expect(chapters.getByRole("list", { name: "Cross-cutting" }).getByRole("link"))
        .toHaveText(["Comments", "Whitespace-sensitive syntax", "Syntax errors", "Options"]);
    await expect(fixture.getByRole("textbox", { name: "Flix input" })).toBeVisible();
    expect((await siteLink.boundingBox()).x).toBeCloseTo((await chapters.boundingBox()).x, 0);
    expect((await input.boundingBox()).y).toBeCloseTo((await preview.boundingBox()).y, 0);

    for (const width of [1120, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(guide.getByRole("link", { name: "Formatting style" })).toBeVisible();
        expect((await preview.boundingBox()).y).toBeGreaterThan((await input.boundingBox()).y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }

    for (const catalog of ["", "flix/0.80.0/"]) {
        await page.goto(siteUrl + catalog + "examples/");
        for (const chapter of ["Declarations", "Expressions"]) {
            const links = constructs.getByRole("list", { name: chapter }).getByRole("link");
            const sections = await links.evaluateAll((items) => items.map(({ href, textContent }) => [href, textContent]));
            for (const [href, title] of sections) {
                expect(href).toContain(siteUrl + catalog + chapter.toLowerCase() + "/#");
                await page.goto(href);
                await expect(page.locator(":target")).toHaveText(title);
            }
        }
    }
});

test("both editors move their column guide with the configured width and horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1250, height: 850 });
    await page.goto(siteUrl + "playground/");
    const width = page.getByLabel("Line width");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const editors = [input, preview];

    async function expectGuide(editor, columns) {
        const { position, expected } = await editor.evaluate((content, columns) => {
            const lineStyle = getComputedStyle(content.querySelector(".cm-line"));
            const context = document.createElement("canvas").getContext("2d");
            context.font = lineStyle.font;
            return {
                position: parseFloat(getComputedStyle(content).backgroundPositionX),
                expected: parseFloat(lineStyle.paddingLeft) + context.measureText("0".repeat(columns)).width,
            };
        }, columns);
        expect(Math.abs(position - expected)).toBeLessThan(1);
    }

    await expect(width).toHaveValue("100");
    const literal = "x".repeat(240);
    await input.fill(`def message(): String = "${literal}"`);
    await expect(preview).toContainText(literal);
    for (const editor of editors) await expectGuide(editor, 100);

    await width.fill("80");
    for (const editor of editors) {
        await expectGuide(editor, 80);
        const scrolled = await editor.evaluate((content) => {
            const scroller = content.closest(".cm-scroller");
            const guide = () => content.getBoundingClientRect().left +
                parseFloat(getComputedStyle(content).backgroundPositionX);
            scroller.scrollLeft = 0;
            const before = guide();
            scroller.scrollLeft = 240;
            return { delta: before - guide(), scrollLeft: scroller.scrollLeft };
        });
        expect(scrolled.scrollLeft).toBeGreaterThan(0);
        expect(scrolled.delta).toBeCloseTo(scrolled.scrollLeft);
    }

    const theme = page.getByLabel("Theme");
    await theme.selectOption("light");
    const light = await input.evaluate((content) => getComputedStyle(content).backgroundImage);
    await theme.selectOption("dark");
    const dark = await input.evaluate((content) => getComputedStyle(content).backgroundImage);
    expect(light).not.toBe("none");
    expect(dark).not.toBe("none");
    expect(dark).not.toBe(light);

    await page.getByRole("button", { name: "Diff", exact: true }).click();
    await expect(preview).toBeHidden();
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await expectGuide(preview, 80);
    await width.clear();
    for (const editor of editors) await expect(editor).toHaveCSS("background-position-x", "-1px");
});

test("the column guide is reachable with short lines and in the diff", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 850 });
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    await page.getByLabel("Line width").fill("160");
    await input.fill("def short():Int32=1");
    await expect(preview).toHaveText("def short(): Int32 = 1");

    for (const editor of [input, preview]) {
        const guide = await editor.evaluate((content) => {
            const scroller = content.closest(".cm-scroller");
            const x = parseFloat(getComputedStyle(content).backgroundPositionX);
            scroller.scrollLeft = scroller.scrollWidth;
            const area = content.getBoundingClientRect();
            const visible = scroller.getBoundingClientRect();
            return x > 0 && x < area.width && area.left + x < visible.right && scroller.scrollLeft > 0;
        });
        expect(guide).toBe(true);
    }

    await page.getByRole("button", { name: "Diff", exact: true }).click();
    const row = page.locator(".playground-diff .diff-added").first();
    await expect(row).toBeVisible();
    const guide = await row.evaluate((line) => {
        const scroller = line.closest(".playground-diff");
        const style = getComputedStyle(line);
        const x = parseFloat(style.backgroundPositionX);
        scroller.scrollLeft = scroller.scrollWidth;
        const area = line.getBoundingClientRect();
        return style.backgroundImage !== "none" && x > 0 && x < area.width &&
            area.left + x < scroller.getBoundingClientRect().right && scroller.scrollLeft > 0;
    });
    expect(guide).toBe(true);
});

test("sync scroll follows matching code in both directions across formatting changes", async ({ page }) => {
    await page.setViewportSize({ width: 1450, height: 850 });
    await page.goto(siteUrl + "playground/");
    await expect(page.getByLabel("Example")).toBeEnabled();
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const header = page.locator(".playground-preview-header");
    const toggle = header.getByRole("checkbox", { name: "Sync scroll" });
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    const lines = [
        ...Array.from({ length: 10 }, (_, i) =>
            `def prep${i}(): Int32 = { let first = ${i}; let second = 1; first + second }`),
        ...Array.from({ length: 60 }, (_, i) => `def checkpoint${i}(): Int32 = ${i}`),
    ];
    await input.fill(lines.join("\n") + "\n");
    await expect(status).toHaveText("");
    const scrollTop = (editor) => editor.evaluate((content) => content.closest(".cm-scroller").scrollTop);
    const topLine = (editor) => editor.evaluate((content) => {
        const top = content.closest(".cm-scroller").getBoundingClientRect().top;
        return [...content.querySelectorAll(".cm-line")]
            .find((line) => line.getBoundingClientRect().bottom > top + 2)?.textContent;
    });
    const scrollBeforeLine = (editor, lineIndex) => editor.evaluate((content, index) => {
        const line = content.querySelector(".cm-line");
        const padding = parseFloat(getComputedStyle(content).paddingTop);
        content.closest(".cm-scroller").scrollTop = padding + index * line.getBoundingClientRect().height + 2;
    }, lineIndex);

    await expect(toggle).toBeChecked();
    const formatted = header.getByRole("button", { name: "Formatted", exact: true });
    expect((await toggle.boundingBox()).x).toBeLessThan((await formatted.boundingBox()).x);
    await scrollBeforeLine(input, 18);
    await expect.poll(() => topLine(input)).toBe(lines[18]);
    await expect.poll(() => topLine(preview)).toBe(lines[18]);
    expect(await scrollTop(preview)).toBeGreaterThan(await scrollTop(input) + 150);

    await scrollBeforeLine(input, 22);
    await expect.poll(() => topLine(preview)).toBe(lines[22]);
    await preview.evaluate((content, target) => {
        const line = [...content.querySelectorAll(".cm-line")].find((line) => line.textContent === target);
        const scroller = content.closest(".cm-scroller");
        scroller.scrollTop += line.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 2;
    }, lines[25]);
    await expect.poll(() => topLine(input)).toBe(lines[25]);

    await page.getByRole("button", { name: "Diff", exact: true }).click();
    await expect(toggle).toBeDisabled();
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await expect(toggle).toBeChecked();
    await expect(toggle).toBeEnabled();

    // Replacing the expanding prelude removes the line offset between editors.
    const updated = lines.slice(10);
    await input.fill(updated.join("\n") + "\n");
    await expect(status).toHaveText("");
    await scrollBeforeLine(input, 12);
    await expect.poll(() => topLine(preview)).toBe(updated[12]);

    await toggle.uncheck();
    const previous = await scrollTop(preview);
    await scrollBeforeLine(input, 20);
    await expect.poll(() => topLine(input)).toBe(updated[20]);
    expect(await scrollTop(preview)).toBe(previous);
});

for (const embedded of [false, true]) {
    test(`sync scroll follows token positions and both bounds in ${embedded ? "embedded" : "standalone"} editor`, async ({ page }) => {
        await page.setViewportSize({ width: 1450, height: 850 });
        await page.goto(siteUrl + (embedded ? "comments/#trailing-block-comment" : "playground/"));
        const editor = embedded ? page.locator("#trailing-block-comment [data-embedded-playground]") : page.locator("[data-full-playground]");
        const input = editor.getByRole("textbox", { name: "Flix input" });
        const preview = editor.getByRole("textbox", { name: "Preview" });
        const status = editor.getByRole("status", { includeHidden: true });
        const width = editor.getByLabel("Line width");
        const source = [
            "def many(): Int32 = {",
            ...Array.from({ length: 44 }, (_, i) =>
                `    let v${i} = List.map(x -> x + 1, List#{1, 2, 3, 4, 5, 6});`),
            "    1",
            "}",
        ].join("\n") + "\n";
        await expect(input).toBeVisible();
        await input.fill(source);
        await width.fill("40");
        await expect(status).toHaveText("");
        await expect(preview).toContainText("def many(): Int32 =");
        const metrics = (element) => element.evaluate((content) => {
            const scroller = content.closest(".cm-scroller");
            return { top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight, left: scroller.scrollLeft };
        });
        const scroll = (element, where) => element.evaluate((content, position) => {
            const scroller = content.closest(".cm-scroller");
            scroller.scrollTop = position === "bottom" ? scroller.scrollHeight : 0;
        }, where);
        const topLine = (element) => element.evaluate((content) => {
            const top = content.closest(".cm-scroller").getBoundingClientRect().top;
            return [...content.querySelectorAll(".cm-line")].find((line) => line.getBoundingClientRect().bottom > top + 2)?.textContent;
        });
        const scrollBeforeLine = (element, index) => element.evaluate((content, lineIndex) => {
            const line = content.querySelector(".cm-line");
            const padding = parseFloat(getComputedStyle(content).paddingTop);
            content.closest(".cm-scroller").scrollTop = padding + lineIndex * line.getBoundingClientRect().height + 2;
        }, index);
        await expect.poll(async () => (await metrics(preview)).max - (await metrics(input)).max).toBeGreaterThan(0);
        await scroll(input, "top");
        await expect.poll(async () => (await metrics(input)).top).toBe(0);
        await expect.poll(async () => (await metrics(preview)).top).toBe(0);
        // A single input pixel near EOF should not traverse a screenful of wrapped output.
        const { gap, scale } = await editor.evaluate(async root => {
            const [source, target] = root.querySelectorAll(".cm-scroller");
            source.scrollTop = source.scrollHeight - source.clientHeight - 1;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const targetMax = target.scrollHeight - target.clientHeight;
            return { gap: targetMax - target.scrollTop, scale: targetMax / (source.scrollHeight - source.clientHeight) };
        });
        expect(gap).toBeLessThanOrEqual(2 * scale + 1);
        await scroll(input, "bottom");
        await expect.poll(async () => { const m = await metrics(preview); return Math.abs(m.max - m.top); }).toBeLessThan(2);
        await scroll(preview, "top");
        await expect.poll(async () => (await metrics(input)).top).toBe(0);
        await scroll(preview, "bottom");
        await expect.poll(async () => { const m = await metrics(input); return Math.abs(m.max - m.top); }).toBeLessThan(2);
        await scroll(input, "top");
        await expect.poll(async () => (await metrics(preview)).top).toBe(0);

        await scrollBeforeLine(input, 9);
        await expect.poll(() => topLine(input)).toContain("let v8");
        await expect.poll(() => topLine(preview)).toContain("let v8");
        await width.fill("60");
        await expect(status).toHaveText("");
        await expect.poll(() => topLine(input)).toContain("let v8");
        await expect.poll(() => topLine(preview)).toContain("let v8");
        await preview.evaluate((content) => {
            const line = [...content.querySelectorAll(".cm-line")].find((item) => item.textContent.includes("let v9"));
            const scroller = content.closest(".cm-scroller");
            if (line) scroller.scrollTop += line.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 2;
        });
        await expect.poll(() => topLine(input)).toContain("let v9");
    });
}

test("embedded preview reveals the active cursor only when it leaves the viewport", async ({ page }) => {
    const id = "signature-effect-set-match-dot-comment-boundaries";
    await page.goto(siteUrl + "declarations/#" + id);
    const editor = page.locator("#" + id + " [data-embedded-playground]").first();
    const input = editor.getByRole("textbox", { name: "Flix input" });
    const output = editor.getByRole("textbox", { name: "Preview" });
    const top = () => output.evaluate(el => el.closest(".cm-scroller").scrollTop);
    await expect(input).toBeVisible();
    // A viewport that fits the source but only part of its formatted output.
    await editor.evaluate(root => {
        const input = root.querySelector("[data-input] .cm-content");
        const height = input.scrollHeight + 4;
        for (const pane of root.querySelectorAll(".cm-scroller")) pane.style.cssText +=
            `height:${height}px;max-height:${height}px;flex:none`;
    });
    await input.press("Control+End");
    await expect.poll(top).toBeGreaterThan(0);
    expect(await input.evaluate(el => {
        const pane = el.closest(".cm-scroller");
        return pane.scrollHeight - pane.clientHeight;
    })).toBe(0);
    const lastLineVisible = () => output.evaluate(el => {
        const bounds = el.closest(".cm-scroller").getBoundingClientRect();
        const line = [...el.querySelectorAll(".cm-line")].findLast(node => node.textContent.includes("s.substring"));
        const rect = line?.getBoundingClientRect();
        return rect && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    });
    await expect.poll(lastLineVisible).toBe(true);
    await input.press("End");
    await page.keyboard.insertText(" // cursor edit");
    await expect(editor.getByRole("status", { includeHidden: true })).toHaveText("");
    await expect(output).toContainText("// cursor edit");
    await expect.poll(lastLineVisible).toBe(true);
    const atEnd = await top();
    await input.press("Shift+ArrowLeft");
    await expect.poll(top).toBe(atEnd);
    await input.press("Control+Home");
    await expect.poll(top).toBe(0);
    await editor.getByRole("checkbox", { name: "Sync scroll" }).uncheck();
    await input.press("Control+End");
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await top()).toBe(0);
});

test("sync scroll remaps after a preview replace without another scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1450, height: 850 });
    await page.goto(siteUrl + "playground/");
    await expect(page.getByLabel("Example")).toBeEnabled();
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const header = page.locator(".playground-preview-header");
    const toggle = header.getByRole("checkbox", { name: "Sync scroll" });
    const width = page.getByLabel("Line width");
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    // Compact one-line prep bodies expand when the width shrinks, so the preview
    // gains lines above the checkpoint without the user scrolling again.
    const lines = [
        ...Array.from({ length: 12 }, (_, i) =>
            `def prep${i}(): Int32 = { let first = ${i}; let second = 1; first + second }`),
        ...Array.from({ length: 40 }, (_, i) => `def checkpoint${i}(): Int32 = ${i}`),
    ];
    await input.fill(lines.join("\n") + "\n");
    await width.fill("100");
    await expect(preview).toContainText("def checkpoint39(): Int32 = 39");
    await expect(status).toHaveText("");
    await expect(toggle).toBeChecked();
    const topLine = (editor) => editor.evaluate((content) => {
        const top = content.closest(".cm-scroller").getBoundingClientRect().top;
        return [...content.querySelectorAll(".cm-line")]
            .find((line) => line.getBoundingClientRect().bottom > top + 2)?.textContent;
    });
    const scrollBeforeLine = (editor, lineIndex) => editor.evaluate((content, index) => {
        const line = content.querySelector(".cm-line");
        const padding = parseFloat(getComputedStyle(content).paddingTop);
        content.closest(".cm-scroller").scrollTop = padding + index * line.getBoundingClientRect().height + 2;
    }, lineIndex);

    await scrollBeforeLine(input, 18);
    await expect.poll(() => topLine(input)).toBe(lines[18]);
    await expect.poll(() => topLine(preview)).toBe(lines[18]);

    await width.fill("40");
    await expect(status).toHaveText("");
    // Without resync-after-preview, the preview keeps its old scrollTop and drifts.
    await expect.poll(() => topLine(preview)).toBe(lines[18]);
    await expect.poll(() => topLine(input)).toBe(lines[18]);
});

test("sync scroll anchors keep a later declaration aligned after uneven wrapping", async ({ page }) => {
    await page.setViewportSize({ width: 1450, height: 850 });
    await page.goto(siteUrl + "playground/");
    await expect(page.getByLabel("Example")).toBeEnabled();
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const header = page.locator(".playground-preview-header");
    const toggle = header.getByRole("checkbox", { name: "Sync scroll" });
    const width = page.getByLabel("Line width");
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    // Early defs expand a lot at width 40; a late one-line def must stay pinned by name.
    // Enough trailing lines so the target can sit at the top of the scrollport.
    const lines = [
        ...Array.from({ length: 12 }, (_, i) =>
            `def prep${i}(): Int32 = { let first = ${i}; let second = 1; first + second }`),
        "def target(): Int32 = 99",
        ...Array.from({ length: 40 }, (_, i) => `def after${i}(): Int32 = ${i}`),
    ];
    const target = "def target(): Int32 = 99";
    const targetIndex = lines.indexOf(target);
    await input.fill(lines.join("\n") + "\n");
    await width.fill("100");
    await expect(status).toHaveText("");
    await expect(toggle).toBeChecked();
    const topLine = (editor) => editor.evaluate((content) => {
        const top = content.closest(".cm-scroller").getBoundingClientRect().top;
        return [...content.querySelectorAll(".cm-line")]
            .find((line) => line.getBoundingClientRect().bottom > top + 2)?.textContent;
    });
    const scrollBeforeLine = (editor, lineIndex) => editor.evaluate((content, index) => {
        const line = content.querySelector(".cm-line");
        const padding = parseFloat(getComputedStyle(content).paddingTop);
        content.closest(".cm-scroller").scrollTop = padding + index * line.getBoundingClientRect().height + 2;
    }, lineIndex);

    await scrollBeforeLine(input, targetIndex);
    await expect.poll(() => topLine(input)).toBe(target);
    await expect.poll(() => topLine(preview)).toBe(target);

    await width.fill("40");
    await expect(status).toHaveText("");
    // After uneven wrapping, declaration anchors must keep the same def on both panes.
    await expect.poll(() => topLine(input)).toBe(target);
    await expect.poll(() => topLine(preview)).toBe(target);
});

test("sync scroll anchors indented module members after uneven wrapping", async ({ page }) => {
    await page.setViewportSize({ width: 1450, height: 850 });
    await page.goto(siteUrl + "playground/");
    await expect(page.getByLabel("Example")).toBeEnabled();
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const header = page.locator(".playground-preview-header");
    const toggle = header.getByRole("checkbox", { name: "Sync scroll" });
    const width = page.getByLabel("Line width");
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    // Indented `pub def` must count as anchors; otherwise only `mod` pairs and Sync stays 1:1.
    const body = [
        ...Array.from({ length: 12 }, (_, i) =>
            `    pub def prep${i}(): Int32 = { let first = ${i}; let second = 1; first + second }`),
        "    pub def target(): Int32 = 99",
        ...Array.from({ length: 40 }, (_, i) => `    pub def after${i}(): Int32 = ${i}`),
    ];
    const lines = ["pub mod M {", ...body, "}"];
    const target = "    pub def target(): Int32 = 99";
    const targetIndex = lines.indexOf(target);
    await input.fill(lines.join("\n") + "\n");
    await width.fill("100");
    await expect(status).toHaveText("");
    await expect(toggle).toBeChecked();
    const topLine = (editor) => editor.evaluate((content) => {
        const top = content.closest(".cm-scroller").getBoundingClientRect().top;
        return [...content.querySelectorAll(".cm-line")]
            .find((line) => line.getBoundingClientRect().bottom > top + 2)?.textContent;
    });
    const scrollBeforeLine = (editor, lineIndex) => editor.evaluate((content, index) => {
        const line = content.querySelector(".cm-line");
        const padding = parseFloat(getComputedStyle(content).paddingTop);
        content.closest(".cm-scroller").scrollTop = padding + index * line.getBoundingClientRect().height + 2;
    }, lineIndex);

    await scrollBeforeLine(input, targetIndex);
    await expect.poll(() => topLine(input)).toBe(target);
    await expect.poll(() => topLine(preview)).toBe(target);

    await width.fill("40");
    await expect(status).toHaveText("");
    await expect.poll(() => topLine(input)).toBe(target);
    await expect.poll(() => topLine(preview)).toBe(target);
});

test("a shared repro keeps its code and original reference without fetching the source", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const raw = "https://raw.githubusercontent.com/flix/flix/fe909c20c7213088b72578a4f97f6e6f05f091ff/main/src/library/Fixpoint3/Boxable.flix";
    const blob = raw.replace("raw.githubusercontent.com", "github.com").replace("/flix/flix/", "/flix/flix/blob/");
    let requests = 0;
    await page.route(raw, (route) => {
        requests++;
        return route.abort();
    });
    await page.goto(siteUrl + "playground/");
    await expect(page.getByLabel("Example")).toBeEnabled();
    const input = page.getByRole("textbox", { name: "Flix input" });
    const repro = 'def demo(): String = "Grüße"';
    await input.fill(repro);
    await page.getByLabel("Line width").fill("60");
    await page.getByLabel("Flix version").selectOption("0.79.0");
    const open = page.locator(".playground-toolbar").getByRole("button", { name: "Load from GitHub…" });
    const dialog = page.getByRole("dialog", { name: "Load from GitHub" });
    await open.click();
    await expect(dialog.getByLabel("Source URL")).toBeFocused();
    await expect(dialog.getByRole("link", { name: "Boxable.flix permalink, lines 168–172" }))
        .toHaveAttribute("href", blob + "#L168-L172");
    await expect(dialog.getByRole("link", { name: "Boxable.flix Raw URL" })).toHaveAttribute("href", raw);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();

    await open.click();
    await dialog.getByLabel("Source URL").fill(blob + "#L168-L172");
    await dialog.getByRole("button", { name: "Attach as reference" }).click();
    await expect(dialog).toBeHidden();
    await expect(input).toHaveText(repro);
    const original = page.locator(".playground-statusbar").getByRole("link", { name: "Original · Boxable.flix:168–172" });
    await expect(original).toHaveAttribute("href", blob + "#L168-L172");
    await page.locator(".playground-toolbar").getByRole("button", { name: "Copy permalink" }).click();
    await expect(page.getByText("Permalink copied.")).toBeVisible();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    await page.goto(shared);
    await page.reload();
    await expect(input).toHaveText(repro);
    await expect(page.getByLabel("Example")).toHaveValue("");
    await expect(page.getByLabel("Line width")).toHaveValue("60");
    await expect(page.getByLabel("Flix version")).toHaveValue("0.79.0");
    await expect(original).toBeVisible();
    expect(requests).toBe(0);
});

test("a source-only link loads a complete pinned file on request and selects its original lines", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const raw = "https://raw.githubusercontent.com/flix/flix/fe909c20c7213088b72578a4f97f6e6f05f091ff/main/src/library/Fixpoint3/Boxable.flix";
    const lines = Array.from({ length: 200 }, (_, i) => `def original${i + 1}(): Int32 = ${i + 1}`);
    let requests = 0;
    const paused = Promise.withResolvers();
    await page.route(raw, async (route) => {
        requests++;
        if (requests === 1) return route.fulfill({ status: 404, body: "Not found" });
        const response = { contentType: "text/plain", body: lines.join("\n") + "\n" };
        if (requests === 2) {
            await paused.promise;
            return route.fulfill(response).catch(() => {});
        }
        return route.fulfill(response);
    });
    const params = new URLSearchParams({ sourceUrl: raw, sourceLines: "168-172", printWidth: "60" });
    await page.goto(siteUrl + "playground/#" + params);
    const input = page.getByRole("textbox", { name: "Flix input" });
    const open = page.locator(".playground-toolbar").getByRole("button", { name: "Load from GitHub…" });
    const dialog = page.getByRole("dialog", { name: "Load from GitHub" });
    const urlField = dialog.getByLabel("Source URL");
    const load = dialog.getByRole("button", { name: "Load", exact: true });
    await expect(input).toBeEmpty();
    await expect(page.getByRole("link", { name: "Original · Boxable.flix:168–172" })).toBeVisible();
    expect(requests).toBe(0);

    await open.click();
    await expect(urlField).toHaveValue(raw);
    await expect(urlField).toBeFocused();
    await urlField.fill(raw.replace(/\/[0-9a-f]{40}\//, "/main/"));
    await load.click();
    await expect(dialog.getByText("Use a GitHub file URL with a full commit SHA.")).toBeVisible();
    expect(requests).toBe(0);

    await urlField.fill(raw);
    await load.click();
    await expect(dialog.getByText("Could not load source. GitHub returned HTTP 404.")).toBeVisible();
    await expect(page.locator("[data-input] .cm-content")).toBeEmpty();

    await load.click();
    await expect.poll(() => requests).toBe(2);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    paused.resolve();
    await expect(input).toBeEmpty();

    await open.click();
    await expect(load).toBeEnabled();
    await load.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".playground-statusbar").getByText("Source loaded.")).toBeVisible();
    await expect(page.locator("[data-cursor-position]")).toHaveText(/Ln 168, Col 1 · \d+ selected/);
    await expect(input.locator(".cm-line").filter({ hasText: lines[167] })).toBeInViewport();
    await input.press("ControlOrMeta+Home");
    await expect(input).toContainText(lines[0]);
    await input.press("ControlOrMeta+End");
    await expect(input).toContainText(lines.at(-1));

    await page.getByRole("button", { name: "Copy source link" }).click();
    await expect(page.getByText("Source link copied.")).toBeVisible();
    const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    const fragment = new URLSearchParams(shared.hash.slice(1));
    expect(fragment.has("code")).toBe(false);
    expect(fragment.get("sourceUrl")).toBe(raw);
    expect(fragment.get("sourceLines")).toBe("168-172");
    expect(fragment.get("printWidth")).toBe("60");
    expect(requests).toBe(3);

    await page.setViewportSize({ width: 390, height: 780 });
    const statusbar = page.locator(".playground-statusbar");
    await expect(statusbar.getByRole("link", { name: "Original · Boxable.flix:168–172" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a cancelled GitHub import cannot clear a newer import's loading state", async ({ page }) => {
    const raw = "https://raw.githubusercontent.com/flix/flix/fe909c20c7213088b72578a4f97f6e6f05f091ff/Example.flix";
    await page.addInitScript((url) => {
        AbortSignal.any = undefined;
        const fetchOriginal = window.fetch;
        const requests = [];
        window.importRequests = requests;
        window.fetch = (input, options) => {
            if (input !== url) return fetchOriginal(input, options);
            const { promise, resolve } = Promise.withResolvers();
            requests.push({ signal: options.signal, resolve });
            return promise;
        };
    }, raw);
    await page.goto(siteUrl + "playground/");
    const open = page.getByRole("button", { name: "Load from GitHub…" });
    const dialog = page.getByRole("dialog", { name: "Load from GitHub" });
    const load = dialog.getByRole("button", { name: "Load", exact: true });
    const url = dialog.getByLabel("Source URL");
    const input = page.getByRole("textbox", { name: "Flix input" });
    await open.click();
    await url.fill(raw);
    await load.click();
    await expect.poll(() => page.evaluate(() => window.importRequests.length)).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => window.importRequests[0].signal.aborted)).toBe(true);

    await open.click();
    await expect(url).toBeEnabled();
    await url.fill(raw);
    await load.click();
    await expect.poll(() => page.evaluate(() => window.importRequests.length)).toBe(2);
    await page.evaluate(async () => {
        window.importRequests[0].resolve(new Response("def old(): Int32 = 1"));
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
    });
    await expect(load).toBeDisabled();
    await expect(dialog.getByText("Loading source…")).toBeVisible();
    await expect(input).not.toContainText("def old");

    await page.evaluate(() => window.importRequests[1].resolve(new Response("def newSource(): Int32 = 2")));
    await expect(dialog).toBeHidden();
    await expect(input).toHaveText("def newSource(): Int32 = 2");
});

test("embedded input highlights an edit on the next frame before the preview refreshes", async ({ page }) => {
    await page.goto(siteUrl + "comments/#trailing-block-comment");
    const editor = page.locator("#trailing-block-comment [data-embedded-playground]").first();
    const input = editor.getByRole("textbox", { name: "Flix input" });
    const output = editor.getByRole("textbox", { name: "Preview" });
    await expect(input.locator(".flix-token").first()).toBeVisible();
    await input.press("Control+End");
    const previousOutput = await output.textContent();
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.keyboard.insertText("\n// frame probe");
    await page.clock.runFor(32);
    expect(await input.locator(".flix-token").allTextContents()).toContain("// frame probe");
    expect(await output.textContent()).toBe(previousOutput);
    await page.clock.runFor(300);
    await expect(output).toContainText("// frame probe");
});

test("the live preview keeps trailing comments, reports cursor selection, and recovers from a syntax error", async ({ page }) => {
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const cursor = page.locator("[data-cursor-position]");
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    const title = page.getByRole("heading", { level: 1, name: "Playground", exact: true });
    await expect(title).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Site" }).getByRole("heading", { level: 1 }))
        .toHaveText("Playground");
    await expect(title.getByRole("link", { name: "Playground" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByLabel("Line width")).toHaveValue("100");
    await expect(page.getByLabel("Example")).toBeEnabled();
    await page.getByLabel("Example").selectOption("strings/itinerary.md");
    await expect(page.getByLabel("Line width")).toHaveValue("100");

    await input.fill("def first():Int32=1 /* first */\n\ndef second():Int32=2\n");
    await expect(preview).toContainText("def first(): Int32 = 1 /* first */");
    await expect(preview).toContainText("def second(): Int32 = 2");
    await input.press("ControlOrMeta+Home");
    await input.press("Shift+ArrowRight");
    await expect(cursor).toHaveText("Ln 1, Col 2 · 1 selected");

    // Partial recovery: damaged declaration between valid ones.
    await input.fill("def first():Int32=1 /* first */\n\ndef broken():Int32=)\n\ndef second():Int32=2\n");
    await expect(status).toContainText("Partially formatted. Error. Line 3, column 20.");
    await expect(status).toBeVisible();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleErrorMessage(/Partially formatted/);
    await expect(input.locator(".flix-error-character")).toHaveText(")");
    await expect(preview).toContainText("def first(): Int32 = 1 /* first */");
    await expect(preview).toContainText("def broken():Int32=)");
    await expect(preview).toContainText("def second(): Int32 = 2");

    await input.fill("def first():Int32=1 /* first */\n\ndef fixed():Int32=3\n\ndef second():Int32=2\n");
    await expect(preview).toContainText("def fixed(): Int32 = 3");
    await expect(input).not.toHaveAttribute("aria-invalid", "true");
    await expect(status).toBeEmpty();
});

for (const [flixVersion, column, diagnostic] of [
    ["0.79.0", 24, /Unexpected input '_'/],
    ["0.80.0", 23, /Invalid numeric literal/],
]) {
    test(`partial recovery after an invalid numeric literal in Flix ${flixVersion}`, async ({ page }) => {
        await page.goto(siteUrl + "playground/");
        const input = page.getByRole("textbox", { name: "Flix input" });
        const preview = page.getByRole("textbox", { name: "Preview" });
        const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
        await page.getByLabel("Flix version").selectOption(flixVersion);

        await input.fill("def broken(): Int32 = 1_\ndef good():Int32=42\n");
        await expect(status).toContainText(`Partially formatted. Error. Line 1, column ${column}.`);
        await expect(input).toHaveAccessibleErrorMessage(diagnostic);
        await expect(preview).toContainText("def broken(): Int32 = 1_");
        await expect(preview).toContainText("def good(): Int32 = 42");
    });
}

test("partial recovery formats module siblings after a bad delimiter", async ({ page }) => {
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });

    await input.fill("mod Demo {\n    def first():Int32=1\n    def bad():Int32=(]\n    def next():Int32=2\n}\n");
    await expect(status).toContainText("Partially formatted.");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(preview).toContainText("def first(): Int32 = 1");
    await expect(preview).toContainText("def bad():Int32=(]");
    await expect(preview).toContainText("def next(): Int32 = 2");
    await expect(status).not.toContainText("Not formatted.");
});

test("unrecoverable input clears a stale formatted preview", async ({ page }) => {
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });

    await input.fill("def first():Int32=1\ndef second():Int32=2\n");
    await expect(preview).toContainText("def first(): Int32 = 1");
    await expect(preview).toContainText("def second(): Int32 = 2");

    // No recovery: replace a valid program with one unrecoverable declaration.
    await input.fill("def bad():Int32=\n");
    await expect(status).toContainText("Not formatted.");
    await expect(status).not.toContainText("Partially formatted.");
    await expect(status).toBeVisible();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(preview).toContainText("def bad():Int32=");
    await expect(preview).not.toContainText("def first()");
    await expect(preview).not.toContainText("def second()");
});

test("syntax error samples show the source unchanged and mark the input invalid", async ({ page }) => {
    await page.goto(siteUrl + "errors/");
    const kindError = page.locator("#operation-result-kinds [data-embedded-playground]");
    await kindError.scrollIntoViewIfNeeded();
    await expect(kindError.getByRole("textbox", { name: "Preview" })).toContainText("def andResult()");
    await expect(kindError.getByRole("textbox", { name: "Flix input" })).not.toHaveAttribute("aria-invalid", "true");
    const fixtures = page.locator("article.fixture")
        .filter({ has: page.getByText("Expected syntax error", { exact: true }) })
        .locator("[data-embedded-playground]");
    await expect(fixtures).not.toHaveCount(0);
    const count = await fixtures.count();
    for (let i = 0; i < count; i++) {
        const fixture = fixtures.nth(i);
        await fixture.scrollIntoViewIfNeeded();
        const input = fixture.getByRole("textbox", { name: "Flix input" });
        const preview = fixture.getByRole("textbox", { name: "Preview" });
        await expect(input).toBeVisible();
        await expect(input).toHaveAttribute("aria-invalid", "true");
        const { source, previewText } = await fixture.evaluate((root) => {
            const panes = root.querySelectorAll(".cm-content");
            return { source: panes[0]?.textContent ?? "", previewText: panes[1]?.textContent ?? "" };
        });
        expect(previewText).toBe(source);
        await expect(preview).not.toBeEmpty();
        await expect(fixture.getByRole("status", { includeHidden: true })).toContainText("Not formatted.");
    }
});

for (const override of [undefined, "54"]) {
    test(`the embedded editor hands off Unicode source with width ${override ?? "100 by default"}`, async ({ page }) => {
        await page.goto(siteUrl + "comments/#trailing-block-comment");
        const fixture = page.locator("#trailing-block-comment [data-embedded-playground]");
        const width = fixture.getByLabel("Line width");
        await expect(width).toBeVisible();
        await expect(width).toHaveValue("60");
        await expect(fixture.getByRole("checkbox", { name: "Sync scroll" })).toBeChecked();

        const embeddedInput = fixture.getByRole("textbox", { name: "Flix input" });
        await expect(embeddedInput).toHaveCSS("--playground-guide-position", /60ch/);
        const source = 'def smokeText():String="Grüße 🚉"';
        await embeddedInput.fill(source);
        if (override !== undefined) await width.fill(override);
        await fixture.getByRole("link", { name: "Open in Playground" }).click();

        await expect(page).toHaveURL(/\/playground\/\?.*#code=/);
        await expect(page.getByLabel("Example")).toBeEnabled();
        await expect(page.getByLabel("Example")).toHaveValue("");
        await expect(page.getByLabel("Line width")).toHaveValue(override ?? "100");
        const standaloneInput = page.getByRole("textbox", { name: "Flix input" });
        await expect(standaloneInput).toHaveCSS("--playground-guide-position", new RegExp(`${override ?? "100"}ch`));
        await expect(standaloneInput).toHaveText(source);
        await expect(page.getByRole("textbox", { name: "Preview" })).toContainText('def smokeText(): String = "Grüße 🚉"');
    });
}

test("a 0.79-only fixture uses its pin in the 0.79 catalog and the Playground", async ({ page }) => {
    const path = "declarations/function-named-val-flix-0.79.md";
    const source = "def val():Int32=40+3";
    await page.goto(siteUrl + "playground/?fixture=" + path);
    await expect(page.getByLabel("Flix version")).toHaveValue("0.79.0");
    await expect(page.getByRole("textbox", { name: "Preview" })).toContainText("def val(): Int32 = 40 + 2");

    await page.goto(siteUrl + "flix/0.79.0/declarations/#function-named-val-flix-0.79");
    const fixture = page.locator("#function-named-val-flix-0\\.79 [data-embedded-playground]");
    await expect(fixture.getByLabel("Flix version")).toHaveValue("0.79.0");
    await fixture.getByRole("textbox", { name: "Flix input" }).fill(source);
    await expect(fixture.getByRole("textbox", { name: "Preview" })).toContainText("def val(): Int32 = 40 + 3");
    await fixture.getByRole("link", { name: "Open in Playground" }).click();
    await expect(page.getByLabel("Flix version")).toHaveValue("0.79.0");
    await expect(page.getByRole("textbox", { name: "Flix input" })).toHaveText(source);
    await expect(page.getByRole("textbox", { name: "Preview" })).toContainText("def val(): Int32 = 40 + 3");
});

test("the 0.79 catalog omits 0.80-only fixtures and the 0.80 catalog keeps them", async ({ page }) => {
    await page.goto(siteUrl + "flix/0.79.0/declarations/");
    await expect(page.locator("#module-value")).toHaveCount(0);
    const search = page.getByRole("search", { name: "Catalog" });
    const searchInput = search.getByRole("searchbox");
    const moduleValueResult = search.locator('a[href$="/declarations/#module-value"]');
    await searchInput.fill("A module-level value uses declaration wrapping");
    await expect(search.getByRole("status")).toHaveText(/\bresults?\b/i);
    await expect(moduleValueResult).toHaveCount(0);

    await page.goto(siteUrl + "flix/0.80.0/declarations/#module-value");
    const article = page.locator("#module-value");
    await expect(article.locator(".fixture-flix")).toHaveText("Flix ≥0.80.0");
    const fixture = article.locator("[data-embedded-playground]");
    await expect(fixture.getByLabel("Flix version")).toHaveValue("0.80.0");
    await expect(fixture.getByRole("textbox", { name: "Preview" })).toHaveText("val answer: Int32 = 42");
    await searchInput.fill("A module-level value uses declaration wrapping");
    await expect(moduleValueResult).toHaveAttribute("href", basePath + "flix/0.80.0/declarations/#module-value");
});

test("the Playground example menu filters by Flix version ranges", async ({ page }) => {
    await page.goto(siteUrl + "playground/");
    const examples = page.getByLabel("Example");
    const version = page.getByLabel("Flix version");
    await expect(examples).toBeEnabled();
    await expect(version).toHaveValue("0.81.0");

    // From-version only: module-level val is listed under 0.80, hidden under 0.79.
    await expect(examples.locator("option", { hasText: "Module-level value" })).toHaveCount(1);
    await expect(examples.locator("option", { hasText: "Function named val" })).toHaveCount(0);
    await examples.selectOption({ label: "Module-level value" });
    await expect(examples).toHaveValue("declarations/module-value.md");

    await version.selectOption("0.79.0");
    await expect(examples.locator("option", { hasText: "Module-level value" })).toHaveCount(0);
    // Selection clears when the current example is outside the new pin.
    await expect(examples).toHaveValue("");
    // Inclusive from–to: the 0.79-only pin appears under 0.79 and not under 0.80.
    await expect(examples.locator("option", { hasText: "Function named val" })).toHaveCount(1);
    await expect(examples.locator("optgroup[label='Version pins']")).toHaveCount(1);

    await version.selectOption("0.80.0");
    await expect(examples.locator("option", { hasText: "Function named val" })).toHaveCount(0);
    await expect(examples.locator("optgroup[label='Version pins']")).toHaveCount(0);
    await expect(examples.locator("option", { hasText: "Module-level value" })).toHaveCount(1);
});

test("the Syntax errors chapter still loads fixtures", async ({ page }) => {
    await page.goto(siteUrl + "errors/");
    await expect(page.getByRole("heading", { name: "Syntax errors", exact: true })).toBeVisible();
    await expect(page.locator("article.fixture").first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Documentation" })
        .getByRole("link", { name: "Syntax errors" })).toHaveAttribute("aria-current", "page");
});

test("diff, copy, use formatted, invalid width and unrecoverable input stay in sync", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const width = page.getByLabel("Line width");
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    const copy = page.locator(".playground-preview-header").getByRole("button", { name: "Copy", exact: true });
    const useFormatted = page.locator(".playground-input-header").getByRole("button", { name: "Use formatted" });

    await input.fill("def chosen():Int32=42");
    await expect(preview).toHaveText("def chosen(): Int32 = 42");
    await expect(useFormatted).toBeEnabled();
    await copy.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("def chosen(): Int32 = 42\n");
    await page.getByRole("button", { name: "Diff", exact: true }).click();
    const diff = page.getByRole("region", { name: "Formatting differences" });
    await expect(diff.getByText("Removed line 1:", { exact: true })).toHaveCount(1);
    await expect(diff.getByText("Added line 1:", { exact: true })).toHaveCount(1);
    // Diff mode still takes over from the preview snapshot.
    await useFormatted.click();
    await expect(input).toHaveText("def chosen(): Int32 = 42");
    await expect(status).toContainText("Input updated from formatted preview.");
    await expect(useFormatted).toBeDisabled();
    await input.focus();
    await input.press("ControlOrMeta+z");
    await expect(input).toHaveText("def chosen():Int32=42");
    await expect(useFormatted).toBeEnabled();
    await width.fill("0");
    await expect(width).toHaveAttribute("aria-invalid", "true");
    await expect(width).toHaveAccessibleErrorMessage(/whole number/);
    await expect(copy).toBeDisabled();
    await expect(useFormatted).toBeDisabled();
    await expect(diff).toHaveText("No formatted preview is available.");
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await expect(preview).toHaveText("def chosen():Int32=42");
    await width.fill("100");
    await expect(width).not.toHaveAttribute("aria-invalid");
    await expect(preview).toHaveText("def chosen(): Int32 = 42");
    await page.getByRole("button", { name: "Diff", exact: true }).click();
    await input.fill("def");
    await expect(status).toContainText("Not formatted. Line 1, column 4. Unexpected end of input.");
    await expect(diff).toHaveText("No formatted preview is available.");
    await expect(useFormatted).toBeDisabled();
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await expect(preview).toHaveText("def");
    await expect(copy).toBeEnabled();
    await page.locator(".playground-input-header").getByRole("button", { name: "Clear", exact: true }).click();
    await expect(input).toBeEmpty();
    await expect(status).toBeEmpty();
});

for (const failure of ["load", "timeout"]) {
    test(`an embedded baked preview survives an anchor refresh ${failure}`, async ({ page }) => {
        await page.addInitScript((failure) => {
            window.Worker = class extends EventTarget {
                postMessage(request) {
                    if (failure === "load") queueMicrotask(() => {
                        this.dispatchEvent(new MessageEvent("message", { data: { id: request.id, failure } }));
                        if (request.source.includes("/* still first */")) window.anchorRefreshFailed = true;
                    });
                    else if (request.source.includes("/* still first */")) this.hasTarget = true;
                }
                terminate() {
                    if (this.hasTarget) window.anchorRefreshFailed = true;
                }
            };
        }, failure);
        await page.goto(siteUrl + "comments/#trailing-block-comment");
        const fixture = page.locator("#trailing-block-comment [data-embedded-playground]");
        const baked = await fixture.evaluate(el => JSON.parse(el.dataset.initial));
        await expect.poll(() => page.evaluate(() => window.anchorRefreshFailed), { timeout: 12000 }).toBe(true);
        const preview = fixture.getByRole("textbox", { name: "Preview" });
        await expect(preview.locator(".cm-line")).toHaveText(baked.output.split("\n"));
        await expect(fixture.locator(".playground-copy")).toBeEnabled();
        await expect(fixture.locator(".playground-use-formatted")).toBeEnabled();
        await fixture.getByRole("textbox", { name: "Flix input" }).fill("def changed():Int32=2");
        await expect(fixture.locator(".playground-status")).toContainText(
            failure === "timeout" ? "Formatting timed out" : "The formatter could not load", { timeout: 12000 });
        await expect(preview).toHaveText("def changed():Int32=2");
        await expect(fixture.locator(".playground-copy")).toBeDisabled();
        await expect(fixture.locator(".playground-use-formatted")).toBeDisabled();
    });
}

test("a timeout clears the previous preview and diff", async ({ page }) => {
    await page.addInitScript(() => {
        const Native = window.Worker;
        window.dropFormatRequests = false;
        window.Worker = class extends Native {
            postMessage(message) {
                if (!window.dropFormatRequests) super.postMessage(message);
            }
        };
    });
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    const preview = page.getByRole("textbox", { name: "Preview" });
    const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
    await input.fill("def first():Int32=1");
    await expect(preview).toHaveText("def first(): Int32 = 1");
    await page.getByRole("button", { name: "Diff", exact: true }).click();
    const diff = page.getByRole("region", { name: "Formatting differences" });
    await expect(diff).toContainText("def first(): Int32 = 1");
    await page.evaluate(() => { window.dropFormatRequests = true; });
    await input.fill("def second():Int32=2");
    await expect(status).toContainText("Formatting timed out", { timeout: 12000 });
    await expect(diff).toHaveText("No formatted preview is available.");
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await expect(preview).toHaveText("def second():Int32=2");
});

test("a line-width error clears the input diagnostic", async ({ page }) => {
    await page.goto(siteUrl + "playground/");
    const input = page.getByRole("textbox", { name: "Flix input" });
    await input.fill("def");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await page.getByLabel("Line width").fill("0");
    await expect(input).not.toHaveAttribute("aria-invalid");
});

for (const [version, pin, otherVersion, otherPin] of [
    ["0.79.0", "079", "0.80.0", "080"],
    ["0.80.0", "080", "0.79.0", "079"],
    ["0.81.0", "081", "0.80.0", "080"],
]) {
    test("a cold Playground loads only the selected grammar " + version, async ({ page }) => {
        requestedGrammars.clear();
        const source = "def f():Int32=1";
        const hash = new URLSearchParams({ code: Buffer.from(source).toString("base64url"), flixVersion: version });
        await page.goto(siteUrl + "playground/#" + hash);
        const preview = page.getByRole("textbox", { name: "Preview" });
        await expect(preview).toHaveText("def f(): Int32 = 1");
        expect([...requestedGrammars]).toEqual([pin]);

        await page.getByLabel("Flix version").selectOption(otherVersion);
        const otherSource = otherPin === "080" ? "val n:Int32=2" : "def val():Int32=2";
        const expected = otherPin === "080" ? "val n: Int32 = 2" : "def val(): Int32 = 2";
        await page.getByRole("textbox", { name: "Flix input" }).fill(otherSource);
        await expect(preview).toHaveText(expected);
        expect([...requestedGrammars]).toEqual([pin, otherPin]);
    });
}

for (const failure of ["load", "grammar load", "timeout"]) {
    test(`the Playground can retry after a formatter ${failure} failure`, async ({ page }) => {
        const workerAsset = /\/playground-worker\.[a-f0-9]+\.js$/;
        if (failure === "load") unavailableFormatter = /\/format-flix\.[a-f0-9]+\.js$/;
        else if (failure === "grammar load") unavailableFormatter = /\/grammar-081-[A-Z0-9]+\.js$/;
        else await page.route(workerAsset, (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
        const status = page.locator("[data-full-playground]").getByRole("status", { includeHidden: true });
        try {
            await page.goto(siteUrl + "playground/");
            await expect(status).toContainText(failure === "timeout" ? "Formatting timed out" : "The formatter could not load", { timeout: 12000 });
        } finally {
            unavailableFormatter = undefined;
            if (failure === "timeout") await page.unroute(workerAsset);
        }
        await page.getByRole("textbox", { name: "Flix input" }).fill("def retry():Int32=1");
        await expect(page.getByRole("textbox", { name: "Preview" })).toHaveText("def retry(): Int32 = 1");
        await expect(status).toBeEmpty();
    });
}

test("offscreen embedded editors release views and restore draft settings", async ({ page }) => {
    await page.goto(siteUrl + "expressions/");
    const first = page.locator("[data-embedded-playground]").first();
    const last = page.locator("[data-embedded-playground]").last();
    const reveal = (embedded) => embedded.evaluate((node) =>
        node.closest(".fixture").scrollIntoView({ block: "center", behavior: "instant" }));
    const input = first.getByRole("textbox", { name: "Flix input" });
    const width = first.getByLabel("Line width");
    const version = first.getByLabel("Flix version");
    const sync = first.getByRole("checkbox", { name: "Sync scroll" });
    await reveal(first);
    const original = await input.innerText();
    await width.fill("54");
    await version.selectOption("0.79.0");
    await sync.uncheck();
    await input.fill("def retained():Int32=7");
    await expect(first.getByRole("textbox", { name: "Preview" })).toHaveText("def retained(): Int32 = 7");

    await reveal(last);
    await expect(last.getByRole("textbox", { name: "Flix input" })).toBeVisible();
    await expect(input).toBeFocused();
    await last.getByLabel("Line width").focus();
    await expect(first.locator(".cm-editor")).toHaveCount(0);

    for (let round = 0; round < 2; round++) {
        await reveal(first);
        await expect(input).toHaveText("def retained():Int32=7");
        await expect(width).toHaveValue("54");
        await expect(version).toHaveValue("0.79.0");
        await expect(sync).not.toBeChecked();
        await expect(first.getByRole("textbox", { name: "Preview" })).toHaveText("def retained(): Int32 = 7");
        await reveal(last);
        await expect(first.locator(".cm-editor")).toHaveCount(0);
    }

    await reveal(first);
    await first.getByRole("button", { name: "Diff" }).click();
    await expect(first.getByRole("button", { name: "Diff" })).toHaveAttribute("aria-pressed", "true");
    await reveal(last);
    await last.getByLabel("Line width").focus();
    await expect(first.locator(".cm-editor")).toHaveCount(0);
    await reveal(first);
    await expect(first.getByRole("button", { name: "Diff" })).toHaveAttribute("aria-pressed", "true");
    await expect(first.locator("[data-diff]")).toContainText("def retained(): Int32 = 7");
    await input.press("ControlOrMeta+z");
    await expect.poll(() => input.innerText()).toBe(original);
});

test("returning to a copied partial preview restores its diagnostic", async ({ context, page }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(siteUrl + "expressions/");
    const editors = page.locator("[data-embedded-playground]");
    const first = editors.first();
    const last = editors.last();
    const reveal = (embedded) => embedded.evaluate((node) =>
        node.closest(".fixture").scrollIntoView({ block: "center", behavior: "instant" }));
    const input = first.getByRole("textbox", { name: "Flix input" });
    const status = first.locator(".playground-status");

    await reveal(first);
    await input.fill("def first():Int32=1\n\ndef broken():Int32=)\n\ndef second():Int32=2\n");
    await expect(input).toHaveAccessibleErrorMessage(/Partially formatted/);
    await first.getByRole("button", { name: "Copy" }).click();
    await expect(status).toHaveText("Copied to clipboard.");
    await reveal(last);
    const lastWidth = last.getByLabel("Line width");
    await expect(lastWidth).toBeVisible();
    await lastWidth.focus();
    await expect(lastWidth).toBeFocused();
    await expect(first.locator(".cm-editor")).toHaveCount(0);

    await reveal(first);
    await expect(input).toHaveAccessibleErrorMessage(/Partially formatted/);
    await expect(first.getByRole("textbox", { name: "Preview" })).toContainText("def second(): Int32 = 2");
});

test("embedded syntax examples keep separate diagnostics and previews", async ({ page }) => {
    await page.goto(siteUrl + "errors/");
    const editors = page.locator("[data-embedded-playground]");
    const first = editors.first();
    const second = editors.nth(1);
    await first.scrollIntoViewIfNeeded();
    await first.getByRole("textbox", { name: "Flix input" }).fill("def first():Int32=1");
    await second.scrollIntoViewIfNeeded();
    const bad = second.getByRole("textbox", { name: "Flix input" });
    await bad.fill("def");
    await expect(bad).toHaveAccessibleErrorMessage(/^Not formatted\. Line 1, column 4\. Unexpected end of input\./);
    await expect(first.getByRole("textbox", { name: "Preview" })).toHaveText("def first(): Int32 = 1");
    await expect(first.getByRole("textbox", { name: "Flix input" })).not.toHaveAttribute("aria-invalid");
});
