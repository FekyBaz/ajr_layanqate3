/**
 * ═══════════════════════════════════════════════════════════════════════════
 * POST /api/suggest-correction
 * Submit a sourced correction suggestion for an approved community submission
 * ═══════════════════════════════════════════════════════════════════════════
 */

import {
    supabaseAdmin,
    success,
    error,
    handleOptions,
    sanitizeMessage,
    sanitizeLegacyText,
    isUuid,
    hashIP,
    getClientIP,
    checkRateLimit,
    recordRequest,
    HOT_ENDPOINT_RATE_LIMITS,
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

    try {
        let body;
        try {
            body = JSON.parse(event.body || '{}');
        } catch {
            return error(400, 'طلب غير صالح', origin);
        }

        const {
            submission_id: rawSubmissionId,
            suggested_message: rawSuggestedMessage,
            source_reference: rawSourceReference,
            notes: rawNotes,
        } = body;

        const submissionId = typeof rawSubmissionId === 'string' ? rawSubmissionId.trim().toLowerCase() : '';
        if (!isUuid(submissionId)) {
            return error(400, 'معرف المشاركة غير صالح', origin);
        }

        const suggestedResult = sanitizeMessage(rawSuggestedMessage);
        if (!suggestedResult.isValid) {
            return error(400, `النص المصحح: ${suggestedResult.error}`, origin);
        }

        const sourceResult = sanitizeLegacyText(rawSourceReference, 3, 500, true);
        if (!sourceResult.isValid) {
            return error(400, `المصدر أو المرجع مطلوب: ${sourceResult.error}`, origin);
        }

        const notesResult = sanitizeLegacyText(rawNotes, 0, 500, false);
        if (!notesResult.isValid) {
            return error(400, `الملاحظات: ${notesResult.error}`, origin);
        }

        const clientIP = getClientIP(event);
        const allowed = await checkRateLimit(clientIP, 'correction_suggest', HOT_ENDPOINT_RATE_LIMITS.correction_suggest);
        if (!allowed) {
            return error(429, 'تم تجاوز الحد المسموح لاقتراحات التصحيح. يرجى المحاولة لاحقًا.', origin);
        }

        // Verify target submission exists and is Approved
        const { data: target, error: fetchError } = await supabaseAdmin
            .from('submissions')
            .select('id, message, corrected_message, status')
            .eq('id', submissionId)
            .maybeSingle();

        if (fetchError) {
            logger.error('[suggest-correction] fetch target error:', fetchError.message);
            return error(500, 'حدث خطأ أثناء التحقق من المشاركة', origin);
        }

        if (!target || target.status !== STATUS.APPROVED) {
            return error(404, 'المشاركة غير موجودة أو غير متاحة للتصحيح', origin);
        }

        const currentPublishedText = String(target.corrected_message || target.message || '').trim();
        if (suggestedResult.sanitized === currentPublishedText) {
            return error(400, 'النص المقترح مطابق للنص الحالي المنشور بالفعل', origin);
        }

        const ipHash = hashIP(clientIP);
        await recordRequest(clientIP, 'correction_suggest');

        const { data: inserted, error: insertError } = await supabaseAdmin
            .from('submission_corrections')
            .insert({
                submission_id: submissionId,
                original_message: currentPublishedText,
                suggested_message: suggestedResult.sanitized,
                source_reference: sourceResult.sanitized,
                notes: notesResult.sanitized || null,
                status: STATUS.PENDING,
                ip_hash: ipHash,
            })
            .select('id, submission_id, status, created_at')
            .single();

        if (insertError) {
            logger.error('[suggest-correction] insert error:', insertError.message);
            return error(500, 'تعذر حفظ اقتراح التصحيح. يرجى المحاولة لاحقًا.', origin);
        }

        return success(
            {
                message: 'تم استلام اقتراح التصحيح ومصدره بنجاح، وسيتم مراجعته قبل اعتماده.',
                correction: inserted,
            },
            origin,
        );
    } catch (err) {
        logger.error('[suggest-correction] unexpected error:', err.message);
        return error(500, 'حدث خطأ غير متوقع. يرجى المحاولة لاحقًا.', origin);
    }
}
