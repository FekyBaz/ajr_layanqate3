import test from 'node:test';
import assert from 'node:assert/strict';

const TEST_ORIGIN = 'https://ajr.test';
const PUBLISHABLE_KEY = 'sb_publishable_test_publishable_key';
const SECRET_KEY = 'sb_secret_test_secret_key';
const ADMIN_KEY = ['test', 'admin', 'key'].join('-');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SECRET_KEY = SECRET_KEY;
process.env.SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
process.env.ADMIN_API_KEY = ADMIN_KEY;
process.env.IP_SALT = 'a'.repeat(32);
process.env.FRONTEND_URL = TEST_ORIGIN;
process.env.ALLOWED_ORIGINS = TEST_ORIGIN;
process.env.LOG_LEVEL = 'error';

const SUBMISSION_ID = '11111111-1111-4111-8111-111111111111';
const CORRECTION_ID = '22222222-2222-4222-8222-222222222222';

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

    if (url.pathname === '/rest/v1/submissions' && method === 'GET') {
        return json({
            id: SUBMISSION_ID,
            message: 'سبحان اللة وبحمده',
            corrected_message: null,
            status: 'Approved',
        });
    }

    if (url.pathname === '/rest/v1/submission_corrections') {
        if (method === 'POST') {
            return json({
                id: CORRECTION_ID,
                submission_id: SUBMISSION_ID,
                status: 'Pending',
                created_at: '2026-12-03T10:00:00.000Z',
            }, { status: 201 });
        }
        if (method === 'GET') {
            return json([{
                id: CORRECTION_ID,
                submission_id: SUBMISSION_ID,
                original_message: 'سبحان اللة وبحمده',
                suggested_message: 'سبحان الله وبحمده',
                source_reference: 'صحيح البخاري (6405)',
                notes: 'تصحيح همزة الجلالة',
                status: 'Pending',
                created_at: '2026-12-03T10:00:00.000Z',
                submissions: {
                    id: SUBMISSION_ID,
                    message: 'سبحان اللة وبحمده',
                    corrected_message: null,
                    content_type: 'dhikr',
                    author_name: null,
                },
            }]);
        }
        if (method === 'PATCH') {
            return json({
                id: CORRECTION_ID,
                submission_id: SUBMISSION_ID,
                status: 'Rejected',
            });
        }
    }

    if (url.pathname === '/rest/v1/rpc/approve_submission_correction') {
        return json({
            success: true,
            submission_id: SUBMISSION_ID,
            corrected_message: 'سبحان الله وبحمده',
        });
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

const { handler: suggestHandler } = await import('../server/functions/suggest-correction.js');
const { handler: listAdminHandler } = await import('../server/functions/admin-submission-corrections.js');
const { handler: reviewAdminHandler } = await import('../server/functions/admin-review-submission-correction.js');

test.after(() => {
    globalThis.fetch = originalFetch;
});

function makePublicEvent(body, overrides = {}) {
    return {
        httpMethod: 'POST',
        headers: {
            origin: TEST_ORIGIN,
            'x-forwarded-for': '203.0.113.20',
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
        ...overrides,
    };
}

function makeAdminEvent(body = null, overrides = {}) {
    return {
        httpMethod: body ? 'POST' : 'GET',
        headers: {
            origin: TEST_ORIGIN,
            'x-admin-key': ADMIN_KEY,
            'x-forwarded-for': '203.0.113.21',
        },
        body: body ? JSON.stringify(body) : null,
        ...overrides,
    };
}

test('suggest-correction rejects missing source_reference, empty message, invalid UUID, and unchanged text', async () => {
    requests = [];
    respond = defaultResponder;

    const badUuid = await suggestHandler(makePublicEvent({
        submission_id: 'not-a-uuid',
        suggested_message: 'سبحان الله وبحمده',
        source_reference: 'صحيح البخاري',
    }));
    assert.equal(badUuid.statusCode, 400);

    const missingSource = await suggestHandler(makePublicEvent({
        submission_id: SUBMISSION_ID,
        suggested_message: 'سبحان الله وبحمده',
        source_reference: '',
    }));
    assert.equal(missingSource.statusCode, 400);

    const emptyMessage = await suggestHandler(makePublicEvent({
        submission_id: SUBMISSION_ID,
        suggested_message: '  ',
        source_reference: 'صحيح البخاري',
    }));
    assert.equal(emptyMessage.statusCode, 400);

    const unchanged = await suggestHandler(makePublicEvent({
        submission_id: SUBMISSION_ID,
        suggested_message: 'سبحان اللة وبحمده',
        source_reference: 'صحيح البخاري (6405)',
    }));
    assert.equal(unchanged.statusCode, 400);
});

test('suggest-correction rejects non-Approved or missing target submission with 404', async () => {
    requests = [];
    respond = ({ url, method }) => {
        if (url.pathname === '/rest/v1/submissions' && method === 'GET') {
            return json({
                id: SUBMISSION_ID,
                message: 'نص معلق',
                corrected_message: null,
                status: 'Pending',
            });
        }
        return defaultResponder({ url, method });
    };

    const pendingTarget = await suggestHandler(makePublicEvent({
        submission_id: SUBMISSION_ID,
        suggested_message: 'نص مصحح مقترح',
        source_reference: 'صحيح مسلم',
    }));
    assert.equal(pendingTarget.statusCode, 404);
});

test('suggest-correction enforces rate limiting (429)', async () => {
    requests = [];
    respond = ({ url, method }) => {
        if (url.pathname === '/rest/v1/rate_limits' && method === 'HEAD') {
            return empty({ headers: { 'content-range': '0-14/15' } });
        }
        return defaultResponder({ url, method });
    };

    const res = await suggestHandler(makePublicEvent({
        submission_id: SUBMISSION_ID,
        suggested_message: 'سبحان الله وبحمده',
        source_reference: 'صحيح البخاري (6405)',
    }));
    assert.equal(res.statusCode, 429);
});

test('suggest-correction inserts Pending suggestion without modifying submissions', async () => {
    requests = [];
    respond = defaultResponder;

    const res = await suggestHandler(makePublicEvent({
        submission_id: SUBMISSION_ID,
        suggested_message: 'سبحان الله وبحمده',
        source_reference: 'صحيح البخاري (6405)',
        notes: 'تصحيح همزة الجلالة',
    }));
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.equal(body.correction.status, 'Pending');

    // Ensure no PATCH/UPDATE was sent to submissions
    assert.equal(requests.some((r) => r.url.pathname === '/rest/v1/submissions' && r.method !== 'GET'), false);
});

test('admin endpoints reject unauthorized access (401)', async () => {
    requests = [];
    respond = defaultResponder;

    const listUnauth = await listAdminHandler({
        httpMethod: 'GET',
        headers: { origin: TEST_ORIGIN, 'x-forwarded-for': '203.0.113.22' },
    });
    assert.equal(listUnauth.statusCode, 401);

    const reviewUnauth = await reviewAdminHandler({
        httpMethod: 'POST',
        headers: { origin: TEST_ORIGIN, 'x-forwarded-for': '203.0.113.22' },
        body: JSON.stringify({ id: CORRECTION_ID, action: 'approve' }),
    });
    assert.equal(reviewUnauth.statusCode, 401);
});

test('admin can list, approve via atomic RPC, and reject correction suggestions', async () => {
    requests = [];
    respond = defaultResponder;

    const listRes = await listAdminHandler(makeAdminEvent());
    assert.equal(listRes.statusCode, 200);
    assert.equal(JSON.parse(listRes.body).data.length, 1);

    const approveRes = await reviewAdminHandler(makeAdminEvent({
        id: CORRECTION_ID,
        action: 'approve',
        final_message: 'سبحان الله وبحمده',
    }));
    assert.equal(approveRes.statusCode, 200);
    const approveBody = JSON.parse(approveRes.body);
    assert.equal(approveBody.corrected_message, 'سبحان الله وبحمده');

    const rpcReq = requests.find((r) => r.url.pathname.endsWith('/rpc/approve_submission_correction'));
    assert.ok(rpcReq);
    assert.deepEqual(JSON.parse(rpcReq.bodyText), {
        p_correction_id: CORRECTION_ID,
        p_final_message: 'سبحان الله وبحمده',
    });

    const rejectRes = await reviewAdminHandler(makeAdminEvent({
        id: CORRECTION_ID,
        action: 'reject',
    }));
    assert.equal(rejectRes.statusCode, 200);
    assert.equal(JSON.parse(rejectRes.body).correction.status, 'Rejected');
});
