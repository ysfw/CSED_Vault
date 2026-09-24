-- Migration 021: General Subject Notifications
-- Adds a column to user_preferences to allow opting into notifications for specific general subjects

ALTER TABLE public.user_preferences
  ADD COLUMN general_subject_ids uuid[] NOT NULL DEFAULT '{}';
