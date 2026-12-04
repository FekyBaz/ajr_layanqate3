import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_key';
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_key';
process.env.IP_HASH_SALT = 'test-salt';

const { handler } = await import('../server/functions/memory-interact.js');

const MEMORY_ID = '550e8400-e29b-41d4-a716-446655440000';

function makeEvent(body) {
    return {
        httpMethod: 'POST',
        headers: { origin: 'https://ajr-layanqate3.vercel.app' },
        body: JSON.stringify(body)
    };
}

test('khatmah_juz rejects invalid or out-of-range juz (0, 31, 1.5, abc)', async () => {
    for (const badJuz of [0, 31, 1.5, 'abc', null]) {
        const res = await handler(
            makeEvent({ memory_id: MEMORY_ID, interaction_type: 'khatmah_juz', juz: badJuz }),
            {}
        );
        assert.equal(res.statusCode, 400);
    }
});

test('khatmah_juz records a new juz and returns updated state', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, init) => {
        const body = JSON.parse(init?.body || '{}');
        assert.equal(body.p_memory_id, MEMORY_ID);
        assert.equal(body.p_juz, 5);
        return new Response(
            JSON.stringify({
                success: true,
                already_completed: false,
                completed_juzs: [5],
                completed_count: 0,
                khatmah_finished: false
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    };

    try {
        const res = await handler(
            makeEvent({ memory_id: MEMORY_ID, interaction_type: 'khatmah_juz', juz: 5 }),
            {}
        );
        assert.equal(res.statusCode, 200);
        const data = JSON.parse(res.body);
        assert.equal(data.success, true);
        assert.deepEqual(data.completed_juzs, [5]);
        assert.equal(data.khatmah_finished, false);
    } finally {
        globalThis.fetch = origFetch;
    }
});

test('khatmah_juz handles already_completed juz without duplicating', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
        new Response(
            JSON.stringify({
                success: true,
                already_completed: true,
                completed_juzs: [5],
                completed_count: 0,
                khatmah_finished: false
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

    try {
        const res = await handler(
            makeEvent({ memory_id: MEMORY_ID, interaction_type: 'khatmah_juz', juz: 5 }),
            {}
        );
        assert.equal(res.statusCode, 200);
        const data = JSON.parse(res.body);
        assert.equal(data.already_completed, true);
        assert.deepEqual(data.completed_juzs, [5]);
    } finally {
        globalThis.fetch = origFetch;
    }
});

test('khatmah_juz finishes khatmah at 30th juz and resets completed_juzs', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
        new Response(
            JSON.stringify({
                success: true,
                already_completed: false,
                completed_juzs: [],
                completed_count: 1,
                khatmah_finished: true
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

    try {
        const res = await handler(
            makeEvent({ memory_id: MEMORY_ID, interaction_type: 'khatmah_juz', juz: 30 }),
            {}
        );
        assert.equal(res.statusCode, 200);
        const data = JSON.parse(res.body);
        assert.equal(data.khatmah_finished, true);
        assert.equal(data.completed_count, 1);
        assert.deepEqual(data.completed_juzs, []);
    } finally {
        globalThis.fetch = origFetch;
    }
});
