// Simple cache-or-legacy flow.
//
// Flag off → straight passthrough to legacy analyzeFood (unchanged).
// Flag on:
//   1. If the user typed a dish name, try the Dish cache:
//        a. exact / alias on normalized name
//        b. embedding kNN at ≥0.90 (typo / spelling-variant only)
//      On hit, scale macros to the actual portion (identifyPortion when an
//      image is present; else use the cached standard serving) and return.
//   2. On miss (or image-only logs with no text), call legacy analyzeFood —
//      that's the only Gemini path that sees the photo, applies the tuned
//      prompt, and runs sanityClamp. The save endpoint upserts the result
//      into the Dish cache so next time it's a hit.
//
// The save endpoint reads `cacheSource` + `dishId` + `standardServingG` to
// decide whether to upsert into the Dish cache.

import { analyzeFood, type FoodAnalysis } from "./analyzeFood";
import { identifyPortion } from "./identifyFoods";
import {
  lookupDishExactOrAlias, lookupDishVector, normalizeName, type DishHit,
} from "@/lib/food/dishLookup";
import { embedOne } from "@/lib/food/embed";

export type AnalyzedMeal = FoodAnalysis & {
  analyzer: "matcher" | "legacy";
  // Cache provenance for the save endpoint's write-through path.
  cacheSource?: "dish-cache" | "gemini-dish";
  dishId?: number | null;
  standardServingG?: number;
};

const ENABLED = () => process.env.FOOD_MATCHING_ENABLED === "true";

export async function analyzeMeal(
  imageBase64: string | null,
  mimeType = "image/jpeg",
  dishName?: string,
  portionHint?: string,
): Promise<AnalyzedMeal> {
  if (!ENABLED()) {
    const legacy = await analyzeFood(imageBase64, mimeType, dishName, portionHint);
    return { ...legacy, analyzer: "legacy" };
  }

  const text = (dishName ?? "").trim();
  const portion = (portionHint ?? "").trim();

  // A stated portion is the whole point of the manual flow — the cache only
  // knows one standard serving, so honouring "2 parathas" means asking Gemini
  // rather than scaling a cached row by a guess.
  if (portion) {
    return await fallbackToLegacy(imageBase64, mimeType, text, portion);
  }

  try {
    if (text) {
      const hit = await resolveFromCache(text);
      // A cache row written before the micro columns existed can't answer for
      // sugar/sodium, and every log is supposed to carry a full nutrient
      // profile. Treat those rows as a miss: Gemini fills the gap and the
      // save endpoint's write-through backfills the cache for the next user.
      if (hit && hit.sugarG != null && hit.sodiumMg != null) {
        return await buildFromCacheHit(hit, imageBase64, mimeType);
      }
    }
    return await fallbackToLegacy(imageBase64, mimeType, text);
  } catch (e) {
    console.warn("[analyzeMeal] matcher path failed, using legacy", e);
    const legacy = await analyzeFood(imageBase64, mimeType, dishName, portionHint);
    return { ...legacy, analyzer: "legacy" };
  }
}

async function resolveFromCache(text: string): Promise<DishHit | null> {
  const cheap = await lookupDishExactOrAlias(text);
  if (cheap) return cheap;
  const norm = normalizeName(text);
  if (!norm) return null;
  const vec = await embedOne(norm);
  return await lookupDishVector(vec, norm);
}

async function buildFromCacheHit(
  hit: DishHit,
  imageBase64: string | null,
  mimeType: string,
): Promise<AnalyzedMeal> {
  const portion = imageBase64
    ? await identifyPortion(imageBase64, mimeType, hit.displayName).catch(() => null)
    : null;

  const portionG = portion?.quantity_g
    ? Math.max(1, portion.quantity_g)
    : hit.standardServingG;
  const factor = portionG / hit.standardServingG;

  return {
    meal_name: hit.displayName,
    cuisine: undefined,
    serving_size_g: portionG,
    calories_kcal: Math.round(hit.kcalPerServing * factor),
    protein_g: Math.round(hit.proteinG * factor),
    carbs_g: Math.round(hit.carbsG * factor),
    fat_g: Math.round(hit.fatG * factor),
    fiber_g: Math.round((hit.fiberG ?? 0) * factor),
    // Micros scale with the portion like everything else. A cached dish that
    // predates the micro columns returns undefined rather than 0 — the caller
    // stores null, so "we don't know" stays distinguishable from "none".
    sugar_g:   hit.sugarG   == null ? undefined : Math.round(hit.sugarG * factor),
    sodium_mg: hit.sodiumMg == null ? undefined : Math.round(hit.sodiumMg * factor),
    main_ingredients: [hit.displayName],
    confidence: "high",
    analyzer: "matcher",
    cacheSource: "dish-cache",
    dishId: hit.dishId,
    standardServingG: hit.standardServingG,
  };
}

async function fallbackToLegacy(
  imageBase64: string | null,
  mimeType: string,
  text: string,
  portionHint?: string,
): Promise<AnalyzedMeal> {
  const legacy = await analyzeFood(imageBase64, mimeType, text || undefined, portionHint);
  if (legacy.error === "not_food") {
    return { ...legacy, analyzer: "matcher" };
  }
  return {
    ...legacy,
    analyzer: "matcher",
    cacheSource: "gemini-dish",
    dishId: null,
    standardServingG: legacy.serving_size_g && legacy.serving_size_g > 0 ? legacy.serving_size_g : 200,
  };
}
