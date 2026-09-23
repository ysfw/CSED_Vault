-- Migration 014: Enforce 100 character limits on all text fields
-- This applies a strict 100 char limit to all user-input text boxes across the app.

-- 0. Truncate any existing data that exceeds the new limits
UPDATE public.posts
SET
  title = left(title, 100),
  blurb = left(blurb, 2000),
  url = left(url, 2000)
WHERE char_length(title) > 100 OR char_length(blurb) > 2000 OR char_length(url) > 2000;

UPDATE public.subjects
SET
  name = left(name, 100),
  code = left(code, 100),
  description = left(description, 2000)
WHERE char_length(name) > 100 OR char_length(code) > 100 OR char_length(description) > 2000;

UPDATE public.units
SET title = left(title, 100)
WHERE char_length(title) > 100;

UPDATE public.year_groups
SET label = left(label, 100)
WHERE char_length(label) > 100;

-- 1. Posts (Drop old constraints from 013 and apply new limits)
ALTER TABLE public.posts
  DROP CONSTRAINT IF EXISTS posts_title_length,
  DROP CONSTRAINT IF EXISTS posts_blurb_length,
  DROP CONSTRAINT IF EXISTS posts_url_length;

ALTER TABLE public.posts
  ADD CONSTRAINT posts_title_length CHECK (char_length(title) <= 100),
  ADD CONSTRAINT posts_blurb_length CHECK (char_length(blurb) <= 2000),
  ADD CONSTRAINT posts_url_length   CHECK (url IS NULL OR char_length(url) <= 2000);

-- 2. Subjects
ALTER TABLE public.subjects
  DROP CONSTRAINT IF EXISTS subjects_name_length,
  DROP CONSTRAINT IF EXISTS subjects_code_length,
  DROP CONSTRAINT IF EXISTS subjects_desc_length;

ALTER TABLE public.subjects
  ADD CONSTRAINT subjects_name_length CHECK (char_length(name) <= 100),
  ADD CONSTRAINT subjects_code_length CHECK (char_length(code) <= 100),
  ADD CONSTRAINT subjects_desc_length CHECK (description IS NULL OR char_length(description) <= 2000);

-- 3. Units
ALTER TABLE public.units
  DROP CONSTRAINT IF EXISTS units_title_length;

ALTER TABLE public.units
  ADD CONSTRAINT units_title_length CHECK (char_length(title) <= 100);

-- 4. Year Groups
ALTER TABLE public.year_groups
  DROP CONSTRAINT IF EXISTS yg_label_length;

ALTER TABLE public.year_groups
  ADD CONSTRAINT yg_label_length CHECK (char_length(label) <= 100);
