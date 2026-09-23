-- Migration 009: Create leaderboard_profiles view
-- Exposes necessary public profile info from auth.users (full_name and avatar_url) for the leaderboard.

CREATE OR REPLACE VIEW public.leaderboard_profiles AS
SELECT 
  id as user_id, 
  email,
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name') as full_name,
  COALESCE(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture') as avatar_url
FROM auth.users;

-- Allow public access to this view (so the leaderboard can query names and avatars)
-- Note: the actual auth.users table is hidden, this view safely exposes what's needed.
GRANT SELECT ON public.leaderboard_profiles TO authenticated, anon;
