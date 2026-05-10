# Correction-log build — handoff

Drop this file into the next Claude Code session. It captures every decision we made so the next session can build the correction-logging slice without re-deriving the design.

---

## Context: where the project is right now

**fiveplate** — Next.js / Prisma / Postgres+pgvector / Neon / Gemini / R2 stack.

The food-matching feature is built and seeded:
- 19,597 Food rows across USDA Foundation, USDA SR Legacy, USDA FNDDS (prepared dishes), IFCT 2017, Indian Food Nutrition (community), and Open Food Facts.
- Embeddings are 768-d Gemini `gemini-embedding-001` vectors. IVFFlat index in place. `food_embedding_ivfflat_idx`.
- `FOOD_MATCHING_ENABLED=true` in `.env`.
- Match thresholds calibrated for Gemini's distribution: `AUTO_CONFIRM_THRESHOLD = 0.72`, `MIN_USEFUL_SIMILARITY = 0.55` (see [src/lib/food/matcher.ts](src/lib/food/matcher.ts)).

The analyze pipeline has **two paths** in [src/lib/ai/analyzeMeal.ts](src/lib/ai/analyzeMeal.ts):
1. **Dish-name-first fast path** (`tryDishNameFirst`) — when user types a dish name AND `matchFood(dishName)` returns ≥0.72, vision is reduced to portion-only. Macros = matched row's per-100g × estimated portion. This is the primary path for prepared dishes (paneer butter masala, biryani, etc.).
2. **Multi-item fallback** — original behaviour: Gemini identifies items, each is matched, macros aggregated.

Both fall through to legacy `analyzeFood` (Gemini single-shot macros) if the matcher can't help.

## The correction-log decision

**Earlier framing was wrong.** I initially modelled corrections around "vision misidentified the dish" — `MealCorrection { geminiReturned, systemSuggestedFoodId, userSelectedFoodId }`. That's the right shape for vision-first apps (MFP, Healthify Snap).

**It's the wrong shape for us.** In dish-name-first mode the user has already stated the dish — they're not correcting identity. They're correcting **macros for that named dish**. The user explicitly clarified this:

> the correction UI should not have a problem with the name of the dish since it is provided by the user, the macros is what need a correction log

## What to build

### 1. New table — replace `MealCorrection` with `DishMacroSubmission`

```prisma
model DishMacroSubmission {
  id                  String   @id @default(cuid())
  userId              String
  mealLogId           String?            // optional link
  mealItemId          String?            // optional link

  dishNameLower       String             // "paneer butter masala" (the user's typed dishName, lowercased+trimmed)
  matchedFoodId       Int?               // what our matcher suggested (null = no match)

  // What we predicted, for delta analysis
  predictedKcal       Float?
  predictedProteinG   Float?
  predictedCarbsG     Float?
  predictedFatG       Float?

  // What the user saved (after their edit)
  userKcal            Float
  userProteinG        Float
  userCarbsG          Float
  userFatG            Float
  portionG            Float

  source              String             // "edit_before_save" | "edit_after_save"
  createdAt           DateTime @default(now())

  user                User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  matchedFood         Food?   @relation(fields: [matchedFoodId], references: [id], onDelete: SetNull)

  @@index([dishNameLower])
  @@index([matchedFoodId])
  @@index([userId, createdAt(sort: Desc)])
}
```

Keep `FoodAlias` (used by matcher Layer 1 — exact-string lookup for community-confirmed mappings). Drop or migrate `MealCorrection` (the existing table is empty in prod).

### 2. Capture logic — in `src/app/api/meals/route.ts` (POST) and `[id]/route.ts` (PATCH)

When the meal is saved or edited, compare submitted macros vs the analyzer's original prediction. If the diff exceeds threshold (e.g. >10% on calories OR any single macro), write a `DishMacroSubmission`.

The analyzer's predictions come from `AnalyzedMeal.items[]` — each item already carries `matchedFoodId`, `caloriesKcal`, etc. Pass these through the form / API as the "original prediction" so the save endpoint can diff. Probably easiest: have the client echo back `originalPrediction` in the save body, server validates and diffs.

