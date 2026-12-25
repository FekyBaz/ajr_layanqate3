import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { pickQuranRecitation, QURAN_RECITERS, buildEveryAyahUrl } from './quran-reels-catalog.mjs';

export { pickQuranRecitation, QURAN_RECITERS, buildEveryAyahUrl };

export function getMediaMode(kind) {
    return kind === 'memory' || kind === 'martyr' ? 'video' : 'image';
}

export const TEMPLATE_IDS = [
    'mamluk-mishkat',
    'emerald-star',
    'mihrab-gold',
    'parchment-noor',
    'midnight-royal',
    'olive-classic',
    'burgundy-heritage'
];

const SITE_URL = 'https://ajr-layanqate3.vercel.app';
const MARTYRS_API_URL = 'https://data.techforpalestine.org/api/v3/killed-in-gaza.min.json';
const STORAGE_BUCKET = 'social-posters';
const STORAGE_PATH = 'latest.jpg';
const MAX_JITTER_MINUTES = 45;

export function getCairoHour(date = new Date()) {
    const formatted = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Cairo',
        hour: 'numeric',
        hour12: false
    }).format(date);
    const hour = Number(formatted);
    return hour === 24 ? 0 : hour;
}

export function isCairoQuietHour(date = new Date()) {
    const hour = getCairoHour(date);
    return hour >= 23 || hour < 8;
}

// How far back a scheduled run looks for an existing post. One post per day means a run
// that lands inside this window has nothing to do, whatever the clock says.
export const PUBLISH_LOOKBACK_HOURS = 20;

export function publishedRecently(lastPublishedAt, now = new Date(), lookbackHours = PUBLISH_LOOKBACK_HOURS) {
    if (!lastPublishedAt) return false;
    const publishedAt = new Date(lastPublishedAt).getTime();
    if (!Number.isFinite(publishedAt)) return false;
    return now.getTime() - publishedAt < lookbackHours * 60 * 60 * 1000;
}

function formatCairoTime(date = new Date()) {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        dateStyle: 'short',
        timeStyle: 'medium',
        hour12: false
    }).format(date);
}

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8'
};

export function pickDailyContentType(date = new Date(), contentSource = 'auto') {
    if (contentSource && contentSource !== 'auto') {
        return contentSource;
    }
    const utcDay = date.getUTCDay();
    if (utcDay === 1) return 'memory';
    if (utcDay === 4) return 'martyr';
    return 'submission';
}

export function pickTemplateId(date = new Date(), item = {}, overrideTemplate = '') {
    if (overrideTemplate && TEMPLATE_IDS.includes(overrideTemplate)) {
        return overrideTemplate;
    }
    const dayOfYear = Math.floor(
        (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
            Date.UTC(date.getUTCFullYear(), 0, 0)) /
            86400000
    );
    const idStr = String(item?.id || '');
    let hash = 0;
    for (let i = 0; i < idStr.length; i += 1) {
        hash = (hash * 31 + idStr.charCodeAt(i)) >>> 0;
    }
    const postCount = Number(item?.post_count ?? item?.post_count_social ?? 0) || 0;
    return TEMPLATE_IDS[(dayOfYear + hash + postCount) % TEMPLATE_IDS.length];
}

export function selectFairRotationItem(items = []) {
    if (!Array.isArray(items) || items.length === 0) return null;
    return items[0];
}

const FEMALE_RELATION_KEYWORDS = [
    'أم', 'ام', 'والدة', 'والدتي', 'جدة', 'جدتي', 'أخت', 'اخت', 'أختي',
    'زوجة', 'زوجتي', 'ابنة', 'بنت', 'خالة', 'خالتي', 'عمة', 'عمتي',
    'سيدة', 'حاجة', 'الحاجة', 'المرحومة', 'الفقيدة', 'الشهيدة', 'المغفور لها',
    'صديقة', 'قريبة', 'أستاذة', 'دكتورة', 'معلمة', 'ماما', 'تيتا', 'نانا', 'نينة'
];

const MALE_RELATION_KEYWORDS = [
    'أب', 'والد', 'جد', 'أخ', 'زوج', 'ابن', 'عم', 'خال',
    'أستاذ', 'دكتور', 'شيخ', 'حاج', 'المرحوم', 'الفقيد', 'الشهيد', 'المغفور له',
    'صديق', 'بابا'
];

const MALE_NAMES_ENDING_IN_TA = new Set([
    'حمزة', 'أسامة', 'طلحة', 'حذيفة', 'قتيبة', 'معاوية', 'عكرمة', 'عنترة',
    'عبيدة', 'عقبة', 'عروة', 'عطية', 'سلامة', 'شحاتة', 'خليفة', 'طلبة', 'ربيعة'
]);

