-- Migration 006: Add electives support
-- Run this in Supabase SQL editor after 005_populate_subjects.sql

-- 1. Add the is_elective column to subjects table
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS is_elective boolean DEFAULT false;

DO $$
DECLARE
  v_third_year_s1 uuid;
  v_third_year_s2 uuid;
  v_fourth_year_s1 uuid;
  v_fourth_year_s2 uuid;
BEGIN
  -- 0. Ensure the year groups actually exist in the database
  INSERT INTO year_groups (label, semester, order_index) VALUES
    ('Third Year — 2025 bylaws', 1, 4),
    ('Third Year — 2025 bylaws', 2, 5),
    ('Fourth Year — 2025 bylaws', 1, 8),
    ('Fourth Year — 2025 bylaws', 2, 9)
  ON CONFLICT (label, semester) DO NOTHING;

  -- Get UUIDs for 3rd and 4th year groups (2025 bylaws)
  SELECT id INTO v_third_year_s1 FROM year_groups WHERE label ILIKE 'Third Year%2025%' AND semester = 1;
  SELECT id INTO v_third_year_s2 FROM year_groups WHERE label ILIKE 'Third Year%2025%' AND semester = 2;
  SELECT id INTO v_fourth_year_s1 FROM year_groups WHERE label ILIKE 'Fourth Year%2025%' AND semester = 1;
  SELECT id INTO v_fourth_year_s2 FROM year_groups WHERE label ILIKE 'Fourth Year%2025%' AND semester = 2;

  IF v_third_year_s1 IS NULL OR v_fourth_year_s1 IS NULL THEN
    RAISE EXCEPTION 'Could not find required year groups even after inserting. Something is wrong with the year_groups table constraints.';
  END IF;

  -- 2. Delete the placeholder electives from migration 005
  -- ON DELETE CASCADE on subject_year_groups will handle the junction table cleanup
  DELETE FROM public.subjects WHERE code IN ('CSE 3E1', 'CSE 4E2', 'CSE 4E3', 'CSE 4E4', 'CSE 4E5');

  -- 3. Create a temporary table for the new electives
  CREATE TEMP TABLE temp_electives (
    code text,
    name text
  ) ON COMMIT DROP;

  INSERT INTO temp_electives (code, name) VALUES
  ('CSE x13', 'Theory of Computing'),
  ('CSE x14', 'Performance Evaluation of Computer Systems'),
  ('CSE x15', 'Non-Linear and Combinatorial Optimization'),
  ('CSE x23', 'Introduction to Compilers'),
  ('CSE x24', 'Computer Graphics'),
  ('CSE x25', 'Selected Topics in Software Engineering'),
  ('CSE x33', 'Topics in Computer Networks'),
  ('CSE x42', 'Digital and Modern Control Systems'),
  ('CSE x43', 'Safety and Distributed Control Systems'),
  ('CSE x44', 'Real Time Systems and Robotics'),
  ('CSE x52', 'Introduction to Machine Learning'),
  ('CSE x53', 'Computer Vision'),
  ('CSE x54', 'Deep Learning'),
  ('CSE x55', 'Natural Language Processing'),
  ('CSE x56', 'Visual Recognition'),
  ('CSE x57', 'Reinforcement Learning'),
  ('CSE x58', 'Selected Topics in Artificial Intelligence and Machine Learning'),
  ('CSE x63', 'Parallel and Distributed Computing'),
  ('CSE x64', 'Blockchains, Cryptocurrencies, and Smart Contracts'),
  ('CSE x65', 'Mobile Computing'),
  ('CSE x66', 'Selected Topics in Computer Systems Engineering'),
  ('CSE x72', 'Data Mining'),
  ('CSE x73', 'Big Data Analytics'),
  ('CSE x74', 'Bioinformatics'),
  ('CSE x75', 'Design of Data-Intensive Applications');

  -- 4. Insert electives into subjects table
  INSERT INTO public.subjects (code, name, is_elective)
  SELECT t.code, t.name, true
  FROM temp_electives t
  WHERE NOT EXISTS (
    SELECT 1 FROM public.subjects s WHERE s.code = t.code AND s.name = t.name
  );

  -- 5. Link all new electives to Third Year (both semesters) and Fourth Year (both semesters)
  -- This makes them available as options whenever a student selects 3rd or 4th year.
  INSERT INTO public.subject_year_groups (subject_id, year_group_id)
  SELECT s.id, yg.id
  FROM public.subjects s
  CROSS JOIN public.year_groups yg
  WHERE s.is_elective = true
    AND yg.id IN (v_third_year_s1, v_third_year_s2, v_fourth_year_s1, v_fourth_year_s2)
    AND NOT EXISTS (
      SELECT 1 FROM public.subject_year_groups syg 
      WHERE syg.subject_id = s.id AND syg.year_group_id = yg.id
    );

END $$;
