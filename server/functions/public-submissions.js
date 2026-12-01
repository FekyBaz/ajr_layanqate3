import { supabasePublic, VISIBLE_STATUSES, VALID_CONTENT_TYPES, logger } from './utils/shared.js';
import { getDailyFeatureWithSubmission } from './utils/daily-feature.js';
import { config } from './utils/config.js';

const VALID_TYPES = ['all', ...VALID_CONTENT_TYPES];
const VALID_SORT = ['latest', 'most_shared', 'random'];
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const TYPE_LABELS = Object.freeze({
    dhikr: 'ذكر',
    dua: 'دعاء',
    ayah: 'آية قرآنية',
    hadith: 'حديث نبوي',
    benefit: 'فائدة',
});

const PUBLIC_BASE_HEADERS = Object.freeze({
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
});

const CACHE_POLICIES = Object.freeze({
    standard: 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
    daily: 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600',
    random: 'public, max-age=0, s-maxage=10, stale-while-revalidate=30',
});

function getSiteBaseUrl() {
    const raw = String(config.frontendUrl || 'https://ajr-layanqate3.vercel.app').trim();
    return raw.replace(/\/+$/, '') || 'https://ajr-layanqate3.vercel.app';
}

function parsePositiveInt(value, fallback) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return fallback;
    }
    return parsed;
}

function parseBooleanFlag(value) {
    if (typeof value !== 'string') return false;
    const normalized = value.trim().toLowerCase();
    return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function publicSuccess(data, cacheControl, isHead = false) {
    return {
        statusCode: 200,
        headers: {
            ...PUBLIC_BASE_HEADERS,
            'Cache-Control': cacheControl,
        },
        body: isHead
            ? ''
            : JSON.stringify({
                success: true,
                timestamp: new Date().toISOString(),
                ...data,
            }),
    };
}

function publicError(statusCode, message, errorCode) {
    return {
        statusCode,
        headers: {
            ...PUBLIC_BASE_HEADERS,
            'Cache-Control': 'no-store',
        },
        body: JSON.stringify({
            success: false,
            message,
            error_code: errorCode,
        }),
    };
}

function formatPublicItem(row, siteUrl) {
    if (!row) return null;
    const text = String(row.corrected_message || row.message || '').trim();
    const type = VALID_CONTENT_TYPES.includes(row.content_type) ? row.content_type : 'dhikr';

    return {
        id: row.id,
        text,
        type,
        typeLabel: TYPE_LABELS[type] || 'ذكر',
        author: row.author_name || null,
        shareCount: Number(row.post_count) || 0,
        createdAt: row.created_at,
        url: `${siteUrl}/community.html?type=${encodeURIComponent(type)}`,
    };
}

function shuffleInPlace(array) {
    for (let i = array.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

export async function handler(event) {
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 204,
            headers: PUBLIC_BASE_HEADERS,
            body: '',
        };
    }

    if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') {
        return publicError(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
    }

    const isHead = event.httpMethod === 'HEAD';

    try {
        const params = new URLSearchParams(event.queryStringParameters || {});
        const contentType = (params.get('type') || 'all').trim().toLowerCase();
        const sortBy = (params.get('sort') || 'latest').trim().toLowerCase();
        const isDaily = parseBooleanFlag(params.get('daily') || '');
        const requestedPage = parsePositiveInt(params.get('page'), 1);
        const requestedLimit = parsePositiveInt(params.get('limit'), DEFAULT_LIMIT);
        const limit = Math.min(requestedLimit, MAX_LIMIT);
        const siteUrl = getSiteBaseUrl();

        if (!VALID_TYPES.includes(contentType)) {
            return publicError(400, 'Invalid content type filter', 'VALIDATION_ERROR');
        }

        if (!VALID_SORT.includes(sortBy)) {
            return publicError(400, 'Invalid sorting option', 'VALIDATION_ERROR');
        }

        if (isDaily) {
            const dailyFeature = await getDailyFeatureWithSubmission();
            const item = formatPublicItem(dailyFeature?.submission, siteUrl);

            return publicSuccess(
                {
                    source: 'أجر لا ينقطع',
                    siteUrl,
                    mode: 'daily',
                    date: dailyFeature?.feature?.date || new Date().toISOString().slice(0, 10),
                    items: item ? [item] : [],
                    pagination: {
                        page: 1,
                        limit: 1,
                        total: item ? 1 : 0,
                        totalPages: 1,
                    },
                },
                CACHE_POLICIES.daily,
                isHead,
            );
        }

        // Count visible rows (estimated count prevents full-table scan DoS)
        let countQuery = supabasePublic
            .from('submissions')
            .select('id', { count: 'estimated', head: true })
            .in('status', VISIBLE_STATUSES);

        if (contentType !== 'all') {
            countQuery = countQuery.eq('content_type', contentType);
        }

        const { count, error: countError } = await countQuery;
        if (countError) {
            logger.error('[public-submissions] count error:', countError.message);
            return publicError(500, 'Unable to fetch approved submissions', 'SERVER_ERROR');
        }

        const total = count || 0;

        if (total === 0) {
            return publicSuccess(
                {
                    source: 'أجر لا ينقطع',
                    siteUrl,
                    mode: sortBy,
                    items: [],
                    pagination: {
                        page: 1,
                        limit,
                        total: 0,
                        totalPages: 1,
                    },
                },
                sortBy === 'random' ? CACHE_POLICIES.random : CACHE_POLICIES.standard,
                isHead,
            );
        }

        const totalPages = Math.ceil(total / limit);
        let page = Math.min(requestedPage, totalPages);
        let from = (page - 1) * limit;
        let to = from + limit - 1;

        if (sortBy === 'random') {
            page = 1;
            const maxStart = Math.max(0, total - limit);
            from = maxStart > 0 ? Math.floor(Math.random() * (maxStart + 1)) : 0;
            to = from + limit - 1;
        }

        let dataQuery = supabasePublic
            .from('submissions')
            .select('id,message,corrected_message,author_name,content_type,created_at,post_count')
            .in('status', VISIBLE_STATUSES);

        if (contentType !== 'all') {
            dataQuery = dataQuery.eq('content_type', contentType);
        }

        if (sortBy === 'most_shared') {
            dataQuery = dataQuery.order('post_count', { ascending: false }).order('created_at', { ascending: false });
        } else if (sortBy === 'random') {
            dataQuery = dataQuery.order('created_at', { ascending: true });
        } else {
            dataQuery = dataQuery.order('created_at', { ascending: false });
        }

        const { data, error: fetchError } = await dataQuery.range(from, to);

        if (fetchError) {
            logger.error('[public-submissions] fetch error:', fetchError.message);
            return publicError(500, 'Unable to fetch approved submissions', 'SERVER_ERROR');
        }

        const rows = Array.isArray(data) ? [...data] : [];
        if (sortBy === 'random' && rows.length > 1) {
            shuffleInPlace(rows);
        }

        const items = rows.map((row) => formatPublicItem(row, siteUrl)).filter(Boolean);
        const cacheControl = sortBy === 'random' ? CACHE_POLICIES.random : CACHE_POLICIES.standard;

        return publicSuccess(
            {
                source: 'أجر لا ينقطع',
                siteUrl,
                mode: sortBy,
                items,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages,
                },
            },
            cacheControl,
            isHead,
        );
    } catch (err) {
        logger.error('[public-submissions] unexpected error:', err.message);
        return publicError(500, 'Unexpected server error', 'SERVER_ERROR');
    }
}
