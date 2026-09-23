-- Migration 007: Fix duplicate year groups
-- Merges subjects from the '— 2025 bylaws' year groups into the '(2025)' year groups, then deletes the duplicates.

DO $$
DECLARE
  v_bad_t1 uuid; v_good_t1 uuid;
  v_bad_t2 uuid; v_good_t2 uuid;
  v_bad_f1 uuid; v_good_f1 uuid;
  v_bad_f2 uuid; v_good_f2 uuid;
BEGIN
  -- 0. Ensure the "good" target year groups actually exist for BOTH semesters!
  -- This is why it failed before: you only had S2 for the (2025) labels, but we needed S1 to merge into as well!
  INSERT INTO year_groups (label, semester, order_index) VALUES
    ('Third Year (2025)', 1, 4),
    ('Third Year (2025)', 2, 5),
    ('Fourth Year (2025)', 1, 8),
    ('Fourth Year (2025)', 2, 9)
  ON CONFLICT (label, semester) DO NOTHING;

  -- 1. Get UUIDs for Third Year S1
  SELECT id INTO v_bad_t1 FROM year_groups WHERE label = 'Third Year — 2025 bylaws' AND semester = 1 LIMIT 1;
  SELECT id INTO v_good_t1 FROM year_groups WHERE label = 'Third Year (2025)' AND semester = 1 LIMIT 1;
  
  -- 2. Get UUIDs for Third Year S2
  SELECT id INTO v_bad_t2 FROM year_groups WHERE label = 'Third Year — 2025 bylaws' AND semester = 2 LIMIT 1;
  SELECT id INTO v_good_t2 FROM year_groups WHERE label = 'Third Year (2025)' AND semester = 2 LIMIT 1;
  
  -- 3. Get UUIDs for Fourth Year S1
  SELECT id INTO v_bad_f1 FROM year_groups WHERE label = 'Fourth Year — 2025 bylaws' AND semester = 1 LIMIT 1;
  SELECT id INTO v_good_f1 FROM year_groups WHERE label = 'Fourth Year (2025)' AND semester = 1 LIMIT 1;
  
  -- 4. Get UUIDs for Fourth Year S2
  SELECT id INTO v_bad_f2 FROM year_groups WHERE label = 'Fourth Year — 2025 bylaws' AND semester = 2 LIMIT 1;
  SELECT id INTO v_good_f2 FROM year_groups WHERE label = 'Fourth Year (2025)' AND semester = 2 LIMIT 1;

  -- 5. Merge logic for each pair
  
  -- Third Year S1
  IF v_bad_t1 IS NOT NULL AND v_good_t1 IS NOT NULL THEN
    UPDATE subject_year_groups 
    SET year_group_id = v_good_t1 
    WHERE year_group_id = v_bad_t1 
      AND NOT EXISTS (SELECT 1 FROM subject_year_groups syg WHERE syg.subject_id = subject_year_groups.subject_id AND syg.year_group_id = v_good_t1);
    
    DELETE FROM subject_year_groups WHERE year_group_id = v_bad_t1;
    DELETE FROM year_groups WHERE id = v_bad_t1;
  END IF;

  -- Third Year S2
  IF v_bad_t2 IS NOT NULL AND v_good_t2 IS NOT NULL THEN
    UPDATE subject_year_groups SET year_group_id = v_good_t2 WHERE year_group_id = v_bad_t2 AND NOT EXISTS (SELECT 1 FROM subject_year_groups syg WHERE syg.subject_id = subject_year_groups.subject_id AND syg.year_group_id = v_good_t2);
    DELETE FROM subject_year_groups WHERE year_group_id = v_bad_t2;
    DELETE FROM year_groups WHERE id = v_bad_t2;
  END IF;

  -- Fourth Year S1
  IF v_bad_f1 IS NOT NULL AND v_good_f1 IS NOT NULL THEN
    UPDATE subject_year_groups SET year_group_id = v_good_f1 WHERE year_group_id = v_bad_f1 AND NOT EXISTS (SELECT 1 FROM subject_year_groups syg WHERE syg.subject_id = subject_year_groups.subject_id AND syg.year_group_id = v_good_f1);
    DELETE FROM subject_year_groups WHERE year_group_id = v_bad_f1;
    DELETE FROM year_groups WHERE id = v_bad_f1;
  END IF;

  -- Fourth Year S2
  IF v_bad_f2 IS NOT NULL AND v_good_f2 IS NOT NULL THEN
    UPDATE subject_year_groups SET year_group_id = v_good_f2 WHERE year_group_id = v_bad_f2 AND NOT EXISTS (SELECT 1 FROM subject_year_groups syg WHERE syg.subject_id = subject_year_groups.subject_id AND syg.year_group_id = v_good_f2);
    DELETE FROM subject_year_groups WHERE year_group_id = v_bad_f2;
    DELETE FROM year_groups WHERE id = v_bad_f2;
  END IF;

END $$;
