const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const translationUi = require("../x-translation-ui.js");

test("exports a narrow mount, schedule, and capture-override interface", () => {
    assert.equal(typeof translationUi.mount, "function");
    assert.equal(typeof translationUi.schedule, "function");
    assert.equal(typeof translationUi.applyVisibleTranslationOverride, "function");
    assert.equal(typeof translationUi.prepareCapture, "function");
});

test("prepares feed capture by expanding truncated tweet text", async () => {
    let expanded = false;
    const tweetText = {};
    const control = {
        innerText: "显示更多",
        textContent: "显示更多",
        isConnected: true,
        getAttribute(name) { return name === "data-testid" ? "tweet-text-show-more-link" : ""; },
        closest() { return null; },
        parentElement: {
            querySelector(selector) {
                return selector === ':scope > [data-testid="tweetText"]' ? tweetText : null;
            },
        },
        click() { expanded = true; },
    };
    const scope = {
        get innerText() { return expanded ? "完整推文正文" : "截断正文"; },
        querySelector(selector) { return selector === '[data-testid="tweetText"]' ? tweetText : null; },
        querySelectorAll(selector) {
            return selector === '[data-testid="tweet-text-show-more-link"]' && !expanded ? [control] : [];
        },
    };

    assert.equal(await translationUi.prepareCapture(scope), 1);
    assert.equal(expanded, true);
});

test("does not click unrelated controls that only share the show-more label", async () => {
    let clicks = 0;
    const tweetText = {};
    const scope = {
        innerText: "截断正文",
        querySelector(selector) { return selector === '[data-testid="tweetText"]' ? tweetText : null; },
        querySelectorAll(selector) {
            return selector === '[data-testid="tweet-text-show-more-link"]' ? [unrelated] : [];
        },
    };
    const unrelated = {
        innerText: "显示更多",
        textContent: "显示更多",
        closest() { return null; },
        parentElement: {
            querySelector() { return {}; },
        },
        click() { clicks++; },
    };

    assert.equal(await translationUi.prepareCapture(scope), 0);
    assert.equal(clicks, 0);
    assert.equal(unrelated.innerText, "显示更多");
});

test("applies an in-memory translation override without persistence", () => {
    const translated = { type: "tweet", text: "译文" };
    const scope = {
        __x2md_translation_override: translated,
        querySelector() { return null; },
    };
    const original = { type: "tweet", text: "original", images: ["a.jpg"] };

    assert.deepEqual(translationUi.applyVisibleTranslationOverride(original, scope), {
        ...original,
        original_text: "original",
        text: "译文",
        translation_override_applied: true,
        prefer_translated_content: true,
        translation_override: translated,
    });
    assert.equal(Object.prototype.hasOwnProperty.call(scope, "storage"), false);
});

test("automatic article title translation does not replace saved article content", () => {
    const automaticTitle = {
        type: "article",
        article_title: "中文标题",
        article_content: "",
        text: "中文标题",
        source: "article_title_auto",
    };
    const scope = {
        __x2md_translation_override: automaticTitle,
        querySelector() { return null; },
    };
    const original = {
        type: "article",
        article_title: "Original title",
        article_content: "Original paragraph one.\n\nOriginal paragraph two.",
    };

    assert.deepEqual(translationUi.applyVisibleTranslationOverride(original, scope), original);
});

test("normalizes translated copy content as HTML and plain text", () => {
    assert.deepEqual(translationUi.normalizeRemoteCopyContent({
        markdown: "**Bold** [link](https://example.com)",
        source: "graphql",
    }), {
        text: "**Bold** link",
        html: "<p><strong>Bold</strong> <a href=\"https://example.com\">link</a></p>",
        source: "graphql",
    });
});

