-- Migration 017: Fix security warnings on leaderboard views
-- Addresses three CRITICAL warnings from Supabase security advisor:
--   1. Exposed Auth Users   — leaderboard_profiles was selecting email from auth.users
--   2. Security Definer View — leaderboard_profiles implicitly ran as owner, bypassing RLS
--   3. Security Definer View — public.leaderboard implicitly ran as owner, bypassing RLS

-- ─── 1. Recreate leaderboard_profiles without email ──────────────────────────
-- Email is PII and was never displayed in the UI. Only full_name and avatar_url
-- are needed. Removing email eliminates the "Exposed Auth Users" warning.
-- The view still reads from auth.users (required to get Google OAuth metadata),
-- but no longer surfaces any sensitive identity data.

DROP VIEW IF EXISTS public.leaderboard_profiles;

CREATE VIEW public.leaderboard_profiles
  WITH (security_invoker = true)   -- runs as the CALLER, respects RLS
AS
SELECT
  id          AS user_id,
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name')         AS full_name,
  COALESCE(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture')     AS avatar_url
FROM auth.users;

-- Only authenticated users can read profile data (not anonymous visitors)
REVOKE SELECT ON public.leaderboard_profiles FROM anon;
GRANT  SELECT ON public.leaderboard_profiles TO authenticated;


-- ─── 2. Recreate public.leaderboard with security_invoker ─────────────────────
-- The original view ran as the owner (postgres), bypassing RLS on posts.
-- With security_invoker it runs as the calling role, so RLS is respected.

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
