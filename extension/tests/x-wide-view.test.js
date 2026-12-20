const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const extensionRoot = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, "manifest.json"), "utf8"));
const css = fs.readFileSync(path.join(extensionRoot, "x-wide-view.css"), "utf8");
const script = fs.readFileSync(path.join(extensionRoot, "x-wide-view.js"), "utf8");

test("X content script loads the desktop wide-view stylesheet", () => {
    const xScript = manifest.content_scripts.find((entry) => entry.matches.includes("*://*.x.com/*"));
    assert.deepEqual(xScript.css, ["x-wide-view.css"]);
    assert.equal(xScript.js[0], "x-wide-view.js");
});

test("wide view is class-gated and expands only tweet cells", () => {
    assert.match(css, /html\.x2md-wide-view \[data-testid="sidebarColumn"\][\s\S]*display:\s*none\s*!important/);
    assert.match(css, /html\.x2md-wide-view \[data-testid="primaryColumn"\][\s\S]*max-width:\s*min\(900px, calc\(100vw - 420px\)\)\s*!important/);
    assert.match(css, /div:has\(> section\[role="region"\]\)[\s\S]*max-width:\s*none\s*!important/);
    assert.match(css, /cellInnerDiv[^\n]*:has\(article\[data-testid="tweet"\]\)/);
    assert.doesNotMatch(css, /\[data-testid="primaryColumn"\] section/);
    assert.match(css, /article\[data-testid="tweet"\][\s\S]*width:\s*100%\s*!important/);
    assert.match(css, /nav \[role="tablist"\]\[data-testid="ScrollSnap-List"\][\s\S]*display:\s*flex\s*!important/);
});

