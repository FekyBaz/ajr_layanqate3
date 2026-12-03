-- ═══════════════════════════════════════════════════════════════════════════
-- أجر لا ينقطع — Migration 031: Normalize legacy 'Posted' status to 'Approved'
-- ═══════════════════════════════════════════════════════════════════════════
-- Safe, idempotent migration (see #153):
-- 1. Normalizes any remaining 'Posted' rows to 'Approved'.
-- 2. Tightens submissions_status_check to ('Pending', 'Approved', 'Rejected').
-- 3. Refreshes community_stats cache if refresh_community_stats() exists.

UPDATE public.submissions
SET status = 'Approved'
WHERE status = 'Posted';

DO $$
DECLARE
    existing_constraint_name text;
BEGIN
    FOR existing_constraint_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.submissions'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE public.submissions DROP CONSTRAINT %I', existing_constraint_name);
    END LOOP;

    ALTER TABLE public.submissions
        ADD CONSTRAINT submissions_status_check
        CHECK (status IN ('Pending', 'Approved', 'Rejected'));
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'refresh_community_stats'
    ) THEN
        PERFORM public.refresh_community_stats();
    END IF;
END $$;
