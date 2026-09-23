-- Migration 019: Add security_invoker to leaderboard_profiles view
-- Now that leaderboard_profiles reads from public.profiles (not auth.users),
-- security_invoker = true is safe and eliminates the "Security Definer View" warning.

DROP VIEW IF EXISTS public.leaderboard_profiles;

CREATE VIEW public.leaderboard_profiles
  WITH (security_invoker = true)
AS
  SELECT id AS user_id, full_name, avatar_url
  FROM public.profiles;

-- Grant to both roles — profiles are intentionally public display data
GRANT SELECT ON public.leaderboard_profiles TO authenticated, anon;