const FEMALE_FIRST_NAMES = new Set([
    'إيمان', 'مريم', 'زينب', 'سلمى', 'سارة', 'ندى', 'هدى', 'منى', 'رنا', 'نهى',
    'ضحى', 'علا', 'مها', 'سها', 'ريم', 'مي', 'أمل', 'أماني', 'حنان', 'منال',
    'عبير', 'سحر', 'رشا', 'شيرين', 'نرمين', 'ياسمين', 'نسرين', 'داليا', 'دينا', 'دنيا',
    'لمياء', 'شيماء', 'أسماء', 'إسراء', 'آلاء', 'دعاء', 'ولاء', 'وفاء', 'صفاء', 'نجلاء',
    'هناء', 'سناء', 'رجاء', 'جنى', 'ليلى', 'لبنى', 'بشرى', 'يسرى', 'تقوى', 'سلوى',
    'نجوى', 'فدوى', 'أروى', 'رؤى', 'شذى', 'ملك', 'شهد', 'رغد', 'وعد', 'حنين',
    'تسنيم', 'سلسبيل', 'سما', 'هند', 'لميس', 'رزان', 'روان', 'ليان', 'يارا', 'لارا',
    'إيناس', 'إكرام', 'إلهام', 'ابتسام', 'انتصار', 'تهاني', 'غدير', 'خلود', 'سعاد',
    'وداد', 'نوال', 'دلال', 'كوثر', 'هاجر', 'سمر'
]);

const MALE_FIRST_NAMES = new Set([
    'محمد', 'أحمد', 'محمود', 'مصطفى', 'إبراهيم', 'علي', 'عمر', 'عثمان', 'خالد', 'طارق',
    'يوسف', 'حسن', 'حسين', 'عبدالله', 'عبدالرحمن', 'كريم', 'ياسر', 'وليد', 'هشام', 'شريف',
    'تامر', 'سامح', 'أيمن', 'أشرف', 'هاني', 'رامي', 'عمرو', 'سيف', 'زياد', 'آدم',
    'مالك', 'بلال', 'أنس', 'حمزة', 'أسامة', 'يحيى', 'زكريا', 'عيسى', 'موسى', 'صالح',
    'سعيد', 'ناصر', 'جمال', 'كمال', 'جلال', 'عادل', 'نبيل', 'سمير', 'منير', 'مجدي',
    'فتحي', 'صبحي', 'حمدي', 'شوقي', 'رشدي', 'فوزي', 'قدري', 'رمزي', 'حسني'
]);

export function detectMemoryGender(memory) {
    const relation = String(memory?.relation || '').trim();
    const name = String(memory?.deceased_name || '').trim();
    const combined = `${relation} ${name}`.trim();
    if (!combined) return 'neutral';

    if (FEMALE_RELATION_KEYWORDS.some((kw) => combined.includes(kw))) return 'female';
    if (MALE_RELATION_KEYWORDS.some((kw) => combined.includes(kw))) return 'male';

    const tokens = name.split(/\s+/).filter(Boolean);
    const first = tokens[0] || '';
    const compoundFirst = tokens.length >= 2 && tokens[0] === 'عبد' ? `${tokens[0]}${tokens[1]}` : first;

    if (first.endsWith('ة') && !MALE_NAMES_ENDING_IN_TA.has(first)) return 'female';
    if (FEMALE_FIRST_NAMES.has(first)) return 'female';
    if (MALE_FIRST_NAMES.has(first) || MALE_FIRST_NAMES.has(compoundFirst)) return 'male';

    return 'neutral';
}

export function selectDailyMartyr(rows = [], date = new Date()) {
    const valid = rows.filter(
        (row) => Array.isArray(row) && ((typeof row[2] === 'string' && row[2].trim()) || (typeof row[1] === 'string' && row[1].trim()))
    );
    if (valid.length === 0) return null;
    const dayOfYear = Math.floor(
        (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
            Date.UTC(date.getUTCFullYear(), 0, 0)) /
            86400000
    );
    const index = (date.getUTCFullYear() * 366 + dayOfYear) % valid.length;
    const row = valid[index];
    const arName = typeof row[2] === 'string' ? row[2].trim() : '';
    const enName = typeof row[1] === 'string' ? row[1].trim() : '';
    const rawAge = row[3];
    const age = typeof rawAge === 'number' && Number.isInteger(rawAge) && rawAge >= 0 ? rawAge : null;
    const sex = row[5] === 'f' || row[5] === 'm' ? row[5] : null;
    return {
        id: row[0],
        name: arName || enName,
        age,
        sex
    };
}

