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
    isCairoQuietHour,
    publishedRecently,
    PUBLISH_LOOKBACK_HOURS,
    buildChromeLaunchArgs,
    formatChromeLaunchError,
    detectMemoryGender,
    pickQuranRecitation,
    getMediaMode,
    buildFfmpegReelArgs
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
    assert.equal(mem.personName, 'محمد');
    assert.match(mem.caption, /محمد/);
    assert.equal(mem.link, 'https://ajr-layanqate3.vercel.app/memory/mohamed-1');

    const martyr = buildPostCopy('martyr', { name: 'خالد' });
    assert.equal(martyr.personName, 'خالد');
    assert.match(martyr.caption, /خالد/);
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
    assert.equal(isCairoQuietHour(new Date('2026-12-06T00:30:00Z')), true);
    assert.equal(isCairoQuietHour(new Date('2026-12-06T21:30:00Z')), true);
    assert.equal(isCairoQuietHour(new Date('2026-12-06T17:23:00Z')), false);
});

test('publishedRecently treats a post inside the lookback window as already done', () => {
    const now = new Date('2026-12-12T07:54:00Z');
    assert.equal(PUBLISH_LOOKBACK_HOURS, 20);
    assert.equal(publishedRecently(null, now), false);
    assert.equal(publishedRecently('not-a-date', now), false);
    assert.equal(publishedRecently('2026-12-11T18:23:00Z', now), true);   // ~13.5h ago
    assert.equal(publishedRecently('2026-12-12T03:00:00Z', now), true);   // 4.9h ago
    assert.equal(publishedRecently('2026-12-11T09:00:00Z', now), false);  // 22.9h ago
});

test('a scheduled run that lands inside quiet hours no longer returns before publishing', async () => {
    const src = await fs.readFile(path.resolve(process.cwd(), 'scripts/social-auto-publish.mjs'), 'utf8');
    assert.equal(/Skipping scheduled publish/.test(src), false, 'quiet hours must not silently drop the run');
    assert.match(src, /publishing anyway/, 'a late run inside quiet hours should log that it publishes anyway');
    assert.match(src, /publishedRecently\(lastPublishedAt\)/, 'the run should decide on the last post, not on the clock');
});

