-- Collective 30-Juz Quran Khatmah tracker on public.memories

ALTER TABLE public.memories
    ADD COLUMN IF NOT EXISTS khatmah_completed_juzs integer[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS khatmah_completed_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.complete_memory_khatmah_juz(
    p_memory_id uuid,
    p_juz integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_juzs integer[];
    v_count integer;
    v_finished boolean := false;
BEGIN
    IF p_juz IS NULL OR p_juz < 1 OR p_juz > 30 THEN
        RETURN jsonb_build_object(
            'success', false,
            'reason', 'invalid_juz'
        );
    END IF;

    SELECT khatmah_completed_juzs, khatmah_completed_count
    INTO v_juzs, v_count
    FROM public.memories
    WHERE id = p_memory_id
      AND status = 'Approved'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'reason', 'not_found'
        );
    END IF;

    v_juzs := COALESCE(v_juzs, '{}');
    v_count := COALESCE(v_count, 0);

    IF p_juz = ANY(v_juzs) THEN
        RETURN jsonb_build_object(
            'success', true,
            'already_completed', true,
            'completed_juzs', v_juzs,
            'completed_count', v_count,
            'khatmah_finished', false
        );
    END IF;

    SELECT COALESCE(array_agg(j ORDER BY j), '{}')
    INTO v_juzs
    FROM unnest(array_append(v_juzs, p_juz)) AS j;

    IF COALESCE(array_length(v_juzs, 1), 0) >= 30 THEN
        v_count := v_count + 1;
        v_juzs := '{}';
        v_finished := true;
    END IF;

    UPDATE public.memories
    SET khatmah_completed_juzs = v_juzs,
        khatmah_completed_count = v_count,
        last_activity_at = now()
    WHERE id = p_memory_id;

    RETURN jsonb_build_object(
        'success', true,
        'already_completed', false,
        'completed_juzs', v_juzs,
        'completed_count', v_count,
        'khatmah_finished', v_finished
    );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_memory_khatmah_juz(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_memory_khatmah_juz(uuid, integer) TO service_role;
