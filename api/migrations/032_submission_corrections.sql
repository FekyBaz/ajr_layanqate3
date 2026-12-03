-- ═══════════════════════════════════════════════════════════════════════════
-- أجر لا ينقطع — Migration 032: Sourced Correction Suggestions on Submissions
-- Safe to run multiple times (idempotent)
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.submission_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id uuid NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
    original_message text NOT NULL,
    suggested_message text NOT NULL,
    source_reference text NOT NULL,
    notes text,
    status text NOT NULL DEFAULT 'Pending',
    ip_hash text,
    created_at timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz,
    CONSTRAINT submission_corrections_status_check CHECK (status IN ('Pending', 'Approved', 'Rejected'))
);

CREATE INDEX IF NOT EXISTS idx_submission_corrections_status_created
    ON public.submission_corrections(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_submission_corrections_submission_id
    ON public.submission_corrections(submission_id);

ALTER TABLE public.submission_corrections ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'submission_corrections'
          AND policyname = 'Submission corrections service role manage'
    ) THEN
        CREATE POLICY "Submission corrections service role manage"
            ON public.submission_corrections
            FOR ALL
            USING (auth.role() = 'service_role')
            WITH CHECK (auth.role() = 'service_role');
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.approve_submission_correction(
    p_correction_id uuid,
    p_final_message text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_submission_id uuid;
    v_suggested_message text;
    v_final_message text;
BEGIN
    SELECT submission_id, suggested_message
    INTO v_submission_id, v_suggested_message
    FROM public.submission_corrections
    WHERE id = p_correction_id
      AND status = 'Pending'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'reason', 'not_found_or_reviewed');
    END IF;

    v_final_message := COALESCE(NULLIF(btrim(p_final_message), ''), v_suggested_message);

    IF length(v_final_message) < 3 OR length(v_final_message) > 1000 THEN
        RETURN jsonb_build_object('success', false, 'reason', 'invalid_message_length');
    END IF;

    UPDATE public.submissions
    SET corrected_message = v_final_message,
        reviewed_at = now()
    WHERE id = v_submission_id
      AND status = 'Approved';

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'reason', 'submission_not_approved');
    END IF;

    UPDATE public.submission_corrections
    SET status = 'Approved',
        suggested_message = v_final_message,
        reviewed_at = now()
    WHERE id = p_correction_id;

    RETURN jsonb_build_object(
        'success', true,
        'submission_id', v_submission_id,
        'corrected_message', v_final_message
    );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_submission_correction(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_submission_correction(uuid, text) TO service_role;