test('every successful publish is recorded in social_publish_log', async () => {
    const src = await fs.readFile(path.resolve(process.cwd(), 'scripts/social-auto-publish.mjs'), 'utf8');
    assert.match(src, /from\('social_publish_log'\)/, 'the gate must read the publish log');
    assert.match(src, /recordPublish\(supabase/, 'a successful publish must be logged');
});

test('a run where no platform succeeded fails instead of reporting green', async () => {
    const src = await fs.readFile(path.resolve(process.cwd(), 'scripts/social-auto-publish.mjs'), 'utf8');
    const branch = src.slice(src.indexOf('if (publishedTo.length === 0)'));
    assert.match(branch.slice(0, 600), /throw new Error/, 'no-platform-succeeded must fail the run');
    assert.match(branch.slice(0, 600), /sendFailureAlert/, 'and should try to alert on Telegram');
});

test('every day has more than one scheduled fire, and all starts are outside Cairo quiet hours in winter and summer', async () => {
    const workflow = await fs.readFile(path.resolve(process.cwd(), '.github/workflows/social-auto-publish.yml'), 'utf8');
    const cronLines = workflow.split(/\r?\n/).filter((line) => /^\s*- cron:/.test(line));
    assert.equal(cronLines.length, 6, 'expected six schedule entries');

    const daysCovered = new Set();

    for (const line of cronLines) {
        const match = line.match(/cron:\s*['"]?(\d+)\s+(\d+)\s+\*\s+\*\s+([0-6,*]+)['"]?/);
        assert.ok(match, `could not parse schedule: ${line}`);
        const utcMinute = Number(match[1]);
        const utcHour = Number(match[2]);
        const utcDays = match[3] === '*' ? [0, 1, 2, 3, 4, 5, 6] : match[3].split(',').map(Number);
        utcDays.forEach((day) => daysCovered.add(day));

        for (const day of utcDays) {
            for (const offsetHours of [2, 3]) {
                const cairoHour = (utcHour + offsetHours) % 24;
                assert.ok(
                    cairoHour >= 8 && cairoHour < 23,
                    `cron ${line.trim()} starts at quiet hour ${String(cairoHour).padStart(2, '0')}:${String(utcMinute).padStart(2, '0')} Cairo (UTC+${offsetHours}) on UTC day ${day}`
                );
            }
        }
    }

    assert.equal(daysCovered.size, 7, 'every weekday needs at least one fire');
});

test('buildChromeLaunchArgs includes container stability flags, 127.0.0.1 binding, and isolated user-data-dir', () => {
    const args = buildChromeLaunchArgs(9333, '/tmp/ajr-chrome-xyz', 'http://127.0.0.1:4000/scripts/poster-render.html');
    assert.ok(args.includes('--headless=new'));
    assert.ok(args.includes('--no-sandbox'));
    assert.ok(args.includes('--disable-setuid-sandbox'));
    assert.ok(args.includes('--disable-dev-shm-usage'));
    assert.ok(args.includes('--disable-gpu'));
    assert.ok(args.includes('--no-first-run'));
    assert.ok(args.includes('--no-default-browser-check'));
    assert.ok(args.includes('--remote-debugging-address=127.0.0.1'));
    assert.ok(args.includes('--remote-debugging-port=9333'));
    assert.ok(args.includes('--user-data-dir=/tmp/ajr-chrome-xyz'));
    assert.equal(args[args.length - 1], 'http://127.0.0.1:4000/scripts/poster-render.html');
});

test('formatChromeLaunchError includes exit code, signal, and stderr summary when available', () => {
    assert.equal(
        formatChromeLaunchError(null, null, ''),
        'Could not connect to Headless Chrome DevTools'
    );
    const msg = formatChromeLaunchError(1, 'SIGTERM', 'ERROR:zygote_host_impl_linux.cc(100) No usable sandbox');
    assert.match(msg, /Could not connect to Headless Chrome DevTools/);
    assert.match(msg, /exitCode=1/);
    assert.match(msg, /signal=SIGTERM/);
    assert.match(msg, /No usable sandbox/);
});

test('selectDailyMartyr prefers ar_name (row[2]), extracts age and sex, and falls back to en_name', () => {
    const arRows = [
        ['10', 'Ahmad Ali', 'أحمد علي', 24, '2000-01-01', 'm', 1],
        ['11', 'Sara Hassan', 'سارة حسن', 10, '2014-01-01', 'f', 1]
    ];
    const picked = selectDailyMartyr(arRows, new Date('2026-12-10T07:00:00Z'));
    assert.ok(picked);
    assert.match(picked.name, /^(أحمد علي|سارة حسن)$/);
    assert.ok(picked.sex === 'm' || picked.sex === 'f');
    assert.equal(typeof picked.age, 'number');

    const fallbackRows = [['12', 'Omar Zaid', '', null, '', '', 1]];
    const fallback = selectDailyMartyr(fallbackRows, new Date('2026-12-10T07:00:00Z'));
    assert.deepEqual(fallback, { id: '12', name: 'Omar Zaid', age: null, sex: null });
});

test('buildPostCopy formats martyr copy with gender, child honorific (< 15), and age', () => {
    const adultFemale = buildPostCopy('martyr', { name: 'مريم خالد', age: 28, sex: 'f' });
    assert.equal(adultFemale.kind, 'martyr');
    assert.equal(adultFemale.honorific, 'الشهيدة');
    assert.equal(adultFemale.personName, 'مريم خالد');
    assert.equal(adultFemale.metaLine, 'العمر: 28 عامًا');
    assert.match(adultFemale.posterText, /تقبّلها/);

    const childMale = buildPostCopy('martyr', { name: 'يوسف عمر', age: 7, sex: 'm' });
    assert.equal(childMale.honorific, 'الطفل الشهيد');
    assert.equal(childMale.metaLine, 'العمر: 7 عامًا');
    assert.match(childMale.posterText, /تقبّله/);

    const infantFemale = buildPostCopy('martyr', { name: 'جنى علي', age: 0, sex: 'f' });
    assert.equal(infantFemale.honorific, 'الطفلة الشهيدة');
    assert.equal(infantFemale.metaLine, 'أقل من عام');

    const unknown = buildPostCopy('martyr', { name: 'نور محمد', age: null, sex: null });
    assert.equal(unknown.honorific, 'الشهيد بإذن الله');
    assert.equal(unknown.metaLine, '');
    assert.match(unknown.posterText, /تقبّلهم/);
});

test('detectMemoryGender and buildPostCopy handle female, male, and neutral memory pages', () => {
    assert.equal(detectMemoryGender({ deceased_name: 'إيمان السيد', relation: '' }), 'female');
    assert.equal(detectMemoryGender({ deceased_name: 'حمزة طارق', relation: '' }), 'male');
    assert.equal(detectMemoryGender({ deceased_name: 'نور أحمد', relation: '' }), 'neutral');
    assert.equal(detectMemoryGender({ deceased_name: 'نور أحمد', relation: 'أختي' }), 'female');

    const femaleCopy = buildPostCopy('memory', { deceased_name: 'إيمان السيد', slug: 'eman' });
    assert.equal(femaleCopy.kind, 'memory');
    assert.equal(femaleCopy.honorific, 'رحمها الله');
    assert.match(femaleCopy.posterText, /لها/);

    const neutralCopy = buildPostCopy('memory', { deceased_name: 'نور أحمد', slug: 'noor' });
    assert.equal(neutralCopy.honorific, 'صدقة جارية عن روح');
    assert.match(neutralCopy.posterText, /صدقةً جاريةً لا ينقطع أجرها/);
});

test('pickQuranRecitation rotates reciters and ayahs across consecutive weeks with valid EveryAyah URLs', () => {
    const w1 = pickQuranRecitation('memory', new Date('2026-12-07T07:00:00Z'));
    const w2 = pickQuranRecitation('memory', new Date('2026-12-14T07:00:00Z'));
    assert.notEqual(w1.ayah.id, w2.ayah.id);
    assert.notEqual(w1.reciter.id, w2.reciter.id);
    assert.ok(w1.audioUrls.every((u) => /^https:\/\/everyayah\.com\/data\/.+\/\d{6}\.mp3$/.test(u)));

    const m1 = pickQuranRecitation('martyr', new Date('2026-12-10T07:00:00Z'));
    const m2 = pickQuranRecitation('martyr', new Date('2026-12-17T07:00:00Z'));
    assert.notEqual(m1.ayah.id, m2.ayah.id);
    assert.notEqual(m1.reciter.id, m2.reciter.id);
    assert.ok(m1.audioUrls.every((u) => /^https:\/\/everyayah\.com\/data\/.+\/\d{6}\.mp3$/.test(u)));
});

test('getMediaMode uses video for memory/martyr and image for submission, and captions include recitation', () => {
    assert.equal(getMediaMode('submission'), 'image');
    assert.equal(getMediaMode('memory'), 'video');
    assert.equal(getMediaMode('martyr'), 'video');

    const rec = pickQuranRecitation('memory', new Date('2026-12-07T07:00:00Z'));
    const copy = buildPostCopy('memory', { deceased_name: 'محمد', slug: 'm' }, rec);
    assert.equal(copy.mediaType, 'video');
    assert.match(copy.caption, new RegExp(rec.ayah.surahRef));
    assert.match(copy.caption, new RegExp(rec.reciter.name));
});

test('buildFfmpegReelArgs builds static H.264/AAC faststart reel args with fade-in/out and 1.2s silence', () => {
    const args = buildFfmpegReelArgs('/tmp/frame.png', '/tmp/audio.mp3', '/tmp/reel.mp4', 10);
    assert.ok(args.includes('libx264'));
    assert.ok(args.includes('yuv420p'));
    assert.ok(args.includes('aac'));
    assert.ok(args.includes('+faststart'));
    assert.ok(args.some((a) => a.includes('apad=pad_dur=1.2')));
    assert.ok(!args.some((a) => a.includes('zoompan')));
});

test('quran-reels-catalog ayah texts contain no unsupported waqf glyphs (U+06D6-U+06ED)', async () => {
    const { MARTYR_AYAHS, MEMORY_AYAHS } = await import('../scripts/quran-reels-catalog.mjs');
    for (const ayah of [...MARTYR_AYAHS, ...MEMORY_AYAHS]) {
        assert.ok(
            !/[\u06D6-\u06ED]/.test(ayah.text),
            `Unexpected waqf/ornament glyph in ayah ${ayah.id}: ${ayah.text}`
        );
    }
});