```ts
// rough sketch in POST /api/meals
const PREDICTION_DIFF_THRESHOLD = 0.10;
if (body.originalPrediction && body.dishName) {
  const pKcal = body.originalPrediction.calories_kcal;
  const uKcal = body.caloriesKcal;
  if (pKcal > 0 && Math.abs(uKcal - pKcal) / pKcal > PREDICTION_DIFF_THRESHOLD) {
    await prisma.dishMacroSubmission.create({
      data: {
        userId: user.id,
        mealLogId: created.id,
        dishNameLower: body.dishName.toLowerCase().trim(),
        matchedFoodId: body.originalPrediction.matchedFoodId ?? null,
        predictedKcal: pKcal,
        predictedProteinG: body.originalPrediction.protein_g,
        predictedCarbsG:   body.originalPrediction.carbs_g,
        predictedFatG:     body.originalPrediction.fat_g,
        userKcal: uKcal,
        userProteinG: body.proteinG,
        userCarbsG:   body.carbsG,
        userFatG:     body.fatG,
        portionG: body.servingSizeG ?? 100,
        source: "edit_before_save",
      },
    });
  }
}
```

For the PATCH path: similar logic, comparing the new edit to whatever was previously saved.

### 3. Aggregator — `src/lib/food/dishMacroAggregator.ts` + a Vercel cron

Stub for now. Later it should:
- Group `DishMacroSubmission` rows by `dishNameLower`.
- For each group with ≥3 submissions and a low standard deviation, compute median kcal/protein/carbs/fat per 100g (using `userKcal / (portionG/100)` etc.).
- Either:
  - **Option A** — update `matchedFoodId`'s row macros if it exists (drift correction).
  - **Option B** — `INSERT` a new community-source Food row with the dishName as `name`, mark `source = community`, embed it.

