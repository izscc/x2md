const test = require("node:test");
const assert = require("node:assert/strict");

const { capture, normalize } = require("../site-adapters/x-capture.js");

function node({ text = "", attrs = {}, selectors = {}, childNodes = [] } = {}) {
    return {
        nodeType: attrs.nodeType || 1,
        nodeValue: attrs.nodeValue || "",
        innerText: text,
        textContent: text,
        childNodes,
        href: attrs.href || "",
        src: attrs.src || "",
        alt: attrs.alt || "",
        tagName: attrs.tagName || "DIV",
        parentElement: null,
        getAttribute(name) { return attrs[name] || null; },
        querySelector(selector) { return selectors[selector]?.[0] || null; },
        querySelectorAll(selector) { return selectors[selector] || []; },
        closest() { return null; },
    };
}

test("capture returns a CaptureDocumentV1 for a visible tweet", () => {
    delete global.getTwitterArticleCardTranslationTarget;
    const status = node({ attrs: { href: "/alice/status/123", tagName: "A" } });
    const name = node({ selectors: { span: [node({ text: "Alice" }), node({ text: "@alice" })] } });
    const tweetText = node({ text: "hello from the DOM" });
    const time = node({ attrs: { datetime: "2026-07-10T12:00:00.000Z" } });
    const quoteStatus = node({ attrs: { href: "/bob/status/456", tagName: "A" } });
    const quote = node({ selectors: {
        '[data-testid="tweetText"]': [node({ text: "quoted DOM text" })],
        'a[href*="/status/"]': [quoteStatus],
        '[data-testid="tweetPhoto"] img, img': [],
    } });
    const article = node({
        attrs: { tagName: "ARTICLE" },
        selectors: {
            'a[href*="/status/"]': [status],
            '[data-testid="User-Name"]': [name],
            '[data-testid="tweetText"]': [tweetText],
            'div[lang]': [],
            'div[dir="auto"]': [],
            time: [time],
            '[data-testid="tweetPhoto"] img': [],
            '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
            '[data-testid*="card"] img, [data-testid*="Card"] img': [],
            img: [],
            '[data-testid="simpleTweet"]': [quote],
            'a[href*="/article/"]': [],
            a: [],
        },
    });
    status.closest = () => article;
    const threadReply = node({ selectors: {
        '[data-testid="User-Name"]': [node({ selectors: { span: [node({ text: "Alice" }), node({ text: "@alice" })] } })],
        '[data-testid="tweetText"]': [node({ text: "@bob thread continuation" })],
        'div[lang]': [], 'div[dir="auto"]': [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
    } });
    const document = node({
        selectors: {
            "article, [role='article']": [article, threadReply],
            'article, [role="article"]': [article, threadReply],
            '[role="dialog"], [aria-modal="true"], div': [],
        },
    });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/status/123", pathname: "/alice/status/123" },
        trigger: article,
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: { TweetDetail: "operation-id" },
    });

    assert.equal(result.schema_version, 1);
    assert.deepEqual(result.source, {
        platform: "x",
        url: "https://x.com/alice/status/123",
        canonical_url: "https://x.com/alice/status/123",
        source_id: "123",
        captured_at: "2026-07-11T00:00:00.000Z",
    });
    assert.equal(result.content.type, "thread");
    assert.equal(result.content.text, "hello from the DOM");
    assert.deepEqual(result.content.author, { name: "Alice", handle: "@alice" });
    assert.deepEqual(result.media, []);
    assert.deepEqual(result.relations, {
        quote: { text: "quoted DOM text", images: [], image_alt_texts: {}, videos: [], url: "https://x.com/bob/status/456" },
        thread: [{ text: "thread continuation", images: [] }],
    });
    assert.deepEqual(result.diagnostics.graphql_operation_ids, { TweetDetail: "operation-id" });
});