export function buildPostCopy(kind, item, recitation = null) {
    const reciterLine = recitation
        ? `\n\n📖 ${recitation.ayah.surahRef} — تلاوة: ${recitation.reciter.name}`
        : '';
    if (kind === 'memory') {
        const name = (item.deceased_name || 'فقيدنا').trim();
        const link = `${SITE_URL}/memory/${encodeURIComponent(item.slug)}`;
        const gender = detectMemoryGender(item);
        let honorific = 'صدقة جارية عن روح';
        let posterText = 'اللهم اجعل هذا العمل صدقةً جاريةً لا ينقطع أجرها، وتقبّلها بقبولٍ حسن، وأكرم النُّزُل ووسّع المدخل.';
        let caption = `🤍 صدقة جارية على روح: ${name}\n\nشاركنا الدعاء والتسبيح عبر صفحته في مشروع أجر لا ينقطع.${reciterLine}`;
        if (gender === 'female') {
            honorific = 'رحمها الله';
            posterText = 'اللهم اغفر لها وارحمها، واجعل ما قدّمناه صدقةً جاريةً لها لا ينقطع أجرها.';
            caption = `🤍 صدقة جارية على روح: ${name}\n\nشاركنا الدعاء والتسبيح لها عبر صفحتها في مشروع أجر لا ينقطع.${reciterLine}`;
        } else if (gender === 'male') {
            honorific = 'رحمه الله';
            posterText = 'اللهم اغفر له وارحمه، واجعل ما قدّمناه صدقةً جاريةً له لا ينقطع أجرها.';
            caption = `🤍 صدقة جارية على روح: ${name}\n\nشاركنا الدعاء والتسبيح له عبر صفحته في مشروع أجر لا ينقطع.${reciterLine}`;
        }
        return { kind: 'memory', mediaType: 'video', personName: name, honorific, metaLine: '', posterText, caption, link, telegramCaption: `${caption}\n\n🔗 ${link}` };
    }

    if (kind === 'martyr') {
        const name = (item.name || 'أحد شهداء غزة').trim();
        const link = `${SITE_URL}/martyrs`;
        const age = typeof item.age === 'number' ? item.age : null;
        const metaLine = age === null ? '' : age === 0 ? 'أقل من عام' : `العمر: ${age} عامًا`;
        let honorific = 'الشهيد بإذن الله';
        let posterText = 'اللهم تقبّلهم في عليّين، واغفر لهم وارحمهم، وألهم أهلهم الصبر والسلوان.';
        let caption = `🇵🇸 اذكروا ${honorific}: ${name} بدعوةٍ صادقة وقراءة الفاتحة.\n\nاللهم ارحم شهداء غزة وتقبّلهم عندك.${reciterLine}`;
        if (item.sex === 'f') {
            honorific = age !== null && age < 15 ? 'الطفلة الشهيدة' : 'الشهيدة';
            posterText = 'اللهم تقبّلها في عليّين، واغفر لها وارحمها، وألهم أهلها الصبر والسلوان.';
            caption = `🇵🇸 اذكروا ${honorific}: ${name} بدعوةٍ صادقة وقراءة الفاتحة.\n\nاللهم ارحم شهداء غزة وتقبّلهم عندك.${reciterLine}`;
        } else if (item.sex === 'm') {
            honorific = age !== null && age < 15 ? 'الطفل الشهيد' : 'الشهيد';
            posterText = 'اللهم تقبّله في عليّين، واغفر له وارحمه، وألهم أهله الصبر والسلوان.';
            caption = `🇵🇸 اذكروا ${honorific}: ${name} بدعوةٍ صادقة وقراءة الفاتحة.\n\nاللهم ارحم شهداء غزة وتقبّلهم عندك.${reciterLine}`;
        }
        return { kind: 'martyr', mediaType: 'video', personName: name, honorific, metaLine, posterText, caption, link, telegramCaption: `${caption}\n\n🔗 ${link}` };
    }

    const rawText = (item.corrected_message || item.message || '').trim();
    const link = `${SITE_URL}/`;
    const caption = `${rawText}\n\n🤍 شارك ذكرك ليبقى أثره صدقةً جاريةً بإذن الله.`;
    return { kind: 'submission', mediaType: 'image', personName: '', honorific: '', metaLine: '', posterText: rawText, caption, link, telegramCaption: `${caption}\n\n🔗 ${link}` };
}

export function getBadgeMeta(kind, item = {}) {
    if (kind === 'memory') return { badgeLabel: 'صدقة جارية', isQuran: false };
    if (kind === 'martyr') return { badgeLabel: 'شهداء غزة', isQuran: false };
    const labels = {
        ayah: 'آية كريمة',
        hadith: 'حديث شريف',
        dhikr: 'ذكر',
        dua: 'دعاء',
        benefit: 'فائدة'
    };
    const contentType = item.content_type || 'dhikr';
    return {
        badgeLabel: labels[contentType] || 'ذكر',
        isQuran: contentType === 'ayah'
    };
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

const SUBMISSION_COLUMNS = 'id, message, corrected_message, content_type, social_post_count, last_social_posted_at, created_at';

// The rotation key is social_post_count / last_social_posted_at, which only the publisher
// writes. post_count belongs to community shares and must stay out of this ordering.
export function submissionRotationQuery(query, excludeContentType = null) {
    let ordered = query.eq('status', 'Approved');
    if (excludeContentType) {
        ordered = ordered.neq('content_type', excludeContentType);
    }
    return ordered
        .order('social_post_count', { ascending: true })
        .order('last_social_posted_at', { ascending: true, nullsFirst: true })
        .order('created_at', { ascending: true })
        .limit(1);
}

async function fetchSubmission(supabase, excludeContentType = null) {
    const runQuery = (exclude) =>
        submissionRotationQuery(supabase.from('submissions').select(SUBMISSION_COLUMNS), exclude);

    let { data, error } = await runQuery(excludeContentType);
    if (error) throw new Error(`Failed to fetch submission: ${error.message}`);

    if (excludeContentType && (!data || data.length === 0)) {
        // Nothing of another type is left in the queue; take the next one regardless.
        ({ data, error } = await runQuery(null));
        if (error) throw new Error(`Failed to fetch submission: ${error.message}`);
    }

    return selectFairRotationItem(data);
}

async function fetchLastPostedContentType(supabase) {
    const { data, error } = await supabase
        .from('submissions')
        .select('content_type')
        .not('last_social_posted_at', 'is', null)
        .order('last_social_posted_at', { ascending: false })
        .limit(1);

    if (error) {
        console.error('[Rotation] last content type lookup error:', error.message);
        return null;
    }

    return data?.[0]?.content_type || null;
}

async function fetchMemory(supabase) {
    const { data, error } = await supabase
        .from('memories')
        .select('id, deceased_name, slug, post_count_social, last_social_post_at, created_at')
        .eq('status', 'Approved')
        .order('post_count_social', { ascending: true })
        .order('last_social_post_at', { ascending: true, nullsFirst: true })
        .order('created_at', { ascending: true })
        .limit(1);

    if (error) throw new Error(`Failed to fetch memory: ${error.message}`);
    return selectFairRotationItem(data);
}

async function fetchMartyr(date) {
    const response = await fetch(MARTYRS_API_URL);
    if (!response.ok) {
        throw new Error(`Martyrs API returned ${response.status}`);
    }
    const payload = await response.json();
    const rows = Array.isArray(payload) ? payload.slice(1) : [];
    return selectDailyMartyr(rows, date);
}

function startStaticServer(rootDir) {
    return new Promise((resolve, reject) => {
        const server = http.createServer(async (req, res) => {
            try {
                const reqPath = (req.url || '/').split('?')[0];
                const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
                const filePath = path.join(rootDir, safePath === '/' ? 'index.html' : safePath);
                const data = await fs.readFile(filePath);
                const ext = path.extname(filePath).toLowerCase();
                res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
                res.end(data);
            } catch {
                res.writeHead(404);
                res.end('Not found');
            }
        });
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({ server, port: addr.port });
        });
    });
}

