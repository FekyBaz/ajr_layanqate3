import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, ThemeManager } from '../poster/ThemeManager.js';
import { TemplateSystem } from '../poster/TemplateSystem.js';

const EXPECTED_IDS = [
    'mamluk-mishkat',
    'emerald-star',
    'mihrab-gold',
    'burgundy-heritage',
    'midnight-royal',
    'parchment-noor',
    'olive-classic'
];

test('TemplateSystem provides all 7 luxury Islamic editorial templates', () => {
    const templates = TemplateSystem.getTemplates();
    assert.equal(templates.length, 7);
    assert.deepEqual(templates.map((t) => t.id), EXPECTED_IDS);
});

test('parchment-noor uses dark emerald text on light parchment background (never white)', () => {
    const theme = ThemeManager.getTheme('parchment-noor');
    assert.equal(theme.fontColor, '#102A24');
    assert.notEqual(theme.fontColor.toUpperCase(), '#FFFFFF');
});

test('all 6 themes define bgGradient, fontColor, accentColor, and secondaryColor', () => {
    for (const id of EXPECTED_IDS) {
        const theme = THEMES[id];
        assert.ok(theme, `Missing theme ${id}`);
        assert.ok(Array.isArray(theme.bgGradient) && theme.bgGradient.length === 2);
        assert.ok(theme.fontColor);
        assert.ok(theme.accentColor);
        assert.ok(theme.secondaryColor);
    }
});

test('BackgroundSystem & ExportEngine support solid, gradient, frameStyle, lineHeight, and customTextColor', async () => {
    const { BackgroundSystem } = await import('../poster/BackgroundSystem.js');
    const { ExportEngine } = await import('../poster/ExportEngine.js');
    const calls = [];
    const mockCtx = {
        save() {},
        restore() {},
        clearRect() {},
        fillRect(...args) { calls.push(['fillRect', ...args]); },
        beginPath() {},
        arc() {},
        roundRect() {},
        stroke() {},
        fill() {},
        fillText() {},
        measureText: (t) => ({ width: String(t).length * 10 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        font: '',
        textAlign: 'center',
        textBaseline: 'middle',
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0
    };

    const theme = ThemeManager.getTheme('emerald-star');
    BackgroundSystem.drawBackground(mockCtx, theme, 1080, 1080, 0, {
        bgMode: 'solid',
        customBgColor: '#112233',
        frameStyle: 'mihrab',
        patternOpacity: 0.1
    });
    BackgroundSystem.drawBackground(mockCtx, theme, 1080, 1080, 0, {
        bgMode: 'gradient',
        gradColor1: '#07221D',
        gradColor2: '#10382F',
        gradType: 'linear',
        gradAngle: 145,
        frameStyle: 'geometric'
    });
    ExportEngine.renderStaticLayout(mockCtx, theme, 'سبحان الله', 1080, 1080, 38, 0, true, {
        customTextColor: '#FAF6EE',
        lineHeight: 2.0,
        textAlign: 'right',
        textShadow: false
    });
    assert.ok(calls.length >= 2);
});

test('every quick preset in poster.html carries a source reference', async () => {
    const { readFile } = await import('node:fs/promises');
    const html = await readFile(new URL('../poster.html', import.meta.url), 'utf8');
    const chips = html.match(/<button[^>]*data-preset-text="[^"]*"[^>]*>/g) || [];
    assert.equal(chips.length, 7, 'poster.html should ship 7 quick text presets');
    for (const chip of chips) {
        for (const attr of ['data-preset-text', 'data-preset-badge', 'data-preset-source']) {
            const match = chip.match(new RegExp(attr + '="([^"]*)"'));
            assert.ok(match, `missing ${attr} on preset chip: ${chip}`);
            assert.ok(match[1].trim().length > 0, `empty ${attr} on preset chip: ${chip}`);
        }
    }
});
