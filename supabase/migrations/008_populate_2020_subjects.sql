-- Migration 008: Populate 2020 Bylaws Subjects
-- Seeds the 2020 curriculum for Third and Fourth years and their specific electives.

DO $$
DECLARE
  v_third_year_s1 uuid;
  v_third_year_s2 uuid;
  v_fourth_year_s1 uuid;
  v_fourth_year_s2 uuid;
BEGIN
  -- 0. Ensure the target year groups exist to avoid any missing constraints
  INSERT INTO year_groups (label, semester, order_index) VALUES
    ('Third Year (2020)', 1, 2),
    ('Third Year (2020)', 2, 3),
    ('Fourth Year (2020)', 1, 6),
    ('Fourth Year (2020)', 2, 7)
  ON CONFLICT (label, semester) DO NOTHING;

  -- 1. Get UUIDs
  SELECT id INTO v_third_year_s1 FROM year_groups WHERE label ILIKE 'Third Year%(2020)%' AND semester = 1 LIMIT 1;
  SELECT id INTO v_third_year_s2 FROM year_groups WHERE label ILIKE 'Third Year%(2020)%' AND semester = 2 LIMIT 1;
  SELECT id INTO v_fourth_year_s1 FROM year_groups WHERE label ILIKE 'Fourth Year%(2020)%' AND semester = 1 LIMIT 1;
  SELECT id INTO v_fourth_year_s2 FROM year_groups WHERE label ILIKE 'Fourth Year%(2020)%' AND semester = 2 LIMIT 1;

  -- 2. Create a temporary table
  CREATE TEMP TABLE temp_subjects (
    code text,
    name text,
    year_group_uuid uuid,
    is_elective boolean DEFAULT false
  ) ON COMMIT DROP;

  -- 3. Insert the curriculum data into the temp table
  INSERT INTO temp_subjects (code, name, year_group_uuid, is_elective) VALUES
  -- Level 3 Sem 1
  ('CSE 321', 'Design and Analysis of Algorithms', v_third_year_s1, false),
  ('CSE 334', 'Computer Networks', v_third_year_s1, false),
  ('CSE 322', 'Software Engineering', v_third_year_s1, false),
  ('CSE 351', 'Introduction to Artificial Intelligence', v_third_year_s1, false),
  ('CSE 371', 'Database Systems', v_third_year_s1, false),
  ('BUS 342', 'Innovation and Entrepreneurship', v_third_year_s1, false),

  -- Level 3 Sem 2
  ('CSE 342', 'Digital and Modern Control Systems', v_third_year_s2, false),
  ('CSE 335', 'Computer Architecture', v_third_year_s2, false),
  ('CSE 343', 'Embedded Control Systems', v_third_year_s2, false),
  ('HUM 373', 'Critical Thinking', v_third_year_s2, false),

  -- Level 4 Sem 1
  ('CSE 421', 'Introduction to Compilers', v_fourth_year_s1, false),
  ('CSE 463', 'Parallel and Distributed Computing', v_fourth_year_s1, false),
  ('CSE 401', 'Graduation Project 1', v_fourth_year_s1, false),
  ('HUM 454', 'Contemporary Issues', v_fourth_year_s1, false),

  -- Level 4 Sem 2
  ('CSE 464', 'Computer Systems Security', v_fourth_year_s2, false),
  ('CSE 471', 'Information Theory and Multimedia Processing', v_fourth_year_s2, false),
  ('CSE 402', 'Graduation Project 2', v_fourth_year_s2, false),
  ('HUM 432', 'Law and Ethics in Engineering', v_fourth_year_s2, false),

  -- Electives (Level 3 S2 Pool - 3E1, 3E2)
  ('CSE 311', 'Theory of Computation', v_third_year_s2, true),
  ('CSE 352', 'Pattern Recognition', v_third_year_s2, true),
  ('CSE 312', 'Computer Systems Performance Evaluation', v_third_year_s2, true),
  ('CSE 313', 'Combinatorial and Nonlinear Optimization', v_third_year_s2, true),
  ('CSE 323', 'Computer Graphics', v_third_year_s2, true),
  ('CSE 391', 'Selected Topics 1', v_third_year_s2, true),

  -- Electives (Level 4 S1 Pool - 4E3, 4E4)
  ('EEC 434', 'Analysis and Design of Digital Integrated Circuits', v_fourth_year_s1, true),
  ('CSE 472', 'Data Mining', v_fourth_year_s1, true),
  ('CSE 431', 'Topics in Computer Networks', v_fourth_year_s1, true),
  ('CSE 444', 'Distributed and Secure Control Systems', v_fourth_year_s1, true),
  ('CSE 453', 'Computer Vision', v_fourth_year_s1, true),
  ('CSE 492', 'Selected Topics 2', v_fourth_year_s1, true),

  -- Electives (Level 4 S2 Pool - 4E5, 4E6)
  ('CSE 461', 'Distributed Systems', v_fourth_year_s2, true),
  ('CSE 445', 'Robot Kinematics and Dynamics', v_fourth_year_s2, true),
  ('CSE 473', 'Big Data Analytics', v_fourth_year_s2, true),
  ('CSE 462', 'Mobile Computing', v_fourth_year_s2, true),
  ('CSE 454', 'Machine Learning', v_fourth_year_s2, true),
  ('CSE 493', 'Selected Topics 3', v_fourth_year_s2, true);

  -- 4. Insert subjects into public.subjects if they don't already exist (by code AND name)
  -- Matching by code AND name ensures we don't merge completely different subjects that share a code (e.g. 2025's Software Engineering CSE 421 vs 2020's Compilers CSE 421)
  INSERT INTO public.subjects (code, name, is_elective)
  SELECT DISTINCT t.code, t.name, t.is_elective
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