test("capture keeps a visually inline tweet link inline in Markdown", () => {
    delete global.getTwitterArticleCardTranslationTarget;
    const status = node({ attrs: { href: "/alice/status/123", tagName: "A" } });
    const link = node({ text: "agentrouter.org", attrs: { href: "https://agentrouter.org/", tagName: "A" } });
    const tweetText = node({ childNodes: [
        node({ text: "- 基础 URL：", attrs: { nodeType: 3, nodeValue: "- 基础 URL：" } }),
        link,
        node({ text: "（无 /v1）", attrs: { nodeType: 3, nodeValue: "（无 /v1）" } }),
    ] });
    const article = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [status],
        '[data-testid="tweetText"]': [tweetText],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    status.closest = () => article;
    const document = node({ selectors: {
        "article, [role='article']": [article],
        'article, [role="article"]': [article],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/status/123", pathname: "/alice/status/123" },
        trigger: article,
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: {},
    });

    assert.equal(result.content.text, "- 基础 URL：[agentrouter.org](https://agentrouter.org/)（无 /v1）");
});

test("capture escapes tweet link labels and encodes parentheses in targets", () => {
    delete global.getTwitterArticleCardTranslationTarget;
    const status = node({ attrs: { href: "/alice/status/123", tagName: "A" } });
    const link = node({ text: "safe.example](javascript:alert(1))", attrs: { href: "https://safe.example/a(b)", tagName: "A" } });
    const tweetText = node({ childNodes: [link] });
    const article = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [status], '[data-testid="tweetText"]': [tweetText],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [], '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    status.closest = () => article;
    const document = node({ selectors: {
        "article, [role='article']": [article], 'article, [role="article"]': [article],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document, location: { origin: "https://x.com", href: "https://x.com/alice/status/123", pathname: "/alice/status/123" },
        trigger: article, capturedAt: "2026-07-11T00:00:00.000Z", graphqlOperationIds: {},
    });

    assert.equal(result.content.text, "[safe.example\\](javascript:alert(1))](https://safe.example/a%28b%29)");
});

test("capture recovers the current status article after X replaces the clicked bookmark button", () => {
    global.getTwitterArticleCardTranslationTarget = () => null;
    const rootStatus = node({ attrs: { href: "/alice/status/100", tagName: "A" } });
    const currentStatus = node({ attrs: { href: "/alice/status/200", tagName: "A" } });
    const rootArticle = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [rootStatus],
        '[data-testid="tweetText"]': [node({ text: "earlier thread text" })],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    const currentArticle = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [currentStatus],
        '[data-testid="tweetText"]': [node({ text: "the requested status text" })],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    const document = node({ selectors: {
        'article, [role="article"]': [rootArticle, currentArticle],
        "article, [role='article']": [rootArticle, currentArticle],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };
    const replacedButton = node();

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/status/200", pathname: "/alice/status/200" },
        trigger: replacedButton,
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: {},
    });

    assert.equal(result.source.url, "https://x.com/alice/status/200");
    assert.equal(result.content.text, "the requested status text");
});

test("a new X article keeps its own source when it embeds a previously saved quote", () => {
    global.getTwitterArticleCardTranslationTarget = () => null;
    const quotedStatus = node({ attrs: { href: "/alice/status/100", tagName: "A" } });
    quotedStatus.closest = (selector) => selector === '[data-testid="simpleTweet"]' ? {} : null;
    const currentStatus = node({ attrs: { href: "/alice/status/200", tagName: "A" } });
    const article = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [quotedStatus, currentStatus],
        '[data-testid="tweetText"]': [node({ text: "the requested status text" })],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    const document = node({ selectors: {
        'article, [role="article"]': [article],
        "article, [role='article']": [article],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/status/200", pathname: "/alice/status/200" },
        trigger: article,
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: {},
    });

    assert.equal(result.source.url, "https://x.com/alice/status/200");
    assert.equal(result.content.text, "the requested status text");
});

test("an X article read view nested inside the current status keeps the outer status source", () => {
    global.getTwitterArticleCardTranslationTarget = () => null;
    const currentStatus = node({ attrs: { href: "/alice/status/200", tagName: "A" } });
    const quotedStatus = node({ attrs: { href: "/alice/status/100", tagName: "A" } });
    const readView = node({ attrs: { tagName: "ARTICLE", role: "article" }, selectors: {
        'a[href*="/status/"]': [quotedStatus],
        '[data-testid="tweetText"]': [node({ text: "quoted article text" })],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    const statusArticle = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [currentStatus, quotedStatus],
    } });
    statusArticle.contains = (element) => element === readView;
    readView.parentElement = statusArticle;
    const document = node({ selectors: {
        'article, [role="article"]': [statusArticle, readView],
        "article, [role='article']": [statusArticle, readView],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/status/200", pathname: "/alice/status/200" },
        trigger: readView,
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: {},
    });

    assert.equal(result.source.url, "https://x.com/alice/status/200");
});

test("capture keeps a clicked reply article on a status detail page", () => {
    global.getTwitterArticleCardTranslationTarget = () => null;
    const currentStatus = node({ attrs: { href: "/alice/status/200", tagName: "A" } });
    const nestedCurrentStatus = node({ attrs: { href: "/alice/status/200", tagName: "A" } });
    const replyStatus = node({ attrs: { href: "/bob/status/300", tagName: "A" } });
    const currentArticle = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [currentStatus],
    } });
    const replyArticle = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        'a[href*="/status/"]': [nestedCurrentStatus, replyStatus],
        '[data-testid="tweetText"]': [node({ text: "clicked reply" })],
        '[data-testid="User-Name"]': [], 'div[lang]': [], 'div[dir="auto"]': [], time: [],
        '[data-testid="tweetPhoto"] img': [],
        '[data-testid="videoComponent"] video, [data-testid="videoPlayer"] video': [],
        '[data-testid*="card"] img, [data-testid*="Card"] img': [], img: [],
        '[data-testid="simpleTweet"]': [], 'a[href*="/article/"]': [], a: [],
    } });
    const document = node({ selectors: {
        'article, [role="article"]': [currentArticle, replyArticle],
        "article, [role='article']": [currentArticle, replyArticle],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/status/200", pathname: "/alice/status/200" },
        trigger: replyArticle,
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: {},
    });

    assert.equal(result.source.url, "https://x.com/bob/status/300");
    assert.equal(result.content.text, "clicked reply");
});

