-- ═══════════════════════════════════════════════════════════════════════════
-- أجر لا ينقطع — Migration 016: Extension Batch Views Counter
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.submissions
    ADD COLUMN IF NOT EXISTS extension_views integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.increment_extension_views_batch(p_counts jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_updated_count integer := 0;
BEGIN
    IF p_counts IS NULL OR jsonb_typeof(p_counts) <> 'object' THEN
        RETURN 0;
    END IF;

    WITH entries AS (
        SELECT
            e.key AS raw_id,
            e.value AS raw_val
        FROM jsonb_each_text(p_counts) AS e(key, value)
        LIMIT 50
    ),
    validated AS (
        SELECT
            raw_id::uuid AS id,
            LEAST(GREATEST(raw_val::integer, 1), 25) AS delta
        FROM entries
        WHERE raw_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          AND raw_val ~ '^[0-9]+$'
          AND raw_val::bigint BETWEEN 1 AND 25
    ),
    updated AS (
        UPDATE public.submissions AS s
        SET extension_views = s.extension_views + v.delta
        FROM validated AS v
        WHERE s.id = v.id
          AND s.status IN ('Approved', 'Posted')
        RETURNING 1
    )
    SELECT count(*)::integer INTO v_updated_count FROM updated;

    RETURN COALESCE(v_updated_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.increment_extension_views_batch(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_extension_views_batch(jsonb) TO service_role;
