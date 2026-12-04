-- Add social auto-publish fair-rotation columns to public.memories
ALTER TABLE public.memories
    ADD COLUMN IF NOT EXISTS post_count_social integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_social_post_at timestamp with time zone;
