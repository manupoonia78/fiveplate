-- Dish cache was storing only fiber alongside the macros, so every cache hit
-- returned a meal with sugar + sodium = NULL. Additive and nullable: existing
-- rows backfill naturally the next time a user confirms or edits that dish.
ALTER TABLE "Dish" ADD COLUMN IF NOT EXISTS "sugarG"   DOUBLE PRECISION;
ALTER TABLE "Dish" ADD COLUMN IF NOT EXISTS "sodiumMg" DOUBLE PRECISION;
