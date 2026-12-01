import test from 'node:test';
import assert from 'node:assert/strict';

const TEST_ORIGIN = 'https://ajr.test';
const PUBLISHABLE_KEY = 'sb_publishable_test_publishable_key';
const SECRET_KEY = 'sb_secret_test_secret_key';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SECRET_KEY = SECRET_KEY;
process.env.SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
process.env.ADMIN_API_KEY = ['test', 'admin', 'key'].join('-');
process.env.IP_SALT = 'a'.repeat(32);
process.env.FRONTEND_URL = TEST_ORIGIN;
process.env.ALLOWED_ORIGINS = TEST_ORIGIN;
process.env.LOG_LEVEL = 'error';

const VALID_UUID_1 = '11111111-1111-4111-8111-111111111111';
const VALID_UUID_2 = '22222222-2222-4222-8222-222222222222';

let requests = [];
let respond = defaultResponder;

function json(data, { status = 200, headers = {} } = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
    });
}

function empty({ status = 200, headers = {} } = {}) {
    return new Response(null, { status, headers });
}

function defaultResponder({ url, method }) {
    if (url.pathname === '/rest/v1/rate_limits') {
        if (method === 'HEAD') {
            return empty({ headers: { 'content-range': '0-0/0' } });
        }
        return json([], { status: 201 });
    }

    if (url.pathname === '/rest/v1/rpc/increment_extension_views_batch') {
        return json(2);
    }

    throw new Error(`Unexpected Supabase request: ${method} ${url.pathname}${url.search}`);
}

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    let bodyText = null;
    if (typeof init.body === 'string') {
        bodyText = init.body;
    } else if (input instanceof Request) {
        bodyText = await input.clone().text();
    }

    const entry = {
        url,
        method: (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase(),
        headers,
        bodyText,
    };
    requests.push(entry);
    return respond(entry);
};

const { handler } = await import('../server/functions/public-views.js');

test.after(() => {
    globalThis.fetch = originalFetch;
});

function makeEvent(body, overrides = {}) {
    return {
        httpMethod: 'POST',
        headers: {
            origin: 'chrome-extension://example-tathabbut-id',
            'x-forwarded-for': '203.0.113.10',
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
        ...overrides,
    };
}

test('OPTIONS preflight returns 204 with open CORS and cross-origin CORP', async () => {
    const res = await handler(makeEvent('', { httpMethod: 'OPTIONS' }));
    assert.equal(res.statusCode, 204);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
    assert.equal(res.headers['Cross-Origin-Resource-Policy'], 'cross-origin');
    assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('non-POST methods are rejected with 405', async () => {
    const res = await handler(makeEvent('', { httpMethod: 'GET' }));
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
});

test('rejects invalid payloads, oversized bodies, invalid UUIDs, out-of-range counts, and excess totals with 400', async () => {
    requests = [];
    respond = defaultResponder;

    const oversized = JSON.stringify({ views: { [VALID_UUID_1]: 1 }, padding: 'x'.repeat(9000) });
    assert.equal((await handler(makeEvent(oversized))).statusCode, 400);
    assert.equal((await handler(makeEvent('{not-json'))).statusCode, 400);
    assert.equal((await handler(makeEvent({ views: [] }))).statusCode, 400);
    assert.equal((await handler(makeEvent({ views: {} }))).statusCode, 400);
    assert.equal((await handler(makeEvent({ views: { 'not-a-uuid': 1 } }))).statusCode, 400);
    assert.equal((await handler(makeEvent({ views: { [VALID_UUID_1]: 0 } }))).statusCode, 400);
    assert.equal((await handler(makeEvent({ views: { [VALID_UUID_1]: 26 } }))).statusCode, 400);
    assert.equal((await handler(makeEvent({ views: { [VALID_UUID_1]: 1.5 } }))).statusCode, 400);

    // More than 50 keys
    const tooManyKeys = {};
    for (let i = 0; i < 51; i += 1) {
        tooManyKeys[`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`] = 1;
    }
    assert.equal((await handler(makeEvent({ views: tooManyKeys }))).statusCode, 400);

    // Total > 100
    const excessTotal = {
        '00000000-0000-4000-8000-000000000001': 25,
        '00000000-0000-4000-8000-000000000002': 25,
        '00000000-0000-4000-8000-000000000003': 25,
        '00000000-0000-4000-8000-000000000004': 25,
        '00000000-0000-4000-8000-000000000005': 1,
    };
    assert.equal((await handler(makeEvent({ views: excessTotal }))).statusCode, 400);

    // Validation must short-circuit before hitting Supabase
    assert.equal(requests.length, 0);
});

test('increments extension_views atomically via service-role RPC and returns updated count', async () => {
    requests = [];
    respond = defaultResponder;

    const res = await handler(makeEvent({
        views: {
            [VALID_UUID_1.toUpperCase()]: 3,
            [VALID_UUID_2]: 2,
        },
    }));

    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
    assert.equal(res.headers['Cross-Origin-Resource-Policy'], 'cross-origin');
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.deepEqual(JSON.parse(res.body), { ok: true, updated: 2 });

    const rpcReq = requests.find((r) => r.url.pathname.endsWith('/rpc/increment_extension_views_batch'));
    assert.ok(rpcReq);
    assert.equal(rpcReq.headers.get('apikey'), SECRET_KEY);
    assert.deepEqual(JSON.parse(rpcReq.bodyText), {
        p_counts: {
            [VALID_UUID_1]: 3,
            [VALID_UUID_2]: 2,
        },
    });
});

test('returns 429 when rate limit is exceeded', async () => {
    requests = [];
    respond = ({ url, method }) => {
        if (url.pathname === '/rest/v1/rate_limits' && method === 'HEAD') {
            return empty({ headers: { 'content-range': '0-47/48' } });
        }
        return defaultResponder({ url, method });
    };

    const res = await handler(makeEvent({ views: { [VALID_UUID_1]: 1 } }));
    assert.equal(res.statusCode, 429);
    assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
    assert.equal(requests.some((r) => r.url.pathname.includes('increment_extension_views_batch')), false);
});

test('returns 500 without leaking internal details if RPC fails', async () => {
    requests = [];
    respond = ({ url, method }) => {
        if (url.pathname.endsWith('/rpc/increment_extension_views_batch')) {
            return json({ message: 'internal postgres failure' }, { status: 500 });
        }
        return defaultResponder({ url, method });
    };

    const res = await handler(makeEvent({ views: { [VALID_UUID_1]: 1 } }));
    assert.equal(res.statusCode, 500);
    const body = JSON.parse(res.body);
    assert.equal(body.ok, false);
    assert.doesNotMatch(body.error, /postgres/i);
});
