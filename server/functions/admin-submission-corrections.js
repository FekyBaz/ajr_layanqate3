/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GET /api/admin/submission-corrections
 * List pending sourced correction suggestions for submissions (admin only)
 * ═══════════════════════════════════════════════════════════════════════════
 */

import {
    supabaseAdmin,
    success,
    error,
    handleOptions,
    validateAdminWithRateLimit,
    STATUS,
    logger,
} from './utils/shared.js';

export async function handler(event) {
    const origin = event.headers.origin || event.headers.Origin || '';

    if (event.httpMethod === 'OPTIONS') {
        return handleOptions(origin);
    }

    if (event.httpMethod !== 'GET') {
        return error(405, 'Method not allowed', origin);
    }

    const authResult = await validateAdminWithRateLimit(event);
    if (authResult.rateLimited) {
        return error(429, 'تم تجاوز الحد المسموح للمحاولات', origin);
    }
    if (!authResult.valid) {
        return error(401, 'بيانات تسجيل الدخول غير صحيحة', origin, 'Admin key validation failed');
    }

    try {
        const { data, error: queryError } = await supabaseAdmin
            .from('submission_corrections')
            .select('id, submission_id, original_message, suggested_message, source_reference, notes, status, created_at, submissions(id, message, corrected_message, content_type, author_name)')
            .eq('status', STATUS.PENDING)
            .order('created_at', { ascending: true })
            .limit(50);

        if (queryError) {
            logger.error('[admin-submission-corrections] query error:', queryError.message);
            return error(500, 'حدث خطأ في تحميل اقتراحات التصحيح', origin);
        }

        return success({ data: data || [] }, origin);
    } catch (err) {
        logger.error('[admin-submission-corrections] unexpected error:', err.message);
        return error(500, 'حدث خطأ غير متوقع. يرجى المحاولة لاحقًا.', origin);
    }
}
