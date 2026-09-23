-- Migration 013: Add character length constraints to posts table
-- Enforces limits at the DB level to match client-side maxlength attributes.
-- These constraints are the source of truth — the client limits are UX only.

ALTER TABLE public.posts
  ADD CONSTRAINT posts_title_length  CHECK (char_length(title) <= 200),
  ADD CONSTRAINT posts_blurb_length  CHECK (char_length(blurb) <= 2000),
  ADD CONSTRAINT posts_url_length    CHECK (url IS NULL OR char_length(url) <= 2000);
