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
// Output shape preserves the `items` array (single item) so the save
// endpoint's existing per-item write-through keeps working.

import { analyzeFood, type FoodAnalysis } from "./analyzeFood";
import { identifyPortion } from "./identifyFoods";
import {
  lookupDishExactOrAlias, lookupDishVector, normalizeName, type DishHit,
} from "@/lib/food/dishLookup";
import { embedOne } from "@/lib/food/embed";

export type ItemSource = "dish-cache" | "gemini-dish" | "none";

export type AnalyzedItem = {
  geminiName: string;
  displayName: string;
  quantityG: number;
  quantityDescription?: string;
  identifyConfidence: number;
  source: ItemSource;
  dishId: number | null;
  foodId: null;
  standardServingG: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
};

export type AnalyzedMeal = FoodAnalysis & {
  items?: AnalyzedItem[];
  analyzer: "matcher" | "legacy";
  hasGeminiFallback?: boolean;
  needsConfirmation?: boolean;
};

const ENABLED = () => process.env.FOOD_MATCHING_ENABLED === "true";

export async function analyzeMeal(
  imageBase64: string | null,
  mimeType = "image/jpeg",
  dishName?: string,
  _opts: { userId?: string } = {},
): Promise<AnalyzedMeal> {
  if (!ENABLED()) {
    const legacy = await analyzeFood(imageBase64, mimeType, dishName);
    return { ...legacy, analyzer: "legacy" };
  }

  const text = (dishName ?? "").trim();

  try {
    if (text) {
      const hit = await resolveFromCache(text);
      if (hit) {
        return await buildFromCacheHit(hit, text, imageBase64, mimeType);
      }
    }
    return await fallbackToLegacy(imageBase64, mimeType, text);
  } catch (e) {
    console.warn("[analyzeMeal] matcher path failed, using legacy", e);
    const legacy = await analyzeFood(imageBase64, mimeType, dishName);
    return { ...legacy, analyzer: "legacy" };
  }
}

async function resolveFromCache(text: string): Promise<DishHit | null> {
  const cheap = await lookupDishExactOrAlias(text);
  if (cheap) return cheap;
  const norm = normalizeName(text);
  if (!norm) return null;
  const vec = await embedOne(norm);
  return await lookupDishVector(vec);
}

async function buildFromCacheHit(
  hit: DishHit,
  rawQuery: string,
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

  const item: AnalyzedItem = {
    geminiName: rawQuery,
    displayName: hit.displayName,
    quantityG: portionG,
    quantityDescription: portion?.quantity_description ?? hit.servingLabel ?? undefined,
    identifyConfidence: portion?.confidence ?? hit.similarity,
    source: "dish-cache",
    dishId: hit.dishId,
    foodId: null,
    standardServingG: hit.standardServingG,
    caloriesKcal: round1(hit.kcalPerServing * factor),
    proteinG: round1(hit.proteinG * factor),
    carbsG: round1(hit.carbsG * factor),
    fatG: round1(hit.fatG * factor),
    fiberG: round1((hit.fiberG ?? 0) * factor),
  };

  return {
    meal_name: hit.displayName,
    serving_size_g: portionG,
    calories_kcal: Math.round(item.caloriesKcal),
    protein_g: Math.round(item.proteinG),
    carbs_g: Math.round(item.carbsG),
    fat_g: Math.round(item.fatG),
    fiber_g: Math.round(item.fiberG),
    main_ingredients: [hit.displayName],
    confidence: "high",
    analyzer: "matcher",
    items: [item],
    hasGeminiFallback: false,
    needsConfirmation: false,
  };
}

async function fallbackToLegacy(
  imageBase64: string | null,
  mimeType: string,
  text: string,
): Promise<AnalyzedMeal> {
  const legacy = await analyzeFood(imageBase64, mimeType, text || undefined);
  if (legacy.error === "not_food") {
    return { ...legacy, analyzer: "matcher" };
  }

  // Build a single-item summary so the save endpoint can write the result
  // into the Dish cache (source='gemini-dish' triggers upsertDish there).
  const grams = legacy.serving_size_g ?? 0;
  const item: AnalyzedItem = {
    geminiName: text || legacy.meal_name,
    displayName: legacy.meal_name,
    quantityG: grams,
    quantityDescription: undefined,
    identifyConfidence: legacy.confidence === "high" ? 0.9 : legacy.confidence === "low" ? 0.5 : 0.7,
    source: "gemini-dish",
    dishId: null,
    foodId: null,
    standardServingG: grams > 0 ? grams : 200,
    caloriesKcal: legacy.calories_kcal,
    proteinG: legacy.protein_g,
    carbsG: legacy.carbs_g,
    fatG: legacy.fat_g,
    fiberG: legacy.fiber_g ?? 0,
  };

  return {
    ...legacy,
    analyzer: "matcher",
    items: [item],
    hasGeminiFallback: true,
    needsConfirmation: false,
  };
}

function round1(n: number) { return Math.round(n * 10) / 10; }
