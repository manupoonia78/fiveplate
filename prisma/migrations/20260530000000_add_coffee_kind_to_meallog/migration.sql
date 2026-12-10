-- Coffee logs are MealLog rows with kind=COFFEE. They get a different
-- detail UI (caffeine + serving + brew + milk) and a dedicated "Brews"
-- section on the profile. Macros may be near zero — coffee is mostly
-- about caffeine and ritual, not protein.
--
-- All columns are nullable / defaulted so existing rows keep working.

-- ─── Enums ───────────────────────────────────────────────────────────────────
CREATE TYPE "MealKind" AS ENUM ('MEAL', 'COFFEE');

CREATE TYPE "CoffeeBrewMethod" AS ENUM (
  'ESPRESSO', 'FILTER', 'POUR_OVER', 'FRENCH_PRESS', 'MOKA',
  'AEROPRESS', 'COLD_BREW', 'INSTANT', 'TURKISH',
  'SOUTH_INDIAN_FILTER', 'OTHER'
);

CREATE TYPE "CoffeeMilk" AS ENUM (
  'NONE', 'WHOLE', 'SKIM', 'OAT', 'ALMOND', 'SOY',
  'COCONUT', 'BUFFALO', 'OTHER'
);

-- ─── Columns on MealLog ──────────────────────────────────────────────────────
ALTER TABLE "MealLog"
  ADD COLUMN "kind"       "MealKind" NOT NULL DEFAULT 'MEAL',
  ADD COLUMN "caffeineMg" INTEGER,
  ADD COLUMN "servingMl"  INTEGER,
  ADD COLUMN "brewMethod" "CoffeeBrewMethod",
  ADD COLUMN "milkType"   "CoffeeMilk",
  ADD COLUMN "sizeLabel"  TEXT,
  ADD COLUMN "stickerUrl" TEXT;

-- Brews tab query: WHERE userId = ? AND kind = 'COFFEE' ORDER BY createdAt DESC
CREATE INDEX "MealLog_userId_kind_createdAt_idx"
  ON "MealLog"("userId", "kind", "createdAt" DESC);
