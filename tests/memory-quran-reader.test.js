import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(repoRoot, 'memory.html'), 'utf8');
const css = readFileSync(join(repoRoot, 'memory.css'), 'utf8');
const js = readFileSync(join(repoRoot, 'memory.js'), 'utf8');

function verseMarkers(text) {
    return [...text.matchAll(/\((\d+)\)/g)].map((match) => Number(match[1]));
}

test('Yaseen source keeps all 83 verses in order', () => {
    const yaseen = html.match(/<div class="yaseen-text">([\s\S]*?)<\/div>/)[1];
    assert.deepEqual(
        verseMarkers(yaseen),
        Array.from({ length: 83 }, (_, index) => index + 1),
    );
});

test('Al-Mulk source keeps all 30 verses in order', () => {
    const mulk = js.match(/mulk:\s*\{\s*title: 'سورة الملك',\s*text: '([\s\S]*?)'\s*\}/)[1];
    assert.deepEqual(
        verseMarkers(mulk),
        Array.from({ length: 30 }, (_, index) => index + 1),
    );
});

test('Quran reader flows like Al-Mulk instead of preserving Yaseen hard line breaks', () => {
    const readerRule = css.match(/\.yaseen-text \{([^}]*)\}/)[1];
    assert.match(readerRule, /font-family: 'Amiri Quran'/);
    assert.match(readerRule, /white-space: normal/);
    assert.doesNotMatch(readerRule, /white-space: pre-wrap/);

    // The renderer collapses the source line breaks and presents verse
    // numbers as styled, non-orphaning markers for every selection.
    assert.match(js, /function renderQuranText\(rawText, includeBismillah\)/);
    assert.match(js, /replace\(\/\\s\+\/g, ' '\)/);
    assert.match(js, /className = 'quran-verse-number'/);
    assert.match(js, /renderQuranText\(originalYaseenText, true\)/);
    assert.match(css, /\.yaseen-text \.quran-verse-number \{[^}]*white-space: nowrap/);
});
