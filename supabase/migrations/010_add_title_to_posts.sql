-- Migration 010: Add title to posts
-- To support explicit titles for both resource and advice posts.

ALTER TABLE public.posts ADD COLUMN title text NOT NULL DEFAULT 'Untitled';
