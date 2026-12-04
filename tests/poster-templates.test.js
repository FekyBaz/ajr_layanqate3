import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, ThemeManager } from '../poster/ThemeManager.js';
import { TemplateSystem } from '../poster/TemplateSystem.js';

const EXPECTED_IDS = [
    'emerald-star',
    'mihrab-gold',
    'burgundy-heritage',
    'midnight-royal',
    'parchment-noor',
    'olive-classic'
];

test('TemplateSystem provides all 6 luxury Islamic editorial templates', () => {
    const templates = TemplateSystem.getTemplates();
    assert.equal(templates.length, 6);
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
