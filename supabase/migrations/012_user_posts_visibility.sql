-- Migration 012: User Posts Visibility
-- Update the posts_read_visible RLS policy to allow users to SELECT their own posts
-- regardless of status (pending, approved, rejected).

DROP POLICY IF EXISTS "posts_read_visible" ON public.posts;

CREATE POLICY "posts_read_visible" 
ON public.posts FOR SELECT 
USING (
  status = 'approved' 
  OR public.is_moderator() 
  OR (auth.uid() IS NOT NULL AND auth.uid() = submitter_id)
);
