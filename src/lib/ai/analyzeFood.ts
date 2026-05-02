import { GoogleGenerativeAI } from "@google/generative-ai";

export type FoodAnalysis = {
  meal_name: string;
  meal_name_local?: string;
  cuisine?: string;
  serving_size_g?: number;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  is_vegetarian?: boolean;
  main_ingredients?: string[];
  confidence?: "high" | "medium" | "low";
  error?: string;
};

function buildPrompt(dishName?: string) {
  const hint = dishName?.trim();
  const hasHint = !!hint;
  return `You are a nutrition expert with deep knowledge of Indian, Asian, and global cuisines. Your job is to estimate macros for what's actually visible in the photo, conservatively.

${hasHint
  ? `The user has provided this hint about the dish: "${hint}".
The hint may be in any language or script (English, Hindi, Devanagari, Tamil, romanised, etc.) and may include extra context (e.g. "moms aloo paratha with butter", "गोभी की सब्जी", "leftover dal-rice"). Use it as helpful context — translate/normalise if needed — but TRUST THE PHOTO as the source of truth for what's actually in the bowl/plate. If the photo clearly shows a different dish than the hint suggests, just identify what's in the photo and proceed; do NOT raise an error.`
  : `Identify the dish in the photo, then estimate portion + macros.`}

CRITICAL — accurate macros:

Step 1: Estimate portion sizes per visible component, in grams. Standard reference:
- 1 chapati/roti ≈ 30-40g, 1 paratha ≈ 60-80g, 1 bhatura ≈ 80g, 1 dosa ≈ 100-150g
- 1 cup cooked rice (small katori) ≈ 100-120g, full plate ≈ 180-220g
- 1 katori dal/curry ≈ 120-150g (mostly water; about 25-35g actual lentils dry)
- 1 katori sabzi ≈ 100g, 1 katori curd/raita ≈ 100g
- A typical Indian thali (2 rotis + small rice + dal + sabzi + curd + salad) totals ~500-700g.

Step 2: Apply realistic per-100g protein density. Be CONSERVATIVE — when in doubt, lean low:
- Cooked rice: ~2.5g protein /100g
- Roti/chapati: ~3g /100g · paratha (with oil): ~4g /100g · naan: ~9g /100g
- Cooked dal (any): ~5-7g /100g (it's mostly water, NOT a high-protein food per gram)
- Cooked vegetable sabzi: ~2g /100g
- Curd/dahi: ~3g /100g · paneer: ~18g /100g · cheese: ~22g /100g
- Cooked chicken (no bone): ~25g /100g · cooked fish: ~22g /100g · 1 egg: ~6g
- Rajma/chana cooked: ~7-9g /100g · tofu: ~8g /100g · soya chunks cooked: ~14g /100g
- Bread slice (~30g): ~3g protein · pasta cooked: ~5g /100g

Step 3: Sanity-check the total. Realistic ranges per meal for ONE person:
- Standard veg Indian thali (no paneer/no eggs): 12-22g protein. NEVER above ~25g unless you can clearly see paneer/dal-heavy/eggs/meat.
- Dal-rice meal: 12-18g protein.
- Veg meal with paneer (½ katori): 22-30g protein.
- Non-veg meal with visible chicken/fish/egg: 25-45g protein depending on portion.
- Snack / 1 paratha / 1 dosa with chutney: 5-12g protein.
- Smoothie / drink: 0-5g protein (unless protein powder is clearly named in the hint).

If your protein number is above the typical range for that dish category, you're almost certainly overestimating — recheck portion sizes and reduce. Do NOT round up; round down or to the nearest sensible value.

Calories must roughly match: protein_g*4 + carbs_g*4 + fat_g*9 ≈ calories_kcal (within ~10%).

Return ONLY a single valid minified JSON object — no prose, no markdown.

Schema:
{
  "meal_name": string,           // best English name for what's actually in the photo (use the user's hint to disambiguate or pick a regional name when helpful)
  "meal_name_local": string,     // local script if applicable, else ""
  "cuisine": string,             // e.g. "Indian", "Italian"
  "serving_size_g": number,      // total estimated grams of food visible in image
  "calories_kcal": number,       // integer
  "protein_g": number,           // integer; conservative estimate per the rules above
  "carbs_g": number,
  "fat_g": number,
  "fiber_g": number,
  "sugar_g": number,
  "sodium_mg": number,
  "is_vegetarian": boolean,
  "main_ingredients": string[],  // up to 5
  "confidence": "high" | "medium" | "low"
}

ONLY return an error object if the image is not food at all: {"error":"not_food"}.
Never return any other error type — always make your best estimate from the photo.`;
}

