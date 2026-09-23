-- Migration 018: Security Hardening
-- Supersedes the leaderboard_profiles section of migration 017 (do NOT run 017).
-- Fixes:
--   A. Replace auth.users view with a synced public.profiles table
--      (the security_invoker approach in 017 breaks because `authenticated`
--       cannot query auth.users directly — this is the correct Supabase pattern)
--   B. Version-control get_post_statuses RPC (existed in live DB, not in migrations)
--   C. Add explicit UPDATE denial on votes table
--   D. Fix public.leaderboard security_invoker warning

-- ═══════════════════════════════════════════════════════════════════════════════
-- A. public.profiles — safe, synced copy of display-only auth.users fields
-- ═══════════════════════════════════════════════════════════════════════════════

-- Create the profiles table (safe fields only, no PII)
CREATE TABLE IF NOT EXISTS public.profiles (
  id          uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   text,
  avatar_url  text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Anyone (including anon) can read display profiles — needed for leaderboard
CREATE POLICY "profiles_read_all" ON public.profiles
  FOR SELECT USING (true);

-- Only the system trigger can write (no direct user writes)
-- No INSERT/UPDATE/DELETE policies for users

-- Backfill existing auth users into profiles (runs as postgres, safe)
INSERT INTO public.profiles (id, full_name, avatar_url)
SELECT
  id,
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name'),
  COALESCE(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture')
FROM auth.users
ON CONFLICT (id) DO UPDATE SET
  full_name  = EXCLUDED.full_name,
  avatar_url = EXCLUDED.avatar_url,
  updated_at = now();

-- Trigger function: sync new/updated auth users to public.profiles
CREATE OR REPLACE FUNCTION public.handle_auth_user_sync()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name  = EXCLUDED.full_name,
    avatar_url = EXCLUDED.avatar_url,
    updated_at = now();
  RETURN NEW;
END;
$$;

-- Attach trigger to auth.users (fires on sign-up and any profile update)
DROP TRIGGER IF EXISTS on_auth_user_sync ON auth.users;
CREATE TRIGGER on_auth_user_sync
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_sync();

-- Recreate leaderboard_profiles as a plain view on public.profiles
-- No auth.users access needed — eliminates both security warnings
DROP VIEW IF EXISTS public.leaderboard_profiles;
CREATE VIEW public.leaderboard_profiles AS
  SELECT id AS user_id, full_name, avatar_url
  FROM public.profiles;

-- Grant to both anon and authenticated (profiles are intentionally public display data)
GRANT SELECT ON public.leaderboard_profiles TO authenticated, anon;


-- ═══════════════════════════════════════════════════════════════════════════════
-- B. get_post_statuses RPC — version-control what was previously an untracked function
-- ═══════════════════════════════════════════════════════════════════════════════
-- Purpose: allows the client to check the status of anonymous posts (which are
-- not linked to auth.uid() and thus hidden from RLS for non-moderators).
-- SECURITY DEFINER is intentional — the function bypasses RLS on posts, but
-- only returns the `status` column for the exact IDs provided by the caller.
-- The caller already knows these IDs (they are stored in localStorage after submit),
-- so this is not an information leak — it only confirms status of known post IDs.

CREATE OR REPLACE FUNCTION public.get_post_statuses(post_ids uuid[])
RETURNS TABLE(id uuid, status text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.status
  FROM public.posts p
  WHERE p.id = ANY(post_ids);
$$;

-- Allow both anon and authenticated to call this RPC
GRANT EXECUTE ON FUNCTION public.get_post_statuses(uuid[]) TO authenticated, anon;


-- ═══════════════════════════════════════════════════════════════════════════════
-- C. Explicit UPDATE denial on votes — makes intent clear, not relying on default-deny
-- ═══════════════════════════════════════════════════════════════════════════════
-- The app always retracts (DELETE) and reinserts (INSERT) votes — it never UPDATEs.
-- This policy makes that design intent explicit and future-proof.

DROP POLICY IF EXISTS "votes_no_update" ON public.votes;
CREATE POLICY "votes_no_update" ON public.votes
  FOR UPDATE USING (false);


-- ═══════════════════════════════════════════════════════════════════════════════
-- D. Fix public.leaderboard security_invoker warning
-- ═══════════════════════════════════════════════════════════════════════════════
-- The leaderboard view only reads public.posts which has RLS. security_invoker
-- is safe here (unlike leaderboard_profiles) because posts is in the public schema.

CREATE OR REPLACE VIEW public.leaderboard
  WITH (security_invoker = true)
AS
SELECT
  p.submitter_id,
  COUNT(*) AS post_count
FROM public.posts p
WHERE p.submitter_id IS NOT NULL
  AND p.status = 'approved'
GROUP BY p.submitter_id
ORDER BY post_count DESC;
