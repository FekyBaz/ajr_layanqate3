import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { submissionRotationQuery } from '../scripts/social-auto-publish.mjs';

function recordingQuery() {
    const calls = [];
    const builder = {
        calls,
        eq: (...args) => {
            calls.push(['eq', ...args]);
            return builder;
        },
        neq: (...args) => {
            calls.push(['neq', ...args]);
            return builder;
        },
        order: (...args) => {
            calls.push(['order', ...args]);
            return builder;
        },
        limit: (...args) => {
            calls.push(['limit', ...args]);
            return builder;
        }
    };
    return builder;
}

test('the rotation orders by the publisher counters, never by post_count', () => {
    const query = recordingQuery();
    const returned = submissionRotationQuery(query);

    assert.equal(returned, query, 'the same query builder must come back');
    assert.deepEqual(query.calls, [
        ['eq', 'status', 'Approved'],
        ['order', 'social_post_count', { ascending: true }],
        ['order', 'last_social_posted_at', { ascending: true, nullsFirst: true }],
        ['order', 'created_at', { ascending: true }],
        ['limit', 1]
    ]);
    assert.equal(JSON.stringify(query.calls).includes('"post_count"'), false);
});

test('a content type to avoid is excluded only when one is given', () => {
    const withExclusion = recordingQuery();
    submissionRotationQuery(withExclusion, 'ayah');
    assert.deepEqual(withExclusion.calls[1], ['neq', 'content_type', 'ayah']);

    const withoutExclusion = recordingQuery();
    submissionRotationQuery(withoutExclusion, null);
    assert.equal(withoutExclusion.calls.some(([method]) => method === 'neq'), false);
});

test('the rotation reads the publisher counters, not the share counter', async () => {
    const src = await fs.readFile(path.resolve(process.cwd(), 'scripts/social-auto-publish.mjs'), 'utf8');
    const selectLine = src.split(/\r?\n/).find((line) => line.includes('SUBMISSION_COLUMNS ='));
    assert.ok(selectLine, 'expected a SUBMISSION_COLUMNS constant');
    assert.match(selectLine, /social_post_count/);
    assert.match(selectLine, /last_social_posted_at/);
    assert.equal(/\bpost_count\b(?!_)/.test(selectLine.replace('social_post_count', '')), false);
});

test('the publisher no longer increments the community share counter', async () => {
    const src = await fs.readFile(path.resolve(process.cwd(), 'scripts/social-auto-publish.mjs'), 'utf8');
    assert.equal(/rpc\('increment_post_count'/.test(src), false, 'shares and social posts must stay separate');
    assert.match(src, /rpc\('increment_social_post_count'/);
});
