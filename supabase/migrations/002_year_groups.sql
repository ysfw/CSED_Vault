-- Migration 002: Year group tags for subjects
-- Run this in Supabase SQL editor after 001_schema.sql

-- ─── Year group labels (admin-managed list) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS year_groups (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  label       text        NOT NULL,
  semester    int         NOT NULL CHECK (semester IN (1, 2)),
  order_index int         NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE(label, semester)
);

-- ─── Junction: subject ↔ year group (many-to-many) ───────────────────────────
CREATE TABLE IF NOT EXISTS subject_year_groups (
  subject_id    uuid REFERENCES subjects(id)    ON DELETE CASCADE,
  year_group_id uuid REFERENCES year_groups(id) ON DELETE CASCADE,
  PRIMARY KEY (subject_id, year_group_id)
);

-- ─── RLS ──────────────────────────────────────────────────────────────────────
ALTER TABLE year_groups         ENABLE ROW LEVEL SECURITY;
ALTER TABLE subject_year_groups ENABLE ROW LEVEL SECURITY;

-- Everyone can read year groups
CREATE POLICY "year_groups_read"
  ON year_groups FOR SELECT
  USING (true);

-- Admin-only write
CREATE POLICY "year_groups_admin_write"
  ON year_groups FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Everyone can read subject_year_groups
CREATE POLICY "subject_year_groups_read"
  ON subject_year_groups FOR SELECT
  USING (true);

-- Admin-only write
CREATE POLICY "subject_year_groups_admin_write"
  ON subject_year_groups FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- ─── Seed initial year groups ─────────────────────────────────────────────────
INSERT INTO year_groups (label, semester, order_index) VALUES
  ('Second Year',               1, 0),
  ('Second Year',               2, 1),
  ('Third Year — 2020 bylaws',  1, 2),
  ('Third Year — 2020 bylaws',  2, 3),
  ('Third Year — 2025 bylaws',  1, 4),
  ('Third Year — 2025 bylaws',  2, 5),
  ('Fourth Year — 2020 bylaws', 1, 6),
  ('Fourth Year — 2020 bylaws', 2, 7),
  ('Fourth Year — 2025 bylaws', 1, 8),
  ('Fourth Year — 2025 bylaws', 2, 9)
ON CONFLICT (label, semester) DO NOTHING;
