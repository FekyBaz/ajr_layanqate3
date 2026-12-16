import test from 'node:test';
import assert from 'node:assert/strict';

const TEST_ORIGIN = 'https://ajr.test';
const CANONICAL_SITE_URL = 'https://ajr-layanqate3.vercel.app';
const PUBLISHABLE_KEY = 'sb_publishable_test_publishable_key';
const SECRET_KEY = 'sb_secret_test_secret_key';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SECRET_KEY = SECRET_KEY;
process.env.SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
process.env.ADMIN_API_KEY = ['test', 'admin', 'key'].join('-');
process.env.IP_SALT = 'a'.repeat(32);
process.env.FRONTEND_URL = 'https://ajr-layanqate3.netlify.app';
process.env.ALLOWED_ORIGINS = TEST_ORIGIN;
process.env.LOG_LEVEL = 'error';

const VISIBLE_ROWS = [
    {
        id: 'sub-1',
        message: 'سبحان الله وبحمده',
        corrected_message: null,
        author_name: null,
        content_type: 'dhikr',
        created_at: '2026-11-22T10:00:00.000Z',
        post_count: 5,
    },
    {
        id: 'sub-2',
        message: 'دعاء غير مصحح',
        corrected_message: 'اللهم اغفر لي ولوالدي',
        author_name: 'أحمد',
        content_type: 'dua',
        created_at: '2026-11-21T10:00:00.000Z',
        post_count: 12,
    },
];

let requests = [];
let respond = defaultResponder;

function json(data, { status = 200, headers = {} } = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
    });
}

function empty({ headers = {} } = {}) {
    return new Response(null, { status: 200, headers });
}

function defaultResponder({ url, method }) {
    const table = url.pathname.replace('/rest/v1/', '');

    if (table === 'submissions') {
        if (method === 'HEAD') {
            return empty({ headers: { 'content-range': '0-1/2' } });
        }
        return json(VISIBLE_ROWS);
    }

    if (table === 'daily_feature') {
        return json([{
            id: 1,
            date: '2026-12-01',
            submission_id: 'sub-2',
        }]);
    }

    throw new Error(`Unexpected Supabase request: ${method} ${url.pathname}${url.search}`);
}

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    const entry = {
        url,
        method: (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase(),
        headers,
    };
    requests.push(entry);
    return respond(entry);
};

const { handler } = await import('../server/functions/public-submissions.js');

test.after(() => {
    globalThis.fetch = originalFetch;
});

function makeEvent(queryStringParameters = {}, overrides = {}) {
    return {
        httpMethod: 'GET',
        headers: { origin: 'chrome-extension://example-tathabbut-id' },
        queryStringParameters,
        ...overrides,
    };
}

test('OPTIONS preflight allows any origin for public sharing', async () => {
    const res = await handler(makeEvent({}, { httpMethod: 'OPTIONS' }));
    assert.equal(res.statusCode, 204);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
    assert.match(res.headers['Access-Control-Allow-Methods'], /GET/);
});

test('non-GET/HEAD methods are rejected with 405', async () => {
    const res = await handler(makeEvent({}, { httpMethod: 'POST' }));
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
});

test('returns approved submissions via publishable key with open CORS and clean formatting', async () => {
    requests = [];
    respond = defaultResponder;

    const res = await handler(makeEvent());
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
    assert.match(res.headers['Cache-Control'], /s-maxage=300/);

    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.equal(body.source, 'أجر لا ينقطع');
    assert.equal(body.mode, 'latest');
    assert.equal(body.siteUrl, CANONICAL_SITE_URL);
    assert.equal(body.items.length, 2);

    assert.deepEqual(body.items[0], {
        id: 'sub-1',
        text: 'سبحان الله وبحمده',
        type: 'dhikr',
        typeLabel: 'ذكر',
        author: null,
        shareCount: 5,
        createdAt: '2026-11-22T10:00:00.000Z',
        url: `${CANONICAL_SITE_URL}/community.html?type=dhikr`,
    });

    // corrected_message takes precedence over raw message
    assert.equal(body.items[1].text, 'اللهم اغفر لي ولوالدي');
    assert.equal(body.items[1].typeLabel, 'دعاء');
    assert.equal(body.items[1].author, 'أحمد');

    // Verify all requests used the publishable key (respecting RLS)
    assert.ok(requests.length >= 2);
    for (const req of requests) {
        assert.equal(req.headers.get('apikey'), PUBLISHABLE_KEY);
        assert.match(req.url.searchParams.get('status') || '', /Approved/);
    }
});

test('enforces type filter, limit cap (max 50), and rejects invalid parameters', async () => {
    requests = [];
    respond = defaultResponder;

    const badType = await handler(makeEvent({ type: 'invalid_type' }));
    assert.equal(badType.statusCode, 400);

    const badSort = await handler(makeEvent({ sort: 'invalid_sort' }));
    assert.equal(badSort.statusCode, 400);

    const res = await handler(makeEvent({ type: 'dua', limit: '999', sort: 'most_shared' }));
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.pagination.limit, 50);
    assert.equal(body.mode, 'most_shared');

    const dataReq = requests.find((r) => r.method === 'GET');
    assert.equal(dataReq.url.searchParams.get('content_type'), 'eq.dua');
    assert.equal(dataReq.url.searchParams.get('order'), 'post_count.desc,created_at.desc');
});

test('supports random selection mode with short CDN cache', async () => {
    requests = [];
    respond = defaultResponder;

    const res = await handler(makeEvent({ sort: 'random', limit: '1' }));
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['Cache-Control'], /s-maxage=10/);

    const body = JSON.parse(res.body);
    assert.equal(body.mode, 'random');
    assert.equal(body.pagination.limit, 1);
    assert.ok(body.items.length >= 1);
});

test('supports daily feature mode (?daily=1)', async () => {
    requests = [];
    respond = ({ url, method }) => {
        const table = url.pathname.replace('/rest/v1/', '');
        if (table === 'daily_feature') {
            return json({ id: 1, date: '2026-12-01', submission_id: 'sub-2' });
        }
        if (table === 'submissions' && method === 'GET') {
            return json(VISIBLE_ROWS[1]);
        }
        return defaultResponder({ url, method });
    };

    const res = await handler(makeEvent({ daily: '1' }));
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['Cache-Control'], /s-maxage=1800/);

    const body = JSON.parse(res.body);
    assert.equal(body.mode, 'daily');
    assert.equal(body.date, '2026-12-01');
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].id, 'sub-2');
    assert.equal(body.items[0].text, 'اللهم اغفر لي ولوالدي');
    assert.equal(body.siteUrl, CANONICAL_SITE_URL);
    assert.equal(body.items[0].url, `${CANONICAL_SITE_URL}/community.html?type=dua`);
});

test('HEAD requests return empty body with 200 and headers', async () => {
    requests = [];
    respond = defaultResponder;

    const res = await handler(makeEvent({}, { httpMethod: 'HEAD' }));
    assert.equal(res.statusCode, 200);
    assert.equal(res.body, '');
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
});

test('returns empty items array gracefully when no visible rows exist', async () => {
    requests = [];
    respond = ({ method }) => {
        if (method === 'HEAD') {
            return empty({ headers: { 'content-range': '*/0' } });
        }
        return json([]);
    };

    const res = await handler(makeEvent());
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.deepEqual(body.items, []);
    assert.equal(body.pagination.total, 0);
});
