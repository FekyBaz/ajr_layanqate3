-- ═══════════════════════════════════════════════════════════════════════════
-- أجر لا ينقطع — Migration 036
-- Separate the social rotation from the community share counter
-- ═══════════════════════════════════════════════════════════════════════════
--
-- post_count is the community share counter: /api/community/share-track bumps it on every
-- share click. The social publisher also incremented it and used it as its rotation key, so
-- the "fair rotation" was really "least shared first" and a freshly approved batch with zero
-- shares jumped the whole backlog. The publisher now keeps its own counters.

ALTER TABLE public.submissions
    ADD COLUMN IF NOT EXISTS social_post_count integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_social_posted_at timestamp with time zone;

-- Backfill from the old shared columns so the rotation keeps its current position instead of
-- restarting from zero and re-posting old submissions.
UPDATE public.submissions
SET social_post_count = COALESCE(post_count, 0),
    last_social_posted_at = last_posted_at
WHERE social_post_count = 0
  AND last_social_posted_at IS NULL;

-- Atomic bump used by the publisher: one row update, no read-modify-write race.
CREATE OR REPLACE FUNCTION public.increment_social_post_count(p_submission_id uuid)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
AS $$
DECLARE
    v_new_social_post_count integer;
BEGIN
    UPDATE public.submissions
    SET social_post_count = COALESCE(social_post_count, 0) + 1,
        last_social_posted_at = now(),
        -- legacy alias, still written so older readers keep working
        last_posted_at = now()
    WHERE id = p_submission_id
      AND status IN ('Approved', 'Posted')
    RETURNING social_post_count INTO v_new_social_post_count;

    RETURN v_new_social_post_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_social_post_count(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_social_post_count(uuid) TO service_role;
