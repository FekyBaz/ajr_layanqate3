import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { injectHead } from '../api/memory-og/[slug].js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const template = readFileSync(join(repoRoot, 'memory.html'), 'utf8');

const PAGE_URL = 'https://example.test/memory/eman-el-sayed-5bdb8f';
const TITLE = 'إيمان السيد | أجر لا ينقطع';
const DESCRIPTION = 'صدقة جارية على روح إيمان السيد — أجر لا ينقطع';

function metaContent(html, selector) {
    const match = html.match(new RegExp('<meta ' + selector + ' content="([^"]*)"'));
    return match ? match[1] : null;
}

function metaCount(html, selector) {
    return html.split('<meta ' + selector).length - 1;
}

test('injects per-memory Open Graph and Twitter tags into the real memory.html', () => {
    const out = injectHead(template, PAGE_URL, TITLE, DESCRIPTION);

    assert.equal(metaContent(out, 'property="og:title"'), TITLE);
    assert.equal(metaContent(out, 'property="og:description"'), DESCRIPTION);
    assert.equal(metaContent(out, 'property="og:url"'), PAGE_URL);
    assert.equal(metaContent(out, 'name="twitter:title"'), TITLE);
    assert.equal(metaContent(out, 'name="twitter:description"'), DESCRIPTION);

    assert.ok(out.includes('<title>' + TITLE + '</title>'), 'document title should carry the memory name');
    assert.equal(metaContent(out, 'name="description"'), DESCRIPTION);
    assert.ok(out.includes('<link rel="canonical" href="' + PAGE_URL + '">'), 'canonical should point at the memory URL');

    for (const selector of ['property="og:title"', 'property="og:description"', 'property="og:url"',
        'name="twitter:title"', 'name="twitter:description"']) {
        assert.equal(metaCount(out, selector), 1, selector + ' should appear exactly once');
    }

    assert.ok(
        !out.includes('content="صدقة جارية | أجر لا ينقطع"'),
        'the generic fallback title must be replaced, not left in the head',
    );
    assert.ok(
        !out.includes('content="صفحة صدقة جارية على روح متوفى — أجر لا ينقطع"'),
        'the generic fallback description must be replaced',
    );
});

test('injection does not depend on tag order or on tags added between them', () => {
    const head = [
        '<html><head>',
        '<title>generic</title>',
        '<meta property="og:type" content="website">',
        '<meta property="og:image" content="https://example.test/og-image.png">',
        '<meta property="og:image:alt" content="alt">',
        '<meta property="og:title" content="generic">',
        '<meta property="og:description" content="generic">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta property="og:url" content="https://example.test/generic">',
        '<meta name="twitter:title" content="generic">',
        '<meta name="twitter:description" content="generic">',
        '</head></html>',
    ].join('\n');

    const out = injectHead(head, PAGE_URL, TITLE, DESCRIPTION);

    assert.equal(metaContent(out, 'property="og:title"'), TITLE);
    assert.equal(metaContent(out, 'property="og:description"'), DESCRIPTION);
    assert.equal(metaContent(out, 'property="og:url"'), PAGE_URL);
    assert.equal(metaContent(out, 'name="twitter:title"'), TITLE);
    assert.equal(metaContent(out, 'name="twitter:description"'), DESCRIPTION);
    assert.equal(metaContent(out, 'property="og:image"'), 'https://example.test/og-image.png',
        'unrelated tags must be left alone');
});

test('escapes HTML in names and URLs', () => {
    const out = injectHead(template, 'https://example.test/memory/a?b=1&c=2', 'أحمد & سارة "الكبير"', 'وصف & تفاصيل');
    assert.equal(metaContent(out, 'property="og:title"'), 'أحمد &amp; سارة &quot;الكبير&quot;');
    assert.equal(metaContent(out, 'property="og:url"'), 'https://example.test/memory/a?b=1&amp;c=2');
});
