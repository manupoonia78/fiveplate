-- Drop MealCorrection. The table has 0 rows in prod (verified 2026-05-09)
-- and is never written to. Replaced by the Dish cache write-through flow.
DROP TABLE IF EXISTS "MealCorrection";