test("article capture does not depend on private translation UI helpers", () => {
    delete global.getTwitterArticleBodyContainer;
    global.extractArticleMarkdown = () => "article body";
    global.extractGraphQLOperationIdsFromUrls = () => ({});
    const body = node({ selectors: { img: [] } });
    const document = node({ selectors: {
        '[data-testid="twitterArticleReadView"]': [body],
        '[data-testid="twitterArticleRichTextView"]': [body],
        '[data-testid="twitter-article-title"]': [node({ text: "Article title" })],
        '[data-testid="User-Name"]': [], time: [], img: [],
        'article, [role="article"]': [],
        '[role="dialog"], [aria-modal="true"], div': [],
    } });
    document.documentElement = { innerHTML: "" };

    const result = capture({
        document,
        location: { origin: "https://x.com", href: "https://x.com/alice/article/123", pathname: "/alice/article/123" },
        capturedAt: "2026-07-11T00:00:00.000Z",
        graphqlOperationIds: {},
    });

    assert.equal(result.content.type, "article");
    assert.equal(result.content.title, "Article title");
});

test("normalize keeps the background legacy payload golden shape", () => {
    const legacy = normalize({
        schema_version: 1,
        source: {
            platform: "x", url: "https://x.com/alice/status/123",
            canonical_url: "https://x.com/alice/status/123", source_id: "123",
            captured_at: "2026-07-11T00:00:00.000Z",
        },
        content: {
            type: "thread", text: "main", published_at: "2026-07-10T12:00:00.000Z",
            author: { name: "Alice", handle: "@alice" },
        },
        media: [{ kind: "image", url: "https://pbs.twimg.com/media/a.jpg?name=orig", alt: "diagram" }],
        relations: { quote: { text: "quote" }, thread: [{ text: "next", images: [] }] },
        preferences: { custom_save_path_name: "Inbox" },
        diagnostics: { graphql_operation_ids: { TweetDetail: "operation-id" } },
    });

    assert.deepEqual(legacy, {
        type: "tweet",
        url: "https://x.com/alice/status/123",
        author: "Alice",
        handle: "@alice",
        text: "main",
        published: "2026-07-10T12:00:00.000Z",
        images: ["https://pbs.twimg.com/media/a.jpg?name=orig"],
        image_alt_texts: { "https://pbs.twimg.com/media/a.jpg?name=orig": "diagram" },
        videos: [],
        quote_tweet: { text: "quote" },
        thread_tweets: [{ text: "next", images: [] }],
        graphql_operation_ids: { TweetDetail: "operation-id" },
        x2md_custom_save_path: { name: "Inbox" },
    });
});

test("adapter exposes only capture and normalize", () => {
    assert.deepEqual(Object.keys(require("../site-adapters/x-capture.js")).sort(), ["capture", "normalize"]);
});

test("XDS article body saves complete Markdown on status and focus routes without using cited sources", () => {
    delete global.getTwitterArticleCardTranslationTarget;
    const markdown = "## A full article\n\n" + "Complete body with [reference](https://example.com/).\n\n".repeat(120);
    const body = node({ text: markdown });
    const title = node({ text: "XDS article title" });
    const name = node({ text: "Alice" });
    const quote = node({ attrs: { href: "/bob/status/999", tagName: "A" } });
    const status = node({ attrs: { href: "/alice/status/123", tagName: "A" } });
    const main = node({ attrs: { tagName: "ARTICLE" }, selectors: {
        '[data-article-part="body"]': [body],
        'a[href*="/status/"]': [quote, status],
        'a[href="/alice"]': [name],
    } });
    body.closest = () => main;
    main.contains = (element) => element === body;
    const reply = node({ selectors: { 'a[href*="/status/"]': [quote] } });
    const document = node({ selectors: {
        '[data-article-part="body"]': [body],
        '[data-article-part="title"]': [title],
        h1: [node({ text: "X" })],
        "article, [role='article']": [main],
        'article, [role="article"]': [main, reply],
        'a[href*="/status/"]': [quote, status],
    } });
    document.documentElement = { innerHTML: "" };
    const originalExtractor = global.extractArticleMarkdown;
    global.extractArticleMarkdown = (element) => {
        assert.equal(element, body, "exclude intro, author bio, action counts and comments");
        return markdown;
    };
    try {
        for (const pathname of ["/alice/status/123", "/alice/article/123"]) {
            const result = capture({ document, location: { origin: "https://x.com", href: `https://x.com${pathname}`, pathname }, trigger: main, graphqlOperationIds: {} });
            assert.equal(result.content.type, "article");
            assert.equal(result.source.url, "https://x.com/alice/status/123");
            assert.equal(result.content.title, "XDS article title");
            assert.equal(result.content.markdown, markdown);
            assert.equal(result.relations?.quote, undefined, "do not append comments as article quotations");
            assert.deepEqual(result.content.author, { name: "Alice", handle: "@alice" });
        }
    } finally {
        global.extractArticleMarkdown = originalExtractor;
    }
});