function findChromeBinary() {
    if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
    if (process.platform === 'win32') {
        return 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    }
    return 'google-chrome';
}

async function cdpCapturePoster(wsUrl, posterText, templateId, badgeLabel, isQuran, layoutOptions = {}) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
    });

    let msgId = 1;
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = msgId++;
            const onMessage = (event) => {
                const msg = JSON.parse(event.data);
                if (msg.id === id) {
                    ws.removeEventListener('message', onMessage);
                    if (msg.error) reject(new Error(msg.error.message));
                    else resolve(msg.result);
                }
            };
            ws.addEventListener('message', onMessage);
            ws.send(JSON.stringify({ id, method, params }));
        });

    try {
        const expr = `window.preparePoster(${JSON.stringify(posterText)}, ${JSON.stringify(templateId)}, ${JSON.stringify(badgeLabel)}, ${JSON.stringify(isQuran)}, ${JSON.stringify(layoutOptions)})`;
        const evalResult = await send('Runtime.evaluate', {
            expression: expr,
            awaitPromise: true,
            returnByValue: true
        });
        if (evalResult.exceptionDetails) {
            throw new Error(evalResult.exceptionDetails.text || 'Poster prepare failed');
        }
        const isReel = layoutOptions?.aspect === 'reel';
        const viewportHeight = isReel ? 1920 : 1080;
        const shotFormat = layoutOptions?.format === 'png' ? 'png' : 'jpeg';
        await send('Emulation.setDeviceMetricsOverride', {
            width: 1080,
            height: viewportHeight,
            deviceScaleFactor: 1,
            mobile: false
        });
        const shotParams = {
            format: shotFormat,
            clip: { x: 0, y: 0, width: 1080, height: viewportHeight, scale: 1 }
        };
        if (shotFormat === 'jpeg') shotParams.quality = 92;
        const shot = await send('Page.captureScreenshot', shotParams);
        return shot.data;
    } finally {
        ws.close();
    }
}

export function buildChromeLaunchArgs(debugPort, userDataDir, targetUrl) {
    return [
        '--headless=new',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--window-size=1080,1080',
        '--remote-debugging-address=127.0.0.1',
        `--remote-debugging-port=${debugPort}`,
        `--user-data-dir=${userDataDir}`,
        targetUrl
    ];
}

export function formatChromeLaunchError(exitCode, exitSignal, stderrTail) {
    const parts = ['Could not connect to Headless Chrome DevTools'];
    if (exitCode !== null && exitCode !== undefined) {
        parts.push(`exitCode=${exitCode}`);
    }
    if (exitSignal) {
        parts.push(`signal=${exitSignal}`);
    }
    const trimmed = (stderrTail || '').trim();
    if (trimmed) {
        parts.push(`stderr=${trimmed.slice(-500)}`);
    }
    return parts.join(' | ');
}

async function generatePosterJpegOnce(posterText, templateId, badgeLabel, isQuran, outputPath, port, chromeBin, layoutOptions = {}) {
    const debugPort = 9222 + Math.floor(Math.random() * 1000);
    const targetUrl = `http://127.0.0.1:${port}/scripts/poster-render.html`;
    const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ajr-chrome-'));

    const chrome = spawn(
        chromeBin,
        buildChromeLaunchArgs(debugPort, userDataDir, targetUrl),
        { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    let stderrTail = '';
    let exited = false;
    let exitCode = null;
    let exitSignal = null;

    chrome.stderr?.on('data', (chunk) => {
        stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2000);
    });
    chrome.on('exit', (code, signal) => {
        exited = true;
        exitCode = code;
        exitSignal = signal;
    });

    try {
        let pageTarget = null;
        for (let i = 0; i < 60; i += 1) {
            if (exited) break;
            await sleep(500);
            if (exited) break;
            try {
                const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
                const targets = await res.json();
                pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('poster-render.html'));
                if (pageTarget?.webSocketDebuggerUrl) break;
            } catch {
                // Chrome still starting
            }
        }

        if (!pageTarget?.webSocketDebuggerUrl) {
            throw new Error(formatChromeLaunchError(exitCode, exitSignal, stderrTail));
        }

        await sleep(1000);
        const base64 = await cdpCapturePoster(pageTarget.webSocketDebuggerUrl, posterText, templateId, badgeLabel, isQuran, layoutOptions);
        if (!base64) {
            throw new Error('Empty screenshot returned from Headless Chrome');
        }
        await fs.writeFile(outputPath, Buffer.from(base64, 'base64'));
    } finally {
        chrome.kill('SIGKILL');
        await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    }
}

