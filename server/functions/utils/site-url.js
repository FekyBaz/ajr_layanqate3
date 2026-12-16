export const CANONICAL_SITE_URL = 'https://ajr-layanqate3.vercel.app';

// Only the production Vercel origin is canonical. In particular, the old
// Netlify host redirects here and must not be emitted in new public links.
const TRUSTED_SITE_ORIGINS = new Set([CANONICAL_SITE_URL]);

export function getSiteBaseUrl(frontendUrl = '') {
    const raw = String(frontendUrl || '').trim();
    if (!raw) return CANONICAL_SITE_URL;

    try {
        const candidate = new URL(raw.includes('://') ? raw : `https://${raw}`);
        if (candidate.protocol === 'https:' && TRUSTED_SITE_ORIGINS.has(candidate.origin)) {
            return candidate.origin;
        }
    } catch {
        // Invalid or stale configuration falls back to the canonical production origin.
    }

    return CANONICAL_SITE_URL;
}

export function buildSiteUrl(path, frontendUrl = '') {
    const base = getSiteBaseUrl(frontendUrl);
    const relativePath = String(path || '').trim().replace(/^\/+/, '');
    return relativePath ? `${base}/${relativePath}` : base;
}