test("two-to-four image carousels scale into compact complete rows", () => {
    assert.match(css, /ScrollSnap-List[^\n]*:has\(> :nth-child\(2\)\):not\(:has\([^\n]*(?:videoPlayer|videoComponent|video)[^\n]*\)\)/);
    assert.match(css, /grid-template-columns:\s*repeat\(var\(--tweet-media-carousel-columns\), minmax\(0, 1fr\)\)\s*!important/);
    assert.match(css, /overflow:\s*visible\s*!important/);
    assert.match(css, /:nth-child\(2\)[^\n]*[\s\S]*--tweet-media-carousel-columns:\s*2;[\s\S]*--tweet-media-carousel-item-height:\s*420px/);
    assert.match(css, /:nth-child\(3\)[^\n]*[\s\S]*--tweet-media-carousel-columns:\s*3;[\s\S]*--tweet-media-carousel-item-height:\s*340px/);
    assert.match(css, /:nth-child\(4\)[^\n]*[\s\S]*--tweet-media-carousel-columns:\s*4;[\s\S]*--tweet-media-carousel-item-height:\s*275px/);
    assert.match(css, /div:has\(> nav \[data-testid="ScrollSnap-List"\] > :nth-child\(2\)\):not\(:has\([^\n]*(?:videoPlayer|videoComponent|video)[^\n]*\)\)[\s\S]*padding-bottom:\s*420px\s*!important/);
    assert.doesNotMatch(css, /div:has\([^)]*:has\(/);
});

test("two-video carousels replace X's stale aspect-ratio spacer", () => {
    assert.match(css, /div:has\(> nav \[data-testid="ScrollSnap-List"\] > :nth-child\(2\)\)[\s\S]*:has\(> nav \[data-testid="ScrollSnap-List"\] > :nth-child\(1\)[\s\S]*video[\s\S]*:has\(> nav \[data-testid="ScrollSnap-List"\] > :nth-child\(2\)[\s\S]*video[\s\S]*padding-bottom:\s*420px\s*!important/);
});

test("three-item mixed video carousels use one compact row", () => {
    assert.match(css, /ScrollSnap-List"\]:has\(> :nth-child\(3\)\):not\(:has\(> :nth-child\(4\)\)\):has\(video\)/);
    assert.match(css, /--tweet-media-carousel-columns:\s*3;[\s\S]*grid-template-columns:\s*repeat\(var\(--tweet-media-carousel-columns\), minmax\(0, 1fr\)\) !important/);
    assert.match(css, /div:has\(> nav \[data-testid="ScrollSnap-List"\] > :nth-child\(3\)\):not\(:has\(> nav \[data-testid="ScrollSnap-List"\] > :nth-child\(4\)\)\):has\(> nav \[data-testid="ScrollSnap-List"\] video\)[\s\S]*padding-bottom:\s*420px\s*!important/);
});

test("top navigation sizing never targets tweet media tablists", () => {
    assert.match(css, /ScrollSnap-List"\]:not\(article\[data-testid="tweet"\] \*\)/);
});

test("wide view leaves native single-media geometry intact and persists its state", () => {
    assert.doesNotMatch(css, /x2md-single-(?:photo|video)/);
    assert.doesNotMatch(script, /x2md-single-(?:photo|video)/);
    assert.match(script, /x2md_x_wide_view_enabled/);
    assert.match(script, /twitter/);
    assert.match(script, /location\.hostname/);
    assert.match(script, /chrome\.storage\.local\.get\(\{ \[STORAGE_KEY\]: true \}/);
    assert.match(script, /aria-pressed/);
    assert.match(script, /MutationObserver/);
    assert.match(script, /requestAnimationFrame/);
});

test("wide view asks X to remeasure media after each layout mode change", () => {
    for (const layoutSelector of ['[data-testid="primaryColumn"]', '[data-app-frame] main']) {
        const rootClasses = new Set();
        let mountedButton = null;
        let resizeEvents = 0;
        const button = {
            addEventListener(type, listener) {
                if (type === "click") this.click = listener;
            },
            setAttribute() {},
        };
        const document = {
            body: { appendChild(node) { mountedButton = node; } },
            createElement() { return button; },
            documentElement: {
                classList: {
                    contains(name) { return rootClasses.has(name); },
                    toggle(name, enabled) {
                        if (enabled) rootClasses.add(name);
                        else rootClasses.delete(name);
                    },
                },
            },
            getElementById() { return mountedButton; },
            querySelector(selector) {
                return selector.split(", ").includes(layoutSelector) ? {} : null;
            },
        };

        vm.runInNewContext(script, {
            chrome: {
                storage: {
                    local: {
                        get(_defaults, callback) { callback({ x2md_x_wide_view_enabled: true }); },
                        set() {},
                    },
                },
            },
            document,
            Event: class Event { constructor(type) { this.type = type; } },
            location: { hostname: "x.com" },
            MutationObserver: class MutationObserver { observe() {} },
            requestAnimationFrame(callback) { callback(); },
            window: {
                dispatchEvent(event) {
                    if (event.type === "resize") resizeEvents += 1;
                },
            },
        });

        assert.equal(resizeEvents, 1, "enabling wide view must invalidate X's stale media measurements");
        assert.equal(mountedButton, button, `wide-view toggle must mount on ${layoutSelector}`);
        button.click();
        assert.equal(resizeEvents, 2, "returning to narrow view must also remeasure media");
    }
});

test("XDS wide view expands the native main-column variable and removes the sidebar grid track", () => {
    assert.match(css, /--x-timeline-max-width:\s*var\(--x-main-column-width\) !important/);
    assert.match(css, /html\.x2md-wide-view \[data-app-frame\]\s*\{\s*--x-main-column-width:\s*min\(900px, calc\(100vw - 420px\)\) !important/);
    assert.match(css, /html\.x2md-wide-view \[data-app-frame\] div:has\(> main\)\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\) !important/);
    assert.match(css, /html\.x2md-wide-view \[data-app-frame\] main \+ aside\s*\{\s*display:\s*none !important/);
});

test("repost action and count are hidden in XDS and legacy bottom toolbars", () => {
    assert.match(css, /\[data-engagement-action="retweet"\]/);
    assert.match(css, /\[role="group"\] > div:has\(\[data-testid="retweet"\], \[data-testid="unretweet"\]\)\s*\{\s*display: none !important/);
});