async function generatePosterJpeg(posterText, templateId, badgeLabel, isQuran, outputPath, layoutOptions = {}) {
    const rootDir = process.cwd();
    const { server, port } = await startStaticServer(rootDir);
    const chromeBin = findChromeBinary();

    try {
        let lastErr = null;
        for (let attempt = 1; attempt <= 2; attempt += 1) {
            try {
                await generatePosterJpegOnce(posterText, templateId, badgeLabel, isQuran, outputPath, port, chromeBin, layoutOptions);
                return;
            } catch (err) {
                lastErr = err;
                if (attempt < 2) {
                    console.warn(`[Poster] Attempt ${attempt} failed (${err.message}); retrying...`);
                }
            }
        }
        throw lastErr;
    } finally {
        server.close();
    }
}

async function resolvePageAccessToken(pageId, token) {
    if (!pageId || !token) return token;
    try {
        const res = await fetch(
            `https://graph.facebook.com/v21.0/${pageId}?fields=access_token&access_token=${encodeURIComponent(token)}`
        );
        if (!res.ok) return token;
        const data = await res.json();
        return data.access_token || token;
    } catch {
        return token;
    }
}

async function publishToFacebook(cardBuffer, copy) {
    const pageId = process.env.FB_PAGE_ID;
    const rawToken = process.env.META_PAGE_ACCESS_TOKEN;
    if (!pageId || !rawToken) {
        console.log('[Facebook] Skipped: FB_PAGE_ID or META_PAGE_ACCESS_TOKEN not set.');
        return false;
    }
    const token = await resolvePageAccessToken(pageId, rawToken);

    const form = new FormData();
    form.append('source', new Blob([cardBuffer], { type: 'image/jpeg' }), 'card.jpg');
    form.append('message', copy.caption);
    form.append('access_token', token);

    const res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/photos`, {
        method: 'POST',
        body: form
    });
    const data = await res.json();
    if (!res.ok || !data.post_id) {
        throw new Error(`Facebook photo upload failed: ${JSON.stringify(data)}`);
    }

    const commentRes = await fetch(`https://graph.facebook.com/v21.0/${data.post_id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ message: copy.link, access_token: token })
    });
    if (!commentRes.ok) {
        console.warn('[Facebook] First comment failed:', await commentRes.text());
    }
    console.log('[Facebook] Published successfully:', data.post_id);
    return true;
}

async function ensurePublicBucket(supabase) {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = (buckets || []).some((b) => b.name === STORAGE_BUCKET);
    if (!exists) {
        const { error } = await supabase.storage.createBucket(STORAGE_BUCKET, { public: true });
        if (error) throw new Error(`Failed to create storage bucket: ${error.message}`);
    }
}

