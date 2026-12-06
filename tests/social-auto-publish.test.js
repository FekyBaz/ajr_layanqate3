import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
    pickDailyContentType,
    pickTemplateId,
    selectFairRotationItem,
    selectDailyMartyr,
    buildPostCopy,
    isCairoQuietHour
} from '../scripts/social-auto-publish.mjs';

test('pickDailyContentType routes Monday to memory, Thursday to martyr, and other days to submission', () => {
    assert.equal(pickDailyContentType(new Date('2026-12-07T07:00:00Z')), 'memory'); // Monday
    assert.equal(pickDailyContentType(new Date('2026-12-10T07:00:00Z')), 'martyr'); // Thursday
    assert.equal(pickDailyContentType(new Date('2026-12-08T07:00:00Z')), 'submission'); // Tuesday
    assert.equal(pickDailyContentType(new Date('2026-12-07T07:00:00Z'), 'martyr'), 'martyr');
});

test('selectFairRotationItem picks the first ordered item or null', () => {
    assert.equal(selectFairRotationItem([]), null);
    assert.deepEqual(selectFairRotationItem([{ id: '1' }, { id: '2' }]), { id: '1' });
});

test('selectDailyMartyr picks a valid martyr row deterministically', () => {
    const rows = [
        ['10', 'أحمد محمد'],
        ['11', 'فاطمة علي']
    ];
    const picked = selectDailyMartyr(rows, new Date('2026-12-10T07:00:00Z'));
    assert.ok(picked && typeof picked.name === 'string' && picked.name.length > 0);
});

test('buildPostCopy formats submission, memory, and martyr copy with links', () => {
    const sub = buildPostCopy('submission', { message: 'سبحان الله وبحمده' });
    assert.match(sub.posterText, /سبحان الله وبحمده/);
    assert.equal(sub.link, 'https://ajr-layanqate3.vercel.app/');

    const mem = buildPostCopy('memory', { deceased_name: 'محمد', slug: 'mohamed-1' });
    assert.match(mem.posterText, /محمد/);
    assert.equal(mem.link, 'https://ajr-layanqate3.vercel.app/memory/mohamed-1');

    const martyr = buildPostCopy('martyr', { name: 'خالد' });
    assert.match(martyr.posterText, /خالد/);
    assert.equal(martyr.link, 'https://ajr-layanqate3.vercel.app/martyrs');
});

test('pickTemplateId cycles through the 7 poster templates and supports override', () => {
    const valid = ['mamluk-mishkat', 'emerald-star', 'mihrab-gold', 'parchment-noor', 'midnight-royal', 'olive-classic', 'burgundy-heritage'];
    const id = pickTemplateId(new Date('2026-12-04T07:00:00Z'), { id: 'abc-123', post_count: 2 });
    assert.ok(valid.includes(id));
    assert.equal(pickTemplateId(new Date(), {}, 'mihrab-gold'), 'mihrab-gold');
});

test('social-auto-publish.mjs never sets submission status to Posted', async () => {
    const src = await fs.readFile(path.resolve(process.cwd(), 'scripts/social-auto-publish.mjs'), 'utf8');
    assert.equal(/status\s*:\s*['"]Posted['"]/i.test(src), false);
});

test('isCairoQuietHour blocks 23:00-07:59 Africa/Cairo and allows daytime/evening', () => {
    // 00:30 UTC = 02:30 Cairo (winter UTC+2) -> quiet
    assert.equal(isCairoQuietHour(new Date('2026-12-06T00:30:00Z')), true);
    // 21:30 UTC = 23:30 Cairo (winter UTC+2) -> quiet
    assert.equal(isCairoQuietHour(new Date('2026-12-06T21:30:00Z')), true);
    // 17:23 UTC = 19:23 Cairo (winter UTC+2) -> allowed
    assert.equal(isCairoQuietHour(new Date('2026-12-06T17:23:00Z')), false);
});
