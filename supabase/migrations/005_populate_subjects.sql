-- Migration 005: Populate Subjects from the Curriculum
-- Run this in Supabase SQL editor after 004_webhook_trigger.sql

DO $$
DECLARE
  v_second_year_s1 uuid;
  v_second_year_s2 uuid;
  v_third_year_s1 uuid;
  v_third_year_s2 uuid;
  v_fourth_year_s1 uuid;
  v_fourth_year_s2 uuid;
BEGIN
  -- 0. Ensure the year groups actually exist in the database
  INSERT INTO year_groups (label, semester, order_index) VALUES
    ('Second Year', 1, 0),
    ('Second Year', 2, 1),
    ('Third Year — 2025 bylaws', 1, 4),
    ('Third Year — 2025 bylaws', 2, 5),
    ('Fourth Year — 2025 bylaws', 1, 8),
    ('Fourth Year — 2025 bylaws', 2, 9)
  ON CONFLICT (label, semester) DO NOTHING;

  -- 1. Fetch the UUIDs of the year groups based on their labels and semesters
  SELECT id INTO v_second_year_s1 FROM year_groups WHERE label ILIKE 'Second Year%' AND semester = 1;
  SELECT id INTO v_second_year_s2 FROM year_groups WHERE label ILIKE 'Second Year%' AND semester = 2;
  
  SELECT id INTO v_third_year_s1 FROM year_groups WHERE label ILIKE 'Third Year%2025%' AND semester = 1;
  SELECT id INTO v_third_year_s2 FROM year_groups WHERE label ILIKE 'Third Year%2025%' AND semester = 2;
  
  SELECT id INTO v_fourth_year_s1 FROM year_groups WHERE label ILIKE 'Fourth Year%2025%' AND semester = 1;
  SELECT id INTO v_fourth_year_s2 FROM year_groups WHERE label ILIKE 'Fourth Year%2025%' AND semester = 2;

  -- Safety check
  IF v_second_year_s1 IS NULL OR v_third_year_s1 IS NULL OR v_fourth_year_s1 IS NULL THEN
    RAISE EXCEPTION 'Could not find required year groups even after inserting. Something is wrong with the year_groups table constraints.';
  END IF;

  -- 2. Create a temporary table to hold our seed data
  CREATE TEMP TABLE temp_subjects (
    code text,
    name text,
    year_group_uuid uuid
  ) ON COMMIT DROP;

  -- 3. Insert the curriculum data into the temp table
  INSERT INTO temp_subjects (code, name, year_group_uuid) VALUES
  -- Level 2 Sem 1
  ('EMP x12', 'Linear Algebra', v_second_year_s1),
  ('CSE 211', 'Discrete Structures', v_second_year_s1),
  ('CSE 212', 'Probability and Statistics for Computer Engineers', v_second_year_s1),
  ('CSE 221', 'Programming I', v_second_year_s1),
  ('CSE 231', 'Digital Logic Design', v_second_year_s1),
  ('EEP 215', 'Fundamentals of Electrical Engineering', v_second_year_s1),

  -- Level 2 Sem 2
  ('EMP x14', 'Differential Equations', v_second_year_s2),
  ('CSE 271', 'Signals and Information Theory', v_second_year_s2),
  ('CSE x22', 'Data Structures', v_second_year_s2),
  ('CSE 232', 'Digital Systems Design', v_second_year_s2),
  ('EEC 231', 'Electronic Circuits and Devices', v_second_year_s2),
  ('CSE 281', 'Computer and Society', v_second_year_s2),
  ('HUM xE4', 'Engineering Law and Regulations (Elective)', v_second_year_s2),

  -- Level 3 Sem 1
  ('CSE 311', 'Numerical and Optimization Methods', v_third_year_s1),
  ('CSE 321', 'Programming II', v_third_year_s1),
  ('CSE 322', 'Data Structures and Algorithms', v_third_year_s1),
  ('CSE 331', 'Computer Organization', v_third_year_s1),
  ('CSE 351', 'Introduction to Artificial Intelligence', v_third_year_s1),
  ('CSE 341', 'Fundamentals of Control Systems', v_third_year_s1),
  ('CSE 381', 'Human Computer Interaction', v_third_year_s1),

  -- Level 3 Sem 2
  ('CSE 323', 'Programming Languages Paradigms', v_third_year_s2),
  ('CSE 324', 'Design and Analysis of Algorithms', v_third_year_s2),
  ('CSE 332', 'Computer Architecture', v_third_year_s2),
  ('CSE 361', 'Operating Systems', v_third_year_s2),
  ('CSE 3E1', 'Elective 1', v_third_year_s2),
  ('HUM xE5', 'Critical Thinking, Innovation, and Entrepreneurship (Elective)', v_third_year_s2),

  -- Level 4 Sem 1
  ('CSE 421', 'Software Engineering', v_fourth_year_s1),
  ('CSE 431', 'Computer Networks', v_fourth_year_s1),
  ('CSE 471', 'Database Systems', v_fourth_year_s1),
  ('CSE 4E2', 'Elective 2', v_fourth_year_s1),
  ('CSE 4E3', 'Elective 3', v_fourth_year_s1),
  ('CSE 401', 'Graduation Project I', v_fourth_year_s1),

  -- Level 4 Sem 2
  ('CSE 461', 'Distributed Systems', v_fourth_year_s2),
  ('CSE 462', 'Security of Computer Systems', v_fourth_year_s2),
  ('CSE 441', 'Embedded Systems and IoT', v_fourth_year_s2),
  ('CSE 4E4', 'Elective 4', v_fourth_year_s2),
  ('CSE 4E5', 'Elective 5', v_fourth_year_s2),
  ('CSE 402', 'Graduation Project II', v_fourth_year_s2);

  -- 4. Insert subjects into public.subjects if they don't already exist
  -- (Ensures this script is idempotent / safe to run multiple times)
  INSERT INTO public.subjects (code, name)
  SELECT DISTINCT t.code, t.name
  FROM temp_subjects t
  WHERE NOT EXISTS (
    SELECT 1 FROM public.subjects s WHERE s.code = t.code AND s.name = t.name
  );

  -- 5. Link the subjects to their respective year groups in subject_year_groups
  INSERT INTO public.subject_year_groups (subject_id, year_group_id)
  SELECT s.id, t.year_group_uuid
  FROM temp_subjects t
  JOIN public.subjects s ON s.code = t.code AND s.name = t.name
  WHERE NOT EXISTS (
    SELECT 1 FROM public.subject_year_groups syg 
    WHERE syg.subject_id = s.id AND syg.year_group_id = t.year_group_uuid
  );

END $$;
