-- Alcohol capture flow: a third MealKind plus the two fields that make an
-- alcoholic drink readable (ABV and grams of ethanol). Pour size reuses the
-- existing `servingMl` column that coffee already uses.
--
-- Additive and nullable throughout: existing rows keep behaving as MEAL and
-- no backfill is required.

ALTER TYPE "MealKind" ADD VALUE IF NOT EXISTS 'ALCOHOL';

ALTER TABLE "MealLog" ADD COLUMN IF NOT EXISTS "abvPct" DOUBLE PRECISION;
ALTER TABLE "MealLog" ADD COLUMN IF NOT EXISTS "alcoholG" DOUBLE PRECISION;