async function publishToInstagram(supabase, cardBuffer, copy) {
    const igUserId = process.env.IG_USER_ID;
    const token = process.env.META_PAGE_ACCESS_TOKEN;
    if (!igUserId || !token) {
        console.log('[Instagram] Skipped: IG_USER_ID or META_PAGE_ACCESS_TOKEN not set.');
        return false;
    }

    await ensurePublicBucket(supabase);
    const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(STORAGE_PATH, cardBuffer, { contentType: 'image/jpeg', upsert: true });
    if (uploadError) throw new Error(`Supabase Storage upload failed: ${uploadError.message}`);

    const { data: publicUrlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(STORAGE_PATH);
    const imageUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;

    const createRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ image_url: imageUrl, caption: copy.caption, access_token: token })
    });
    const createData = await createRes.json();
    if (!createRes.ok || !createData.id) {
        throw new Error(`Instagram container creation failed: ${JSON.stringify(createData)}`);
    }

    let statusCode = 'IN_PROGRESS';
    for (let i = 0; i < 15; i += 1) {
        await sleep(2000);
        const statusRes = await fetch(
            `https://graph.facebook.com/v21.0/${createData.id}?fields=status_code&access_token=${encodeURIComponent(token)}`
        );
        const statusData = await statusRes.json();
        statusCode = statusData.status_code;
        if (statusCode === 'FINISHED') break;
        if (statusCode === 'ERROR') {
            throw new Error(`Instagram container processing error: ${JSON.stringify(statusData)}`);
        }
    }
    if (statusCode !== 'FINISHED') {
        throw new Error(`Instagram container timed out with status: ${statusCode}`);
    }

    const publishRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ creation_id: createData.id, access_token: token })
    });
    const publishData = await publishRes.json();
    if (!publishRes.ok || !publishData.id) {
        throw new Error(`Instagram media_publish failed: ${JSON.stringify(publishData)}`);
    }

    const commentRes = await fetch(`https://graph.facebook.com/v21.0/${publishData.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            message: 'شاركنا الأجر... رابط الموقع في البايو 🔗🤍',
            access_token: token
        })
    });
    if (!commentRes.ok) {
        console.warn('[Instagram] First comment failed:', await commentRes.text());
    }
    console.log('[Instagram] Published successfully:', publishData.id);
    return true;
}

async function publishToTelegram(cardBuffer, copy) {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!botToken || !chatId) {
        console.log('[Telegram] Skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set.');
        return false;
    }

    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('photo', new Blob([cardBuffer], { type: 'image/jpeg' }), 'card.jpg');
    form.append('caption', copy.telegramCaption);

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: 'POST',
        body: form
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
        throw new Error(`Telegram sendPhoto failed: ${JSON.stringify(data)}`);
    }
    console.log('[Telegram] Published successfully:', data.result?.message_id);
    return true;
}

async function getLastPublishAt(supabase) {
    // social_publish_log is the only trustworthy record of what actually went out:
    // submissions.last_posted_at is also bumped by community shares.
    const { data, error } = await supabase
        .from('social_publish_log')
        .select('published_at')
        .order('published_at', { ascending: false })
        .limit(1);

    if (error) {
        console.error('[Rotation] last publish lookup error:', error.message);
        return null;
    }

    return data?.[0]?.published_at || null;
}

async function recordPublish(supabase, { kind, item, platforms }) {
    const isUuid = typeof item.id === 'string' && /^[0-9a-f-]{36}$/i.test(item.id);
    const { error } = await supabase.from('social_publish_log').insert({
        kind,
        item_id: isUuid ? item.id : null,
        item_ref: isUuid ? null : (item.id == null ? null : String(item.id)),
        content_type: kind === 'submission' ? (item.content_type || null) : null,
        platforms
    });
    if (error) console.error('[Rotation] publish log insert error:', error.message);
}

async function sendFailureAlert(message) {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!botToken || !chatId) return;
    try {
        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ chat_id: chatId, text: message })
        });
        if (!res.ok) console.error('[Telegram] Failure alert rejected:', await res.text());
    } catch (err) {
        console.error('[Telegram] Failure alert error:', err.message);
    }
}

function runFfmpeg(args) {
    return new Promise((resolve, reject) => {
        const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        proc.stderr?.on('data', (chunk) => {
            stderr = (stderr + chunk.toString('utf8')).slice(-2000);
        });
        proc.on('error', reject);
        proc.on('exit', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-400)}`));
        });
    });
}

async function getAudioDurationSeconds(filePath) {
    return new Promise((resolve, reject) => {
        const proc = spawn(
            'ffprobe',
            ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
            { stdio: ['ignore', 'pipe', 'pipe'] }
        );
        let out = '';
        proc.stdout?.on('data', (c) => { out += c.toString('utf8'); });
        proc.on('error', reject);
        proc.on('exit', (code) => {
            const dur = Number(out.trim());
            if (code === 0 && Number.isFinite(dur) && dur > 0) resolve(dur);
            else reject(new Error('Could not determine audio duration'));
        });
    });
}

async function downloadRecitationAudio(recitation, tempDir) {
    const candidates = [
        recitation.reciter,
        ...QURAN_RECITERS.filter((r) => r.id !== recitation.reciter.id)
    ];
    let lastErr = null;
    for (const reciter of candidates) {
        try {
            const files = [];
            for (const code of recitation.ayah.codes) {
                const url = buildEveryAyahUrl(reciter.folder, code);
                const res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
                const buf = Buffer.from(await res.arrayBuffer());
                const filePath = path.join(tempDir, `${reciter.id}-${code}.mp3`);
                await fs.writeFile(filePath, buf);
                files.push(filePath);
            }
            return { reciter, files };
        } catch (err) {
            lastErr = err;
            console.warn(`[Reel] Failed to download audio from ${reciter.name}: ${err.message}`);
        }
    }
    throw lastErr || new Error('Failed to download recitation audio from all reciters');
}

export function buildFfmpegReelArgs(framePath, audioPath, outputPath, durationSec) {
    const totalDur = Math.max(2, durationSec + 1.2);
    const fadeOutStart = Math.max(0.6, totalDur - 0.8);
    return [
        '-y',
        '-loop', '1',
        '-i', framePath,
        '-i', audioPath,
        '-t', totalDur.toFixed(2),
        '-vf', `fade=t=in:st=0:d=0.6,fade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.8,format=yuv420p`,
        '-af', `apad=pad_dur=1.2,afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.8`,
        '-c:v', 'libx264',
        '-r', '30',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        '-shortest',
        outputPath
    ];
}

