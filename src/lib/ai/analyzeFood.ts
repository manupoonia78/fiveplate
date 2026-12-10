import { SchemaType } from "@google/generative-ai";
import { getGenerativeModel, hasGenAICredentials } from "./genaiClient";
import { withRetry } from "./retry";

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

function buildPrompt(dishName?: string, hasImage = true, portionHint?: string) {
  const hint = dishName?.trim();
  const hasHint = !!hint;
  const portion = portionHint?.trim();
  const portionBlock = portion
    ? `

PORTION (stated by the user): "${portion}".
This is the amount they actually ate — treat it as authoritative and size every
number to it. It may be a count ("2 rotis", "3 idlis"), a vessel ("1 katori",
"a large bowl", "half plate"), a weight ("250g"), or vague ("small"). Convert it
to grams using the reference table below, put that number in serving_size_g, and
scale calories, macros AND micronutrients to it. Do not silently substitute a
"standard" serving.`
    : "";
  return `You are a nutrition expert with deep knowledge of Indian, Asian, and global cuisines. Your job is to estimate macros${hasImage ? " for what's actually visible in the photo" : " for the dish the user describes"}, conservatively.${portionBlock}

${hasImage
  ? (hasHint
    ? `The user has provided this hint about the dish: "${hint}".
The hint may be in any language or script (English, Hindi, Devanagari, Tamil, romanised, etc.) and may include extra context (e.g. "moms aloo paratha with butter", "गोभी की सब्जी", "leftover dal-rice"). Use it as helpful context — translate/normalise if needed — but TRUST THE PHOTO as the source of truth for what's actually in the bowl/plate. If the photo is blurry, dark, low-quality, or hard to read, STILL produce your best estimate from the hint — do NOT refuse. If the photo clearly shows a different dish than the hint suggests, just identify what's in the photo and proceed; do NOT raise an error.`
    : `Identify the dish in the photo, then estimate portion + macros. If the photo is blurry, dark, or hard to read, still produce your best guess from whatever cues you can see (colour, shape, container) — do NOT refuse.`)
  : `No photo was provided. The user described the dish as: "${hint}".
The description may be in any language or script (English, Hindi, Devanagari, Tamil, romanised, etc.) and may include extra context (e.g. "1 chapati and dal", "मम्मी के आलू पराठे"). Translate/normalise if needed and produce your best estimate of a typical single serving of that dish. Do NOT refuse — if the description is vague, assume a standard single-person serving.`}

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
- Maggi/instant noodles cooked: ~3g /100g (a typical single packet ≈ 70-80g dry, ~200-250g cooked → only 5-7g protein TOTAL — adding veggies barely changes this)
- Poha/upma cooked: ~3g /100g · idli (1 piece ~40g): ~2g · vada: ~4g /100g
- Samosa (1, ~70g): ~4g · pakora (100g): ~5g · French fries (100g): ~3g
- Most snacks/junk food: 2-5g per 100g unless cheese/meat is clearly visible

Step 3: Sanity-check the total. Realistic ranges per meal for ONE person:
- Standard veg Indian thali (no paneer/no eggs): 8-16g protein. NEVER above ~18g unless you can clearly see paneer/dal-heavy/eggs/meat.
- Dal-rice meal: 9-14g protein.
- Veg meal with paneer (½ katori): 18-26g protein.
- Non-veg meal with visible chicken/fish/egg: 25-45g protein depending on portion.
- Snack / 1 paratha / 1 dosa with chutney: 5-12g protein.
- Smoothie / drink: 0-5g protein (unless protein powder is clearly named in the hint).

If your protein number is above the typical range for that dish category, you're almost certainly overestimating — recheck portion sizes and reduce. Do NOT round up; round down or to the nearest sensible value.

CONFIDENCE DISCIPLINE — read this carefully:
- Set confidence to "high" ONLY if the dish is clearly identifiable AND the portion is unambiguous (e.g. a labelled menu plate or you can count rotis/eggs/pieces).
- For anything else default to "medium" or "low".
- When confidence is medium or low, you are systematically overestimating protein. Before answering, take your protein number and multiply by 0.8 (medium) or 0.65 (low). Round to integer. This correction is MANDATORY — submit the corrected number.
- Examples of common overshoots: maggi/instant noodles (real ~5-7g, not 10-12g), plain dosa with chutney (real ~5-7g, not 10g), bowl of poha (real ~5-8g, not 12g), single paratha (real ~6-8g, not 10g).

Step 4 (REQUIRED self-check before answering): compute protein_g*4 + carbs_g*4 + fat_g*9. This MUST be within 10% of calories_kcal. If it isn't, fix the macros first (most often: carbs or fat is wrong), then recompute calories. Never submit numbers that fail this check.

Worked example — a typical home thali (1 roti ~35g, ½ katori dal ~120g, ½ katori sabzi ~80g, ½ katori rice ~100g, ¼ katori curd ~50g, total ~385g):
{"meal_name":"Veg thali","cuisine":"Indian","serving_size_g":385,"calories_kcal":520,"protein_g":15,"carbs_g":78,"fat_g":14,"fiber_g":8,"is_vegetarian":true,"confidence":"medium"}
Note: 15*4 + 78*4 + 14*9 = 498, within 10% of 520. ✓

MICRONUTRIENTS ARE NOT OPTIONAL. fiber_g, sugar_g and sodium_mg must ALWAYS be
present and must always be your best estimate for this portion — never omit them,
never return 0 as a placeholder for "unknown". Reference points:
- Sodium is dominated by added salt: home-cooked Indian mains ~400-800mg per
  serving, restaurant/takeaway 800-1600mg, packaged noodles/chips 700-1200mg,
  plain rice/roti/fruit <50mg.
- Sugar means total sugars including what's naturally in fruit and dairy: plain
  savoury mains 1-5g, curd/milk-based 8-12g, desserts/sweet drinks 20-45g.
- Fiber tracks whole grains, legumes, vegetables and fruit: refined-carb dishes
  1-3g, mixed thali 6-10g, legume-heavy or salad-heavy plates 10-15g.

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

// Phrases Gemini sometimes sneaks into meal_name when it's effectively
// refusing — even though we forbid non-food errors. We treat these as a
// failed analysis rather than letting the refusal end up as the saved
// meal name.
const REFUSAL_RE = /\b(can(?:'|no)?t|cannot|unable|sorry|apolog|refuse|don'?t (?:have|see)|no (?:image|food)|not (?:able|possible)|insufficient|too (?:blurry|dark|unclear)|please (?:provide|upload))\b/i;

function looksLikeRefusal(a: FoodAnalysis): boolean {
  const name = (a.meal_name || "").toLowerCase();
  if (!name) return false;
  if (REFUSAL_RE.test(name)) return true;
  // A real meal name is short. A 60+ char "name" is almost always prose.
  if (name.length > 60) return true;
  return false;
}

export async function analyzeFood(
  imageBase64: string | null,
  mimeType = "image/jpeg",
  dishName?: string,
  portionHint?: string,
): Promise<FoodAnalysis> {
  if (!hasGenAICredentials()) return mockAnalysis(dishName);
  if (!imageBase64 && !dishName?.trim()) {
    throw new Error("analyzeFood requires either an image or a dish name");
  }

  try {
    const model = getGenerativeModel({
      model: "gemini-3.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        // Greedy decoding — for a numeric estimation task we want the model's
        // single best answer, not a sample.
        temperature: 0,
        topP: 0.1,
        // Strict typed schema. The lite model is more prone to drifting into
        // free-form prose without this — pinning the shape stops that.
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            meal_name:        { type: SchemaType.STRING },
            meal_name_local:  { type: SchemaType.STRING },
            cuisine:          { type: SchemaType.STRING },
            serving_size_g:   { type: SchemaType.NUMBER },
            calories_kcal:    { type: SchemaType.NUMBER },
            protein_g:        { type: SchemaType.NUMBER },
            carbs_g:          { type: SchemaType.NUMBER },
            fat_g:            { type: SchemaType.NUMBER },
            fiber_g:          { type: SchemaType.NUMBER },
            sugar_g:          { type: SchemaType.NUMBER },
            sodium_mg:        { type: SchemaType.NUMBER },
            is_vegetarian:    { type: SchemaType.BOOLEAN },
            main_ingredients: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
            confidence:       { type: SchemaType.STRING, enum: ["high", "medium", "low"] },
            error:            { type: SchemaType.STRING },
          },
          // Micros are required at the schema level too, not just in the
          // prose — the model drops optional numeric fields under load and
          // that's exactly how sugar/sodium went missing on half the logs.
          required: [
            "meal_name", "calories_kcal", "protein_g", "carbs_g", "fat_g",
            "fiber_g", "sugar_g", "sodium_mg",
          ],
        },
      },
    });
    const prompt = buildPrompt(dishName, !!imageBase64, portionHint);
    const parts: any[] = imageBase64
      ? [{ inlineData: { data: imageBase64, mimeType } }, prompt]
      : [prompt];
    const result = await withRetry(() => model.generateContent(parts), { label: "analyzeFood" });
    const raw = result.response.text().trim();
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as FoodAnalysis;

    if (!parsed.error && looksLikeRefusal(parsed)) {
      // If we have a hint, we can still produce a useful estimate from
      // text alone — retry without the photo.
      if (dishName?.trim() && imageBase64) {
        console.warn("[analyzeFood] gemini refused on image; retrying with text-only");
        return analyzeFood(null, mimeType, dishName, portionHint);
      }
      throw new Error("gemini_refused");
    }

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
  // Layer 1: confidence-based haircut. We've measured the model overshooting
  // protein by ~15-25% on medium/low-confidence calls (e.g. claiming 10g for
  // a single bowl of maggi). Pull the number down before any other clamp so
  // density caps apply to the corrected value.
  if (typeof a.protein_g === "number" && a.protein_g > 0) {
    const haircut = a.confidence === "low" ? 0.65 : a.confidence === "medium" ? 0.8 : 1;
    if (haircut < 1) a.protein_g = Math.round(a.protein_g * haircut);
  }

  // Layer 2: beverage ceiling. Drinks (coffee, latte, smoothie, juice, chai,
  // lassi…) sit far below solid-food protein density and the model routinely
  // overshoots them — claiming 25g for a Spanish iced latte that has ~5g.
  // Cap drinks hard regardless of stated grams unless protein powder is
  // explicitly named in the ingredients/dish hint.
  const grams = Number.isFinite(a.serving_size_g) && a.serving_size_g! > 0 ? a.serving_size_g! : 400;
  if (looksLikeBeverage(a)) {
    const hasProteinAdd = mentionsProtein(a);
    const drinkCap = hasProteinAdd ? 30 : 8;
    if (typeof a.protein_g === "number" && a.protein_g > drinkCap) {
      a.protein_g = drinkCap;
    }
  }

  // Layer 3: protein density ceiling per gram of plated food. Real-world
  // Indian veg thalis sit at 0.03-0.04 g/g; non-veg rarely above 0.10. The
  // caps below leave headroom for paneer/meat-heavy plates without letting
  // models drift further.
  const isVeg = a.is_vegetarian === true;
  const maxDensity = isVeg ? 0.04 : 0.10; // g protein / g food
  const proteinCap = Math.min(75, Math.round(grams * maxDensity));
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

// Beverage detector. Hits the dish name, local name, and the up-to-5
// `main_ingredients`. We deliberately keep the list tight — false positives
// here cap real-food protein, which is worse than letting one weird drink
// slip past.
const BEVERAGE_RE = /\b(latte|cappuccino|espresso|americano|mocha|macchiato|frappe|frappuccino|iced coffee|cold brew|coffee|chai|tea|matcha|smoothie|shake|milkshake|lassi|juice|cola|soda|lemonade|kombucha|cocktail|mojito|beer|wine|drink|beverage)\b/i;
const PROTEIN_ADD_RE = /\b(protein|whey|casein|isolate|mass gainer|peanut butter|almond butter)\b/i;

function looksLikeBeverage(a: FoodAnalysis): boolean {
  const hay = [a.meal_name, a.meal_name_local, ...(a.main_ingredients ?? [])]
    .filter(Boolean).join(" ").toLowerCase();
  return BEVERAGE_RE.test(hay);
}

function mentionsProtein(a: FoodAnalysis): boolean {
  const hay = [a.meal_name, a.meal_name_local, ...(a.main_ingredients ?? [])]
    .filter(Boolean).join(" ").toLowerCase();
  return PROTEIN_ADD_RE.test(hay);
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
