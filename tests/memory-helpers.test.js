import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

async function loadMemoryHelpers() {
    const code = await fs.readFile(path.resolve(process.cwd(), 'memory.js'), 'utf8');
    const windowObj = {
        AppConfig: { API_BASE: '' },
        location: { pathname: '/memory/test-slug', search: '' },
        addEventListener: () => {}
    };
    const sandbox = {
        window: windowObj,
        APP_CONFIG: { API_BASE: '' },
        document: {
            getElementById: () => ({ textContent: '', addEventListener: () => {}, classList: { add: () => {}, remove: () => {} } }),
            querySelectorAll: () => [],
            addEventListener: () => {}
        },
        console,
        URLSearchParams,
        encodeURIComponent
    };
    vm.runInNewContext(code, sandbox);
    return windowObj.MemoryHelpers;
}

test('detectMemoryGender detects female from relation or name and defaults to male', async () => {
    const { detectMemoryGender } = await loadMemoryHelpers();
    assert.equal(detectMemoryGender({ deceased_name: 'فاطمة أحمد', relation: 'والدتي' }), 'female');
    assert.equal(detectMemoryGender({ deceased_name: 'المرحومة سارة', relation: '' }), 'female');
    assert.equal(detectMemoryGender({ deceased_name: 'محمد علي', relation: 'أخي' }), 'male');
    assert.equal(detectMemoryGender({ deceased_name: 'خالد', relation: '' }), 'male');
});

test('formatPersonalizedDuas includes deceased name and correct gender pronouns', async () => {
    const { formatPersonalizedDuas } = await loadMemoryHelpers();
    const maleDuas = formatPersonalizedDuas('محمد', 'male');
    assert.equal(maleDuas.length, 6);
    assert.match(maleDuas[0], /لـ محمد وارحمه/);
    assert.match(maleDuas[3], /قبره/);

    const femaleDuas = formatPersonalizedDuas('فاطمة', 'female');
    assert.equal(femaleDuas.length, 6);
    assert.match(femaleDuas[0], /لـ فاطمة وارحمها/);
    assert.match(femaleDuas[3], /قبرها/);
});

test('buildPrayerPosterUrl builds /poster.html?text= URL with personalized prayer', async () => {
    const { buildPrayerPosterUrl } = await loadMemoryHelpers();
    const url = buildPrayerPosterUrl('سارة', 'female');
    assert.ok(url.startsWith('/poster.html?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.match(decoded, /سارة/);
    assert.match(decoded, /وارحمها واجعل قبرها/);
});