Option B is more powerful (creates new entries for dishes that weren't in our DB) but should require a stricter quality bar (≥5 submissions, tighter stddev).

Don't ship the aggregator on day one — just write the table + the capture handler. Aggregation can wait until you have correction volume worth aggregating.

### 4. Don't forget

- Run `npx prisma migrate deploy` (NOT `migrate dev`) when applying the new migration. The previous session lost data because of `migrate dev` against a drifting schema. See git history of `package.json` — there should already be a separate `db:migrate:dev` vs `db:migrate:deploy` split, or add it.
- After migration, `npx prisma generate` to update the client types.
- Type-check: `npx tsc --noEmit` should be clean.

## Files the next session should read first

- [prisma/schema.prisma](prisma/schema.prisma) — full schema, especially `MealLog`, `MealItem`, `User`, the existing `MealCorrection` (to be replaced), `FoodAlias`.
- [src/lib/ai/analyzeMeal.ts](src/lib/ai/analyzeMeal.ts) — the dish-name-first fast path produces the predictions that need to flow through to the save endpoint.
- [src/app/api/meals/route.ts](src/app/api/meals/route.ts) — POST handler, where capture happens on first save.
- [src/app/api/meals/[id]/route.ts](src/app/api/meals/[id]/route.ts) — PATCH handler, where capture happens on edit-after-save.
- [src/lib/food/matcher.ts](src/lib/food/matcher.ts) — for context on the alias table (`FoodAlias`) which the matcher already reads.

## Open questions to ask the user

1. **Threshold for "this is a meaningful correction":** I suggested 10% on calories. Could be tightened/loosened based on what they want to capture. Smaller threshold = more signal but more noise.
2. **Aggregator strategy** — update matched Food row in place, or always create new community rows? My read is "create new" is safer (you don't overwrite a USDA gold-standard row) but may bloat the corpus.
3. **Surface aggregated stats to the user?** ("Other users log paneer butter masala at avg 200 kcal/100g — your edit reflects this") could be an interesting trust signal but is out of scope for the build.

## Estimated effort

- New table + migration + Prisma generate: 15 min
- Capture handler in meal POST + PATCH: 60 min (most time spent on the diff plumbing through the form)
- Stub aggregator file with a clear TODO: 15 min

**Total: ~90 min for the foundation.** The aggregator + cron is a separate slice.

---

## Bundle this with: input-mode router for `analyzeMeal`

The correction log and input-mode routing both live in `src/lib/ai/analyzeMeal.ts`, so build them together.

### The problem

The current `tryDishNameFirst` fast path treats **all** user-typed input as a candidate dish name. That's wrong for three categories of input:

| Mode | Example | Should do |
| --- | --- | --- |
| A. Specific dish | "paneer butter masala", "biryani", "lasagna" | Dish-name-first against DB |
| B. Item list | "rice, paneer, cheese", "dal and rice" | Split, dish-name-first per item |
| C. Descriptor / container | "veg bowl", "paneer bowl", "chicken slop bowl", "lunch plate" | **Vision-first**, user text passed as hint |

Mode C is the dangerous one — without detection, a phrase like "chicken slop bowl" can fast-path on a 0.74 false-positive ("Chicken, Cooked"), and we'd silently miss every other ingredient in the bowl.

### Detection ladder (top of analyzeMeal, before tryDishNameFirst)

```ts
const trimmed = (dishName ?? "").trim();
const lower = trimmed.toLowerCase();

const CONTAINERS = new Set([
  "bowl", "plate", "thali", "platter", "combo", "meal",
  "lunch", "dinner", "breakfast", "snack", "snacks",
  "mix", "slop", "stuff", "dish", "wrap", "platter",
]);
const lastTok = lower.split(/\s+/).pop() ?? "";
const isContainer = CONTAINERS.has(lastTok);
const hasSeparator = /,| and | with | & /.test(lower);

if (trimmed && imageBase64 && !isContainer && !hasSeparator) {
  // Mode A — specific dish, try fast path with raised threshold
  const fast = await tryDishNameFirst(trimmed, imageBase64, mimeType, opts.userId);
  if (fast) return fast;
}

if (hasSeparator && imageBase64) {
  // Mode B — split list, fast path per item
  const items = lower.split(/,| and | with | & /).map((s) => s.trim()).filter(Boolean);
  // Run tryDishNameFirst per item; aggregate. If any item misses, fall through.
  // ...build items array...
}

// Mode C and all fallthrough: existing multi-item identify pipeline,
// passing trimmed as the hint so identifyFoods prompt has user context.
```

### Threshold change

In `tryDishNameFirst`, raise the entry threshold from `AUTO_CONFIRM_THRESHOLD = 0.72` to **0.82**. Reason: at 0.72, "paneer butter masala" hits "Methi Malai Paneer" — close but not exact. With vision available, falling through gives a more accurate result. At 0.82, only exact-or-near-exact matches like "biryani" → "Biryani With Chicken" (0.80) qualify for fast-path; everything else uses vision with the user's text as hint.

Smoke-test data supporting the 0.82 cutoff (from the prior session, after the FNDDS+Indian-dishes seed):
- "butter chicken" → 0.85 ✓ fast-path
- "samosa" → 0.97 ✓ fast-path
- "palak paneer" → 1.00 ✓ fast-path
- "iced latte" → 0.91 ✓ fast-path
- "paneer butter masala" → 0.73 → fall through to vision (better)
- "rajma chawal" → 0.71 → fall through to vision (better)
- Container inputs ("veg bowl" etc.) all score <0.78 → fall through ✓

### Vision prompt tweak for hint-constrained mode

In `src/lib/ai/identifyFoods.ts`, the existing `hint` parameter is already plumbed through. Add to the prompt:

> If the user's description names a key ingredient (paneer, chicken, veg, rice, dal, etc.), make sure that ingredient appears in your output. Identify *all* other visible items as well — sauces, grains, garnishes, sides — even ones the user didn't mention.

This solves the "user said paneer bowl but the bowl also has rice and cheese" case without code changes — vision is told to enumerate everything visible, with the user's text as the floor.

### Missed-items pass (optional, layered fix)

For the case where dish-name-first DOES succeed but the photo also has un-described sides (e.g. user types "biryani" but plate also has raita):

After `tryDishNameFirst` returns its single-item meal, optionally run one extra Gemini call:

> "The user said this meal is 'biryani'. Looking at the photo, is there ANYTHING ELSE on the plate that contributes meaningful calories (≥30 kcal)? Return a list of additional items with grams. Skip anything trivially small or already implied by 'biryani'."

Add returned items to the meal's `items[]` array. Cost: one extra Gemini call, only on dish-name-first success cases. Could be gated behind a feature flag for cost control.

This is **lower priority** than the input-mode router — the router fixes silent under-counting, the missed-items pass fixes side-dish under-counting.

### Combined PR shape

One PR can deliver:
1. `DishMacroSubmission` schema + migration + capture handler in meal POST/PATCH (the correction log)
2. Input-mode router in `analyzeMeal.ts` (modes A/B/C)
3. Threshold raised to 0.82 in `tryDishNameFirst`
4. Vision prompt tweak for ingredient enumeration
5. (Optional) missed-items pass behind a flag

Total estimate: **~3 hours** for #1–4, another hour for #5.

---

Hand this to the next session along with the conversation transcript and they should be able to ship the correction log + input-mode router in one PR.