async function generateReelMp4(recitation, templateId, badgeLabel, layoutOptions, outputPath) {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ajr-reel-'));
    try {
        const { reciter, files } = await downloadRecitationAudio(recitation, tempDir);
        const framePath = path.join(tempDir, 'frame.png');
        await generatePosterJpeg(
            recitation.ayah.text,
            templateId,
            badgeLabel,
            true,
            framePath,
            {
                ...layoutOptions,
                aspect: 'reel',
                format: 'png',
                surahRef: recitation.ayah.surahRef,
                reciterName: reciter.name
            }
        );

        let audioPath = files[0];
        if (files.length > 1) {
            const listPath = path.join(tempDir, 'concat.txt');
            await fs.writeFile(listPath, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
            audioPath = path.join(tempDir, 'combined.mp3');
            await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', audioPath]);
        }

        const durationSec = await getAudioDurationSeconds(audioPath);
        await runFfmpeg(buildFfmpegReelArgs(framePath, audioPath, outputPath, durationSec));
        return { reciter };
    } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}

async function uploadPublicVideo(supabase, videoBuffer) {
    await ensurePublicBucket(supabase);
    const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload('latest.mp4', videoBuffer, {
            contentType: 'video/mp4',
            upsert: true
        });
    if (error) throw new Error(`Supabase video upload failed: ${error.message}`);
    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl('latest.mp4');
    return data.publicUrl;
}

async function publishVideoToFacebook(videoUrl, copy) {
    const pageId = process.env.FB_PAGE_ID;
    const rawToken = process.env.META_PAGE_ACCESS_TOKEN;
    if (!pageId || !rawToken) {
        console.log('[Facebook] Skipped: FB_PAGE_ID or META_PAGE_ACCESS_TOKEN not set.');
        return false;
    }
    const token = await resolvePageAccessToken(pageId, rawToken);
    const res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            file_url: videoUrl,
            description: `${copy.caption}\n\n🔗 ${copy.link}`,
            access_token: token
        })
    });
    const data = await res.json();
    if (!res.ok || !data.id) {
        throw new Error(`Facebook video publish failed: ${JSON.stringify(data)}`);
    }
    console.log('[Facebook] Reel/Video published successfully:', data.id);
    return true;
}

async function publishReelToInstagram(videoUrl, copy) {
    const igUserId = process.env.IG_USER_ID;
    const pageId = process.env.FB_PAGE_ID;
    const rawToken = process.env.META_PAGE_ACCESS_TOKEN;
    if (!igUserId || !rawToken) {
        console.log('[Instagram] Skipped: IG_USER_ID or META_PAGE_ACCESS_TOKEN not set.');
        return false;
    }
    const token = await resolvePageAccessToken(pageId, rawToken);
    const createRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            media_type: 'REELS',
            video_url: videoUrl,
            caption: `${copy.caption}\n\n🔗 ${copy.link}`,
            share_to_feed: 'true',
            access_token: token
        })
    });
    const createData = await createRes.json();
    if (!createRes.ok || !createData.id) {
        throw new Error(`Instagram reel container failed: ${JSON.stringify(createData)}`);
    }

    const containerId = createData.id;
    for (let i = 0; i < 30; i += 1) {
        await sleep(5000);
        const statusRes = await fetch(
            `https://graph.facebook.com/v21.0/${containerId}?fields=status_code&access_token=${encodeURIComponent(token)}`
        );
        const statusData = await statusRes.json();
        if (statusData.status_code === 'FINISHED') break;
        if (statusData.status_code === 'ERROR' || statusData.status_code === 'EXPIRED') {
            throw new Error(`Instagram reel container status: ${statusData.status_code}`);
        }
        if (i === 29) throw new Error('Instagram reel container timed out waiting for FINISHED');
    }

    const pubRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ creation_id: containerId, access_token: token })
    });
    const pubData = await pubRes.json();
    if (!pubRes.ok || !pubData.id) {
        throw new Error(`Instagram reel publish failed: ${JSON.stringify(pubData)}`);
    }
    console.log('[Instagram] Reel published successfully:', pubData.id);
    return true;
}

