# Resuming the correction log — quick context

You paused the corrections work to keep the product snappy. This file is the short version of what to flip back on, and what to build, when you're ready to resume. The full design lives in [HANDOFF_correction_log.md](HANDOFF_correction_log.md).

## Step 0: re-enable the alias fast path (1 line)

When the corrections UI starts writing to `FoodAlias`, uncomment the alias lookup in [src/lib/food/matcher.ts](src/lib/food/matcher.ts) (the comment block right after `if (!cleaned)`).

That restores Layer 1: an exact-string lookup that returns at similarity 1.0 and skips embedding entirely. Zero embedding cost on alias hits, zero vector search, zero Gemini call. This is the speed payoff of corrections — every correction added makes the next user with the same dish-name typo or regional spelling instant.

## Step 1: ship the correction log

The full design is in [HANDOFF_correction_log.md](HANDOFF_correction_log.md). Summary of what to build:

1. New `DishMacroSubmission` table (replaces the unused `MealCorrection` table). Captures the diff between analyzer prediction and what the user actually saved.
2. Capture handler in `POST /api/meals` and `PATCH /api/meals/[id]` that writes a row when user-saved macros differ >10% from the analyzer's prediction. Client needs to echo back `originalPrediction` in the save body so the server can diff.
3. Stub aggregator at `src/lib/food/dishMacroAggregator.ts` — leave the cron unbuilt until there's correction volume.

**Estimate:** ~90 minutes for the foundation. Aggregator + cron is a separate slice.

## Step 2: input-mode router

Bundle this with the correction log — same file ([src/lib/ai/analyzeMeal.ts](src/lib/ai/analyzeMeal.ts)). Three input modes:

- **A. Specific dish** ("biryani", "paneer butter masala") → dish-name-first, threshold raised to **0.82** (currently 0.72)
- **B. Item list** ("rice, paneer, cheese") → split on commas/`and`/`with`, run dish-name-first per item
- **C. Descriptor / container** ("veg bowl", "paneer bowl", "chicken slop bowl") → vision-first with text as hint

Detection ladder in `analyzeMeal`:
- Has separator → mode B
- Last token in `{bowl, plate, thali, platter, combo, meal, lunch, dinner, breakfast, snack, mix, slop, stuff, dish, wrap}` → mode C
- Otherwise → mode A

The mode C prompt change is **already in** [src/lib/ai/identifyFoods.ts](src/lib/ai/identifyFoods.ts) (the "treat hint as a floor, not a ceiling" rewrite + the inclusion threshold). So when you wire up the router, mode C just needs to call `identifyFoods` with the user's text passed as `hint`.

## Step 3: optional add-ons

- **Missed-items pass** — after `tryDishNameFirst` succeeds, one extra Gemini call asking "anything else on the plate ≥30 kcal?". Catches sides/condiments. Behind a feature flag for cost control.
- **Portion-grams clamp on the matcher path** — single item > 500g gets capped + macros re-scaled. Defends against vision over-estimating plate size, which is the only inflation vector left now that macros come from real DB data. ~30 lines in `analyzeMeal.ts`. Spec'd in the conversation transcript.

## Files to read first when resuming

- [HANDOFF_correction_log.md](HANDOFF_correction_log.md) — full design
- [src/lib/ai/analyzeMeal.ts](src/lib/ai/analyzeMeal.ts) — where input-mode router and clamps go
- [src/lib/ai/identifyFoods.ts](src/lib/ai/identifyFoods.ts) — already has the mode C prompt baked in
- [src/lib/food/matcher.ts](src/lib/food/matcher.ts) — the commented-out alias path is here
- [src/app/api/meals/route.ts](src/app/api/meals/route.ts) and [src/app/api/meals/[id]/route.ts](src/app/api/meals/[id]/route.ts) — where capture handlers attach
- [prisma/schema.prisma](prisma/schema.prisma) — `MealCorrection` (to deprecate), `FoodAlias` (still used), `MealItem.userCorrectedToId` (to start setting)

## What's already in place (don't rebuild)

- `MealItem` rows are persisted on every save, with `matchedFoodId`, `similarityScore`, `userConfirmed: false`
- `MealLog.userEdited` boolean is being set when user edits totals
- `AnalyzedItem.alternatives[]` (top-3 candidate foods) is computed and returned in the analyze response, ready for a UI swap-chip
- `updateUserTasteVector(userId)` fires after every meal save and works without correction data
- The Mode C / "hint as floor" prompt change in `identifyFoods.ts`

## One critical safety reminder

**Use `npx prisma migrate deploy`, never `prisma migrate dev`** when applying the new migration. The previous session lost data because someone ran `migrate dev` against a drifting schema and accepted the "all data will be lost" prompt. The repo's `db:migrate` script may still point at `migrate dev` — check before running.
