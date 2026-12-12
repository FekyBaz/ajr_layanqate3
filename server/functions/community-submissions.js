import { supabasePublic, supabaseAdmin, error, success, handleOptions, VISIBLE_STATUSES, logger } from './utils/shared.js';
import { getOrCreateGoal } from './utils/community-goal.js';
import { getDailyFeatureWithSubmission } from './utils/daily-feature.js';
import { createStatsReconciler, mapStatsRow, mapRefreshResult } from './utils/community-stats.js';

const VALID_TYPES = ['all', 'dhikr', 'dua', 'ayah', 'hadith', 'benefit'];
const VALID_SORT = ['latest', 'most_shared'];
const VALID_REF_SOURCES = ['instagram', 'facebook', 'direct', 'telegram', 'whatsapp_share', 'telegram_share', 'x_share'];
const DEFAULT_PAGE_SIZE = 11;
const HOMEPAGE_PREVIEW_SIZE = 3;
const MAX_PAGE_SIZE = 20;
const VALID_SURFACES = ['community', 'homepage_preview'];
const RESPONSE_CACHE_CONTROL = 'public, max-age=45, s-maxage=45, stale-while-revalidate=60';
const COMMUNITY_CACHE_CONTROL = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';

function parsePositiveInt(value, fallback) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return fallback;
    }

    return parsed;
}

function sanitizeRefSource(value) {
    if (typeof value !== 'string') return 'direct';
    const normalized = value.trim().toLowerCase();
    return VALID_REF_SOURCES.includes(normalized) ? normalized : 'direct';
}

// The stats cache is reconciled lazily on read: a stale cache is refreshed
// through the existing service-role RPC, then served from the table. Public
// reads still go through the publishable client so RLS remains the boundary.
const statsReconciler = createStatsReconciler({
    readCached: async () => {
        const { data, error: statsError } = await supabasePublic
            .from('community_stats')
            .select('total_approved,total_post_count,average_post_count,updated_at')
            .eq('id', 1)
            .maybeSingle();

        if (statsError) {
            throw statsError;
        }

        return mapStatsRow(data);
    },
    refresh: async () => {
        // Service-role only: refresh_community_stats is revoked from anon
        // (migrations 012 and 015) and must never be exposed to public reads.
        const { data, error: rpcError } = await supabaseAdmin.rpc('refresh_community_stats');

        if (rpcError) {
            throw rpcError;
        }

        return mapRefreshResult(data);
    },
    logger,
});

/** Test-only hook for resetting the in-process refresh state. */
export function __resetStatsReconcilerForTests() {
    statsReconciler.reset();
}

async function getNewVisibleTodayCount() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { count, error: todayError } = await supabasePublic
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .in('status', VISIBLE_STATUSES)
        .gte('created_at', startOfDay.toISOString());

    if (todayError) {
        throw todayError;
    }

    return count || 0;
}

