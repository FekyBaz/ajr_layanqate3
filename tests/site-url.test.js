import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSiteUrl, CANONICAL_SITE_URL, getSiteBaseUrl } from '../server/functions/utils/site-url.js';

test('honors the known canonical project origin', () => {
    assert.equal(getSiteBaseUrl(CANONICAL_SITE_URL), CANONICAL_SITE_URL);
    assert.equal(getSiteBaseUrl(`${CANONICAL_SITE_URL}/community.html`), CANONICAL_SITE_URL);
});

test('generated share links stay canonical for stale and unset FRONTEND_URL', () => {
    const cases = [
        ['stale Netlify host', 'https://ajr-layanqate3.netlify.app'],
        ['unset FRONTEND_URL', ''],
    ];

    for (const [label, frontendUrl] of cases) {
        assert.equal(getSiteBaseUrl(frontendUrl), CANONICAL_SITE_URL, label);
        assert.equal(
            buildSiteUrl('/community.html?type=dua', frontendUrl),
            `${CANONICAL_SITE_URL}/community.html?type=dua`,
            label,
        );
    }
});

test('unknown or insecure configured origins are not emitted as links', () => {
    assert.equal(getSiteBaseUrl('https://attacker.invalid'), CANONICAL_SITE_URL);
    assert.equal(getSiteBaseUrl('http://ajr-layanqate3.vercel.app'), CANONICAL_SITE_URL);
});