export async function analyzeFood(
  imageBase64: string,
  mimeType = "image/jpeg",
  dishName?: string,
): Promise<FoodAnalysis> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return mockAnalysis(dishName);

  try {
    const genai = new GoogleGenerativeAI(key);
    const model = genai.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    });
    const result = await model.generateContent([
      { inlineData: { data: imageBase64, mimeType } },
      buildPrompt(dishName),
    ]);
    const raw = result.response.text().trim();
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as FoodAnalysis;

    if (dishName && !parsed.error && (!parsed.meal_name || parsed.meal_name.trim().length === 0)) {
      parsed.meal_name = dishName;
    }
    if (!parsed.error) sanityClamp(parsed);
    return parsed;
  } catch (e) {
    console.error("[analyzeFood] gemini error:", e instanceof Error ? e.message : e);
    // Don't silently mask errors with mock data when a key is configured —
    // re-throw so the API route can return a real error and the UI can show "try again".
    throw e;
  }
}

// Backstop against AI overestimation. We don't try to be clever here — we
// just cap protein at what a single human-sized meal can plausibly contain
// given the visible portion size, and re-balance calories so the macro
// arithmetic isn't internally contradictory.
function sanityClamp(a: FoodAnalysis): void {
  // Protein density ceiling: even mostly-meat meals rarely exceed ~12g
  // protein per 100g of plated food. Vegetarian meals top out lower.
  const grams = Number.isFinite(a.serving_size_g) && a.serving_size_g! > 0 ? a.serving_size_g! : 400;
  const isVeg = a.is_vegetarian === true;
  const maxDensity = isVeg ? 0.08 : 0.13; // g protein / g food
  const proteinCap = Math.min(80, Math.round(grams * maxDensity));
  if (typeof a.protein_g === "number" && a.protein_g > proteinCap) {
    a.protein_g = proteinCap;
  }
  // Floor at 0.
  if (a.protein_g < 0) a.protein_g = 0;
  if (a.carbs_g < 0) a.carbs_g = 0;
  if (a.fat_g < 0) a.fat_g = 0;

  // If macros + calories disagree by more than ~15%, trust the macros and
  // recompute calories. Models sometimes anchor calories first then make
  // macros up; we'd rather the visible food drive the calorie number.
  const macroKcal = a.protein_g * 4 + a.carbs_g * 4 + a.fat_g * 9;
  if (macroKcal > 0) {
    const stated = a.calories_kcal || 0;
    if (stated <= 0 || Math.abs(stated - macroKcal) / macroKcal > 0.15) {
      a.calories_kcal = Math.round(macroKcal);
    }
  }
}

function mockAnalysis(dishName?: string): FoodAnalysis {
  return {
    meal_name: dishName?.trim() || "Mixed Plate",
    cuisine: "Indian",
    serving_size_g: 350,
    calories_kcal: 520,
    protein_g: 22,
    carbs_g: 65,
    fat_g: 18,
    fiber_g: 7,
    sugar_g: 9,
    sodium_mg: 720,
    is_vegetarian: true,
    main_ingredients: ["rice", "lentils", "vegetables"],
    confidence: "low",
  };
}
