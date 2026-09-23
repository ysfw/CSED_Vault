-- Migration 011: Replace Flags with Approval System

-- 1. Add status column to posts
ALTER TABLE public.posts ADD COLUMN status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected'));

-- 2. Backfill existing posts
UPDATE public.posts SET status = 'approved' WHERE hidden = false;
UPDATE public.posts SET status = 'rejected' WHERE hidden = true;

-- 3. Drop old columns
-- First, drop the views and policies that depend on hidden
DROP VIEW IF EXISTS public.leaderboard;
DROP POLICY IF EXISTS "posts_read_visible" ON public.posts;

ALTER TABLE public.posts DROP COLUMN hidden;
ALTER TABLE public.posts DROP COLUMN flag_count;

-- 4. Drop flags table and triggers
DROP TRIGGER IF EXISTS on_flag_inserted ON public.flags;
DROP FUNCTION IF EXISTS public.handle_flag_inserted;
DROP TABLE IF EXISTS public.flags;

-- 5. Recreate leaderboard view with status = 'approved'
CREATE OR REPLACE VIEW public.leaderboard AS
  SELECT
    p.submitter_id,
    COUNT(*) as post_count
  FROM public.posts p
  WHERE p.submitter_id IS NOT NULL
    AND p.status = 'approved'
  GROUP BY p.submitter_id
  ORDER BY post_count DESC;

-- 6. Recreate RLS policy for posts
-- Visible to public if approved. Moderators can view everything (including pending/rejected).
CREATE POLICY "posts_read_visible" 
ON public.posts FOR SELECT 
USING (status = 'approved' OR public.is_moderator());
