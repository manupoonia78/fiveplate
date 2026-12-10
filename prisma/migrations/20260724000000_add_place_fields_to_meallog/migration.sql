-- Restaurant / place record for each meal log. When the user picks a
-- place from the Google Places autocomplete, we persist the full record
-- so we can later filter/group by restaurant. `location` (existing) stays
-- as the display string so current feed queries keep working.
--
-- All columns nullable so existing rows keep behaving identically.

ALTER TABLE "MealLog"
  ADD COLUMN "placeId"      VARCHAR(200),
  ADD COLUMN "placeName"    VARCHAR(200),
  ADD COLUMN "placeAddress" VARCHAR(300),
  ADD COLUMN "placeLat"     DOUBLE PRECISION,
  ADD COLUMN "placeLng"     DOUBLE PRECISION;

-- Powers "all logs at this restaurant" and "who else ate here" queries.
CREATE INDEX "MealLog_placeId_idx" ON "MealLog"("placeId");