test("content entry delegates X translation UI and contains no DOM translation algorithms", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");
    const runtime = fs.readFileSync(path.join(__dirname, "..", "content_runtime.js"), "utf8");
    assert.match(source, /X2MDContentRuntime\.start\(\)/);
    assert.match(runtime, /X2MDXTranslationUI\.mount\(\)/);
    assert.match(runtime, /X2MDXTranslationUI\.schedule\(\)/);
    assert.match(runtime, /X2MDXTranslationUI\.applyVisibleTranslationOverride/);
    assert.match(runtime, /await X2MDXTranslationUI\.prepareCapture\(scope\);[\s\S]{0,300}xCaptureAdapter\.capture/);
    for (const implementation of [
        "translateArticleInPlace",
        "replaceElementTextWithTranslation",
        "copyContentToClipboard",
        "requestBackgroundTextTranslation",
        "xAutoTranslateQueue",
    ]) {
        assert.doesNotMatch(source, new RegExp(`function\\s+${implementation}|(?:const|let)\\s+${implementation}`));
    }
    assert.doesNotMatch(source, /action:\s*["']translate_(?:tweet|text)["']/);
    assert.doesNotMatch(source, /navigator\.clipboard|execCommand\(["']copy["']\)/);
});

test("translation UI uses extension messages rather than direct fetch or storage", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.doesNotMatch(source, /\bfetch\s*\(/);
    assert.doesNotMatch(source, /chrome\.storage|localStorage|sessionStorage/);
    assert.match(source, /chrome\.runtime\.sendMessage/);
});

test("article-card save owns its status URL lookup instead of relying on capture globals", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.match(source, /function findFirstStatusUrl\s*\(/);
});

test("article translation scopes its title, uses Draft blocks, and bypasses native tweet translation", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.match(source, /twitterArticleReadView[^\n]+article\[data-testid=\"tweet\"\]/);
    assert.match(source, /querySelectorAll\?\.\('\[data-block=\"true\"\]'\)/);
    assert.match(source, /translateArticleTextSegments[\s\S]+bodyBlocks\.forEach/);
    assert.match(source, /requestBackgroundTextTranslation[\s\S]{0,1800}replaceElementTextWithTranslation\(bodyBlocks\[paragraphIndex\], translatedText/);
    assert.doesNotMatch(source, /replaceElementTextWithTranslation\(block, translated\.translatedParagraphs\[index\]/);
    assert.match(source, /querySelectorAll\('article\[data-testid=\"tweet\"\], \[role=\"article\"\]'\)/);
    assert.doesNotMatch(source, /isTwitterArticleTranslationScope\(document\)[\s\S]{0,250}document\.querySelector\(X_GROK_BUTTON_SELECTORS\)/);
    assert.match(source, /excludedAncestor && bodyEl\.contains\(excludedAncestor\)/);
    assert.match(source, /if \(target\.kind === "article"\) \{\s*const mainRendered = await translateArticleInPlace\(target\);\s*return mainRendered \? "translated" : "missing";/);
});

test("tweet translation reconstructs links instead of delegating rendering to X", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.doesNotMatch(source, /const nativeState = await toggleNativeTwitterTranslation\(article\)/);
    assert.doesNotMatch(source, /const nativeState = await showNativeTwitterTranslation\(targetScope\)/);
    assert.doesNotMatch(source, /markNativeTwitterTranslation\(targetScope\)/);
    assert.match(source, /await restoreNativeTwitterOriginalForTranslation\(targetScope\);/);
    assert.match(source, /buildNativeLikeTweetTranslationHtml\(translatedText, target\.textEl\)/);
    assert.match(source, /displayText:\s*isUrlLike \? compactVisibleText : visibleText/);
});

test("article toolbar buttons mount beside native controls without a floating fallback", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.match(source, /function findTwitterArticleToolbarReference\s*\(/);
    assert.match(source, /querySelector\?\.\('\[data-testid="caret"\]'\)/);
    assert.match(source, /if \(caretIndex > 0\) return buttons\[caretIndex - 1\]/);
    assert.match(source, /copyButton\.nextElementSibling !== translateButton \|\| translateButton\.nextElementSibling !== anchor/);
    assert.match(source, /parent\.insertBefore\(copyButton, anchor\)/);
    assert.match(source, /parent\.insertBefore\(translateButton, anchor\)/);
    assert.match(source, /isTwitterArticleTranslationScope\(article\)[\s\S]{0,180}findTwitterArticleToolbarReference\(article\)/);
    assert.doesNotMatch(source, /position:\s*"fixed"[\s\S]{0,500}X_INLINE_ACTIONS_CONTAINER_CLASS/);
});

test("non-simplified X article titles auto translate through the shared config", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    const runtime = fs.readFileSync(path.join(__dirname, "..", "content_runtime.js"), "utf8");
    assert.match(source, /auto_translate_x_article_title === false/);
    assert.match(source, /isProbablySimplifiedChinese\(titleText\)/);
    assert.match(source, /source:\s*"article_title_auto"/);
    assert.match(source, /xArticleTitleAutoTranslateKeys\.delete\(key\)/);
    assert.match(source, /elementOverride\.source === "article_title_auto" \? null : elementOverride/);
    assert.match(source, /scheduleArticleTitleAutoTranslation\(\)/);
    assert.match(runtime, /X2MDXTranslationUI\?\.schedule\?\.\(\)/);
    assert.match(runtime, /runtimeConfig = resp\?\.success \? \(resp\.config \|\| \{\}\) : null/);
});

test("long-press auto translation owns its detail-page guard and pointer lifecycle", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.match(source, /function isTwitterDetailOrArticlePage\s*\(/);
    assert.match(source, /setPointerCapture/);
    assert.match(source, /pointerdown[\s\S]{0,120}event\.isTrusted\s*===\s*false/);
    assert.match(source, /pointerleave/);
    assert.match(source, /已开启自动翻译：正在处理正文和已加载评论/);
    assert.match(source, /X_AUTO_TRANSLATE_MAX_CONCURRENCY\s*=\s*1/);
    assert.match(source, /X_AUTO_TRANSLATE_MIN_INTERVAL_MS\s*=\s*\d+/);
    assert.match(source, /xAutoTranslateDrainTimer/);
    assert.match(source, /scheduleAutoTranslateLoadedContent[\s\S]{0,500}isTwitterDetailOrArticlePage\(\)/);
    assert.doesNotMatch(source, /function enableAutoTranslateMode[\s\S]{0,400}isTwitterDetailOrArticlePage\(\)[\s\S]{0,400}findTwitterDetailOrArticlePage/);
});

test("XDS posts mount one copy/translate pair in the bottom action group", () => {
    const children = [];
    function button() {
        return {
            style: {},
            className: "",
            setAttribute() {},
            addEventListener() {},
            get nextElementSibling() { return children[children.indexOf(this) + 1] || null; },
        };
    }
    const group = {
        insertBefore(node, anchor) {
            const index = children.indexOf(node);
            if (index >= 0) children.splice(index, 1);
            children.splice(children.indexOf(anchor), 0, node);
            node.parentElement = group;
        },
    };
    const cluster = { parentElement: group };
    children.push(cluster);
    const share = { className: "x-engagement-button", parentElement: cluster, closest: () => group };
    const article = {
        querySelector(selector) {
            if (selector.startsWith(".")) return children.find(node => node.className?.includes(selector.slice(1))) || null;
            return share;
        },
    };
    const document = {
        createElement: button,
        querySelectorAll(selector) { return selector.includes('[role="article"]') ? [article] : []; },
    };
    const context = {
        module: { exports: {} },
        require: require("node:module").createRequire(path.join(__dirname, "..", "x-translation-ui.js")),
        document,
        isTwitterLikePage: () => true,
    };
    require("node:vm").runInNewContext(fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8"), context);
    context.module.exports.mount();
    context.module.exports.mount();
    assert.equal(children.length, 3);
    assert.match(children[0].className, /__x2md_x_inline_copy_button/);
    assert.match(children[1].className, /__x2md_x_inline_translate_button/);
    assert.equal(children[2], cluster);
    const source = fs.readFileSync(path.join(__dirname, "..", "x-translation-ui.js"), "utf8");
    assert.match(source, /\[data-testid="tweetText"\], \[id\$="-text"\]/);
});