export async function handler(event) {
    const origin = event.headers.origin || event.headers.Origin;

    if (event.httpMethod === 'OPTIONS') {
        return handleOptions(origin);
    }

    if (event.httpMethod !== 'GET') {
        return error(405, 'Method not allowed', origin);
    }

    try {
        const params = new URLSearchParams(event.queryStringParameters || {});
        const requestedPage = parsePositiveInt(params.get('page'), 1);
        const contentType = (params.get('type') || 'all').toLowerCase();
        const sortBy = (params.get('sort') || 'latest').toLowerCase();
        const surface = (params.get('surface') || 'community').toLowerCase();
        const requestedLimit = parsePositiveInt(params.get('limit'), DEFAULT_PAGE_SIZE);
        const cappedLimit = Math.min(requestedLimit, MAX_PAGE_SIZE);
        const limit = surface === 'homepage_preview' ? Math.min(cappedLimit, HOMEPAGE_PREVIEW_SIZE) : cappedLimit;
        const refSource = sanitizeRefSource(event.headers['x-ref-source'] || event.headers['X-Ref-Source'] || 'direct');

        if (!VALID_TYPES.includes(contentType)) {
            return error(400, 'Invalid content type filter', origin);
        }

        if (!VALID_SORT.includes(sortBy)) {
            return error(400, 'Invalid sorting option', origin);
        }

        if (!VALID_SURFACES.includes(surface)) {
            return error(400, 'Invalid surface', origin);
        }

        logger.info('[community-submissions] request meta', {
            refSource,
            surface,
            requestedPage,
            requestedLimit,
            enforcedLimit: limit,
            contentType,
            sortBy,
        });

        // Count query — uses estimated count for large tables to prevent DoS via full-table scans
        let countQuery = supabasePublic
            .from('submissions')
            .select('id', { count: 'estimated', head: true })
            .in('status', VISIBLE_STATUSES);

        if (contentType !== 'all') {
            countQuery = countQuery.eq('content_type', contentType);
        }

        const { count, error: countError } = await countQuery;

        if (countError) {
            logger.error('Community submissions count error:', countError.message);
            return error(500, 'تعذر تحميل المشاركات المعتمدة', origin);
        }

        const total = count || 0;
        logger.info('[community-submissions] visible count:', total);
        const totalPages = total === 0 ? 1 : Math.ceil(total / limit);
        const page = Math.min(requestedPage, totalPages);
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        if (requestedPage > totalPages) {
            logger.warn('[community-submissions] overflow page corrected', {
                requestedPage,
                correctedPage: page,
                totalPages,
            });
        }

        // Data query — uses public client (respects RLS)
        let baseQuery = supabasePublic
            .from('submissions')
            .select('id,message,corrected_message,author_name,content_type,created_at,post_count')
            .in('status', VISIBLE_STATUSES);

        if (contentType !== 'all') {
            baseQuery = baseQuery.eq('content_type', contentType);
        }

        if (sortBy === 'most_shared') {
            baseQuery = baseQuery.order('post_count', { ascending: false }).order('created_at', { ascending: false });
        } else {
            baseQuery = baseQuery.order('created_at', { ascending: false });
        }

        // Featured query runs in parallel with the main data query (P-2 optimization)
        const [dataResult, featuredResult] = await Promise.all([
            baseQuery.range(from, to),
            supabasePublic
                .from('submissions')
                .select('id,message,corrected_message,author_name,content_type,created_at,post_count')
                .in('status', VISIBLE_STATUSES)
                .gt('post_count', 0)
                .order('post_count', { ascending: false })
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
        ]);

        if (dataResult.error) {
            logger.error('Community submissions fetch error:', dataResult.error.message);
            return error(500, 'تعذر تحميل المشاركات المعتمدة', origin);
        }

        if (featuredResult.error) {
            logger.error('Featured submission fetch error:', featuredResult.error.message);
        }

        const data = dataResult.data;
        const featured = featuredResult.data;

        const [statsResult, newVisibleTodayResult, goalResult, dailyFeatureResult] = await Promise.allSettled([
            statsReconciler.getSnapshot({ liveTotal: total }),
            getNewVisibleTodayCount(),
            getOrCreateGoal(),
            getDailyFeatureWithSubmission(),
        ]);

        if (statsResult.status === 'rejected') {
            logger.error('Community stats snapshot failed:', statsResult.reason?.message || 'unknown');
        }

        if (newVisibleTodayResult.status === 'rejected') {
            logger.error('Community today count failed:', newVisibleTodayResult.reason?.message || 'unknown');
        }

        if (goalResult.status === 'rejected') {
            logger.error('Community goal fetch failed:', goalResult.reason?.message || 'unknown');
        }

        if (dailyFeatureResult.status === 'rejected') {
            logger.error('Daily feature fetch failed:', dailyFeatureResult.reason?.message || 'unknown');
        }

        const statsPayload = statsResult.status === 'fulfilled'
            ? statsResult.value
            : {
                stats: {
                    totalApproved: total,
                    totalPostCount: (data || []).reduce((sum, row) => sum + (Number(row.post_count) || 0), 0),
                    averagePostCount: 0,
                    updatedAt: new Date().toISOString(),
                },
                source: 'degraded_fallback',
                refreshed: false,
            };

        const newApprovedToday = newVisibleTodayResult.status === 'fulfilled' ? newVisibleTodayResult.value : 0;
        const goal = goalResult.status === 'fulfilled'
            ? goalResult.value
            : { daily_target: 200, current_progress: 0, date: new Date().toISOString().slice(0, 10) };
        const dailyFeature = dailyFeatureResult.status === 'fulfilled' ? dailyFeatureResult.value : null;

        const payload = {
            submissions: data || [],
            featured: featured || null,
            stats: {
                ...statsPayload.stats,
                newApprovedToday,
                source: statsPayload.source,
                refreshed: Boolean(statsPayload.refreshed),
                goal: {
                    dailyTarget: Number(goal.daily_target) || 200,
                    currentProgress: Number(goal.current_progress) || 0,
                    date: goal.date,
                    hint: 'هدف اليوم يتجدد كل صباح 🤍',
                },
            },
            dailyFeature,
            pagination: {
                page,
                pageSize: limit,
                total,
                totalPages,
            },
        };

        logger.info('[community-submissions] payload shape', {
            submissionsCount: payload.submissions.length,
            hasFeatured: Boolean(payload.featured),
            hasDailyFeature: Boolean(payload.dailyFeature),
            statsSource: payload.stats.source,
            statsRefreshed: payload.stats.refreshed,
            total: payload.pagination.total,
            totalPages: payload.pagination.totalPages,
            page: payload.pagination.page,
            pageSize: payload.pagination.pageSize,
            type: contentType,
            sort: sortBy,
        });

        const cacheControl = surface === 'community' ? COMMUNITY_CACHE_CONTROL : RESPONSE_CACHE_CONTROL;

        return success(payload, origin, {
            'Cache-Control': cacheControl,
        });
    } catch (err) {
        logger.error('Community submissions handler error:', err.message);
        return error(500, 'حدث خطأ غير متوقع', origin);
    }
}