async function publishVideoToTelegram(videoBuffer, copy) {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!botToken || !chatId) {
        console.log('[Telegram] Skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set.');
        return false;
    }
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('video', new Blob([videoBuffer], { type: 'video/mp4' }), 'reel.mp4');
    form.append('caption', copy.telegramCaption);
    form.append('supports_streaming', 'true');
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendVideo`, {
        method: 'POST',
        body: form
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
        throw new Error(`Telegram sendVideo failed: ${JSON.stringify(data)}`);
    }
    console.log('[Telegram] Video published successfully:', data.result?.message_id);
    return true;
}

async function main() {
    const dryRun = process.env.DRY_RUN === 'true';
    const contentSource = process.env.CONTENT_SOURCE || 'auto';
    const eventName = process.env.GITHUB_EVENT_NAME || '';

    console.log(`[Time] Africa/Cairo start time: ${formatCairoTime(new Date())}`);

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
        throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) are required.');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    if (eventName === 'schedule' && !dryRun) {
        // GitHub's scheduler can deliver a fire hours late or drop it, so the clock alone can
        // no longer decide. A run that lands inside quiet hours still publishes when the day
        // has no post yet: a late post beats a missing day.
        if (!isCairoQuietHour(new Date())) {
            const jitterMs = Math.floor(Math.random() * MAX_JITTER_MINUTES * 60 * 1000);
            console.log(`[Jitter] Waiting ${Math.round(jitterMs / 60000)} minutes before publishing...`);
            await sleep(jitterMs);
        }

        const lastPublishedAt = await getLastPublishAt(supabase);
        if (publishedRecently(lastPublishedAt)) {
            console.log(`[Rotation] Already published at ${lastPublishedAt}; this run has nothing to do.`);
            return;
        }

        if (isCairoQuietHour(new Date())) {
            console.log(`[QuietHours] This run landed inside Africa/Cairo quiet hours (23:00-08:00) and the day has no post yet; publishing anyway: ${formatCairoTime(new Date())}`);
        }
    }

    const now = new Date();
    let kind = pickDailyContentType(now, contentSource);
    let item = null;

    if (kind === 'memory') {
        item = await fetchMemory(supabase);
        if (!item) {
            console.log('[Rotation] No approved memory found, falling back to submission.');
            kind = 'submission';
        }
    } else if (kind === 'martyr') {
        try {
            item = await fetchMartyr(now);
        } catch (err) {
            console.warn('[Rotation] Martyr fetch failed, falling back to submission:', err.message);
        }
        if (!item) kind = 'submission';
    }

    if (kind === 'submission') {
        // Prefer a type different from the last post so a batch approved together does not
        // go out as a run of one type. Falls back to any type when that is all there is.
        const lastContentType = await fetchLastPostedContentType(supabase);
        item = await fetchSubmission(supabase, lastContentType);
    }
    if (!item) {
        throw new Error('No approved content available to publish.');
    }

    const recitation = getMediaMode(kind) === 'video' ? pickQuranRecitation(kind, now) : null;
    const copy = buildPostCopy(kind, item, recitation);
    const { badgeLabel, isQuran } = getBadgeMeta(kind, item);
    const templateId = pickTemplateId(now, item, process.env.POSTER_TEMPLATE || '');
    const cardPath = path.resolve(process.cwd(), 'card.jpg');
    const reelPath = path.resolve(process.cwd(), 'reel.mp4');
    const layoutOptions = {
        kind: copy.kind,
        personName: copy.personName,
        honorific: copy.honorific,
        metaLine: copy.metaLine
    };

    let reelBuffer = null;
    if (recitation) {
        try {
            console.log(`[Reel] Generating 1080x1920 MP4 (kind=${kind}, ayah=${recitation.ayah.surahRef}, reciter=${recitation.reciter.name})...`);
            await generateReelMp4(recitation, templateId, badgeLabel, layoutOptions, reelPath);
            reelBuffer = await fs.readFile(reelPath);
        } catch (err) {
            console.warn(`[Reel] Failed to generate reel (${err.message}); falling back to 1080x1080 image.`);
            reelBuffer = null;
        }
    }

    let cardBuffer = null;
    if (!reelBuffer) {
        console.log(`[Poster] Generating 1080x1080 JPEG (kind=${kind}, badge=${badgeLabel}, template=${templateId})...`);
        await generatePosterJpeg(copy.posterText, templateId, badgeLabel, isQuran, cardPath, layoutOptions);
        cardBuffer = await fs.readFile(cardPath);
    }

    if (dryRun) {
        console.log(reelBuffer ? '[DRY_RUN] Reel generated at reel.mp4' : '[DRY_RUN] Poster generated at card.jpg');
        console.log('[DRY_RUN] Caption:', copy.caption);
        console.log('[DRY_RUN] Link:', copy.link);
        return;
    }

    console.log(`[Time] Africa/Cairo publish time: ${formatCairoTime(new Date())}`);
    const publishedTo = [];
    if (reelBuffer) {
        const videoUrl = await uploadPublicVideo(supabase, reelBuffer);
        for (const [name, fn] of [
            ['Facebook', () => publishVideoToFacebook(videoUrl, copy)],
            ['Instagram', () => publishReelToInstagram(videoUrl, copy)],
            ['Telegram', () => publishVideoToTelegram(reelBuffer, copy)]
        ]) {
            try {
                const ok = await fn();
                if (ok) publishedTo.push(name);
            } catch (err) {
                console.error(`[${name}] Publish error:`, err.message);
            }
        }
    } else {
        for (const [name, fn] of [
            ['Facebook', () => publishToFacebook(cardBuffer, copy)],
            ['Instagram', () => publishToInstagram(supabase, cardBuffer, copy)],
            ['Telegram', () => publishToTelegram(cardBuffer, copy)]
        ]) {
            try {
                const ok = await fn();
                if (ok) publishedTo.push(name);
            } catch (err) {
                console.error(`[${name}] Publish error:`, err.message);
            }
        }
    }

    if (publishedTo.length === 0) {
        // A day with no post has to be visible. Leaving this green is how a whole day can
        // disappear without anyone noticing, so fail the run and say so on Telegram.
        const message = `[Rotation] No platform succeeded; the post for ${formatCairoTime(new Date())} did not go out.`;
        console.error(message);
        await sendFailureAlert(message);
        throw new Error('No platform succeeded; the post did not go out.');
    }

    await recordPublish(supabase, { kind, item, platforms: publishedTo });

    if (kind === 'submission') {
        const { error: rpcErr } = await supabase.rpc('increment_social_post_count', { p_submission_id: item.id });
        if (rpcErr) console.error('[Rotation] increment_social_post_count error:', rpcErr.message);
    } else if (kind === 'memory') {
        const { error: memErr } = await supabase
            .from('memories')
            .update({
                post_count_social: (item.post_count_social || 0) + 1,
                last_social_post_at: new Date().toISOString()
            })
            .eq('id', item.id);
        if (memErr) console.error('[Rotation] memory social update error:', memErr.message);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(async (err) => {
        console.error('[Fatal]', err);
        if (err?.message !== 'No platform succeeded; the post did not go out.' && process.env.DRY_RUN !== 'true') {
            await sendFailureAlert(`[Social Auto-Publish] Fatal error (${formatCairoTime(new Date())}): ${err?.message || err}`).catch(() => {});
        }
        process.exit(1);
    });
}
