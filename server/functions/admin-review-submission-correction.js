/**
 * ═══════════════════════════════════════════════════════════════════════════
 * POST /api/admin/review-submission-correction
 * Approve or reject a pending submission correction suggestion (admin only)
 * ═══════════════════════════════════════════════════════════════════════════
 */

import {
    supabaseAdmin,
    success,
    error,
    handleOptions,
    validateAdminWithRateLimit,
    sanitizeMessage,
    isUuid,
    STATUS,
    logger,
} from './utils/shared.js';

export async function handler(event) {
    const origin = event.headers.origin || event.headers.Origin || '';

    if (event.httpMethod === 'OPTIONS') {
        return handleOptions(origin);
    }

    if (event.httpMethod !== 'POST') {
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
        let body;
        try {
            body = JSON.parse(event.body || '{}');
        } catch {
            return error(400, 'طلب غير صالح', origin);
        }

        const { id, action, final_message: rawFinalMessage } = body;
        const correctionId = typeof id === 'string' ? id.trim().toLowerCase() : '';

        if (!isUuid(correctionId)) {
            return error(400, 'معرف الاقتراح غير صالح', origin);
        }

        if (action !== 'approve' && action !== 'reject') {
            return error(400, 'إجراء المراجعة غير صالح (approve أو reject)', origin);
        }

        if (action === 'reject') {
            const { data: rejected, error: rejectError } = await supabaseAdmin
                .from('submission_corrections')
                .update({
                    status: STATUS.REJECTED,
                    reviewed_at: new Date().toISOString(),
                })
                .eq('id', correctionId)
                .eq('status', STATUS.PENDING)
                .select('id, submission_id, status')
                .maybeSingle();

            if (rejectError) {
                logger.error('[admin-review-submission-correction] reject error:', rejectError.message);
                return error(500, 'تعذر رفض اقتراح التصحيح', origin);
            }

            if (!rejected) {
                return error(404, 'الاقتراح غير موجود أو تم البت فيه مسبقًا', origin);
            }

            return success({ message: 'تم رفض اقتراح التصحيح.', correction: rejected }, origin);
        }

        let finalMessage = null;
        if (typeof rawFinalMessage === 'string' && rawFinalMessage.trim().length > 0) {
            const sanitized = sanitizeMessage(rawFinalMessage);
            if (!sanitized.isValid) {
                return error(400, `النص النهائي: ${sanitized.error}`, origin);
            }
            finalMessage = sanitized.sanitized;
        }

        const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc('approve_submission_correction', {
            p_correction_id: correctionId,
            p_final_message: finalMessage,
        });

        if (rpcError) {
            logger.error('[admin-review-submission-correction] RPC error:', rpcError.message);
            return error(500, 'تعذر اعتماد اقتراح التصحيح', origin);
        }

        if (!rpcResult || !rpcResult.success) {
            const reason = rpcResult?.reason;
            if (reason === 'not_found_or_reviewed' || reason === 'submission_not_approved') {
                return error(404, 'الاقتراح غير موجود أو تم البت فيه مسبقًا', origin);
            }
            return error(400, 'تعذر اعتماد التصحيح المقترح', origin);
        }

        return success(
            {
                message: 'تم اعتماد التصحيح وتحديث المشاركة بنجاح.',
                submission_id: rpcResult.submission_id,
                corrected_message: rpcResult.corrected_message,
            },
            origin,
        );
    } catch (err) {
        logger.error('[admin-review-submission-correction] unexpected error:', err.message);
        return error(500, 'حدث خطأ غير متوقع. يرجى المحاولة لاحقًا.', origin);
    }
}
