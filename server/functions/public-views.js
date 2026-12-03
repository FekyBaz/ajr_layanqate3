import {
    supabaseAdmin,
    isUuid,
    getClientIP,
    checkRateLimit,
    recordRequest,
    HOT_ENDPOINT_RATE_LIMITS,
    logger,
} from './utils/shared.js';

const MAX_BODY_BYTES = 8 * 1024;
const MAX_KEYS_PER_BATCH = 50;
const MAX_DELTA_PER_KEY = 25;
const MAX_TOTAL_DELTA_PER_BATCH = 100;

const PUBLIC_VIEWS_HEADERS = Object.freeze({
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
});

function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: PUBLIC_VIEWS_HEADERS,
        body: body === '' ? '' : JSON.stringify(body),
    };
}

function validateViewsPayload(rawBody) {
    if (typeof rawBody !== 'string' || Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
        return { error: 'Invalid request payload' };
    }

    let parsed;
    try {
        parsed = JSON.parse(rawBody || '{}');
    } catch {
        return { error: 'Invalid JSON payload' };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { error: 'Invalid request payload' };
    }

    const rawViews = parsed.views;
    if (!rawViews || typeof rawViews !== 'object' || Array.isArray(rawViews)) {
        return { error: 'Invalid views object' };
    }

    const entries = Object.entries(rawViews);
    if (entries.length < 1 || entries.length > MAX_KEYS_PER_BATCH) {
        return { error: 'Invalid views batch size' };
    }

    const validatedViews = Object.create(null);
    let totalDelta = 0;

    for (const [rawKey, rawValue] of entries) {
        const key = typeof rawKey === 'string' ? rawKey.trim().toLowerCase() : '';
        if (!isUuid(key)) {
            return { error: 'Invalid submission identifier' };
        }

        if (typeof rawValue !== 'number' || !Number.isInteger(rawValue) || rawValue < 1 || rawValue > MAX_DELTA_PER_KEY) {
            return { error: 'Invalid view count value' };
        }

        totalDelta += rawValue;
        if (totalDelta > MAX_TOTAL_DELTA_PER_BATCH) {
            return { error: 'Batch total exceeds allowed limit' };
        }

        validatedViews[key] = (validatedViews[key] || 0) + rawValue;
    }

    return { views: Object.assign({}, validatedViews) };
}

export async function handler(event) {
    if (event.httpMethod === 'OPTIONS') {
        return jsonResponse(204, '');
    }

    if (event.httpMethod !== 'POST') {
        return jsonResponse(405, { ok: false, error: 'Method not allowed' });
    }

    try {
        const validation = validateViewsPayload(event.body ?? '');
        if (validation.error) {
            return jsonResponse(400, { ok: false, error: validation.error });
        }

        const clientIP = getClientIP(event);
        const allowed = await checkRateLimit(clientIP, 'public_views', HOT_ENDPOINT_RATE_LIMITS.public_views);
        if (!allowed) {
            return jsonResponse(429, { ok: false, error: 'Rate limit exceeded' });
        }

        await recordRequest(clientIP, 'public_views');

        const { data, error: rpcError } = await supabaseAdmin.rpc('increment_extension_views_batch', {
            p_counts: validation.views,
        });

        if (rpcError) {
            logger.error('[public-views] RPC error:', rpcError.message);
            return jsonResponse(500, { ok: false, error: 'Unable to update view counts' });
        }

        const updated = typeof data === 'number' && Number.isFinite(data) ? data : 0;
        return jsonResponse(200, { ok: true, updated });
    } catch (err) {
        logger.error('[public-views] unexpected error:', err.message);
        return jsonResponse(500, { ok: false, error: 'Unexpected server error' });
    }
}
