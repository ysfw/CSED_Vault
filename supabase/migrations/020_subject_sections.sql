-- Migration 020: Subject Sections
-- Adds a section column to subjects to separate Academic from General Advice

ALTER TABLE public.subjects
  ADD COLUMN section text NOT NULL DEFAULT 'academic',
  ADD CONSTRAINT subjects_section_check CHECK (section IN ('academic', 'general')),
  ALTER COLUMN code DROP NOT NULL;
