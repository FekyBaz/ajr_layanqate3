-- ═══════════════════════════════════════════════════════════════════════════
-- أجر لا ينقطع — Migration 035
-- Social auto-publish log
-- ═══════════════════════════════════════════════════════════════════════════
--
-- The publisher needs one trustworthy answer to "did anything go out today?".
-- submissions.last_posted_at cannot answer it: increment_post_count() also sets it
-- on every community share, so a share at 3 AM looks like a post.
-- Every successful social publish writes one row here instead.

CREATE TABLE IF NOT EXISTS public.social_publish_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('submission', 'memory', 'martyr')),
    item_id uuid,
    item_ref text,
    content_type text,
    platforms text[] NOT NULL DEFAULT '{}',
    published_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_publish_log_published_at
    ON public.social_publish_log (published_at DESC);

ALTER TABLE public.social_publish_log ENABLE ROW LEVEL SECURITY;

-- Service-role only: the publisher is the only writer and nothing on the site reads it.
REVOKE ALL ON public.social_publish_log FROM PUBLIC;
REVOKE ALL ON public.social_publish_log FROM anon;
REVOKE ALL ON public.social_publish_log FROM authenticated;
GRANT ALL ON public.social_publish_log TO service_role;
