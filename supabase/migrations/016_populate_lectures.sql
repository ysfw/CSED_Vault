-- Migration 016: Populate each subject with 12 lectures
-- This will insert 12 units (Lecture 1 to Lecture 12) for every subject
-- that currently has no units.

INSERT INTO public.units (subject_id, title, order_index)
SELECT
  s.id,
  'Lecture ' || x.i,
  x.i
FROM public.subjects s
CROSS JOIN generate_series(1, 12) AS x(i)
WHERE NOT EXISTS (
  -- Only populate if the subject currently has NO units
  SELECT 1 FROM public.units u WHERE u.subject_id = s.id
);
