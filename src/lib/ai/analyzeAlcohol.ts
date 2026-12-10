import { SchemaType } from "@google/generative-ai";
import { getGenerativeModel, hasGenAICredentials } from "./genaiClient";
import { withRetry } from "./retry";

/*
 * Alcohol analyzer — the third capture path.
 *
 * Coffee's headline number is caffeine. Food's headline is macros. For a
 * drink, the two numbers that actually matter are the *calories* (they're
 * substantial, they're liquid, and nobody counts them) and the *ethanol*,
 * because that's what the body has to process and what every health
 * guideline is written in terms of.
 *
 * We return ethanol three ways because the world can't agree:
 *   alcohol_g       — grams of pure ethanol. The physical truth.
 *   standard_drinks — US standard drink = 14g ethanol.
 *   uk_units        — UK unit = 8g ethanol. (ml × ABV% ÷ 1000)
 * The UI shows units; the Body advisories work in grams.
 *
 * Macros: alcohol itself is 7 kcal/g and is not a macro we log as fat/carb.
 * We report carbs and sugar separately (beer and cocktails carry real
 * amounts) and let calories carry the ethanol energy.
 */

export type AlcoholCategory =
  | "beer" | "wine" | "spirit" | "cocktail" | "cider" | "sake" | "seltzer" | "other";

export type AlcoholAnalysis = {
  drink_name: string;         // "Draught lager", "Old Fashioned", "Red wine"
  drink_name_local?: string;
  category: AlcoholCategory;
  serving_ml: number;
  size_label?: string;        // "pint", "half pint", "small glass", "single", "double"
  abv_pct: number;            // 0-60
  alcohol_g: number;          // grams of ethanol in the serving
  standard_drinks: number;    // US standard drinks (14g each)
  uk_units: number;           // UK units (8g each)
  calories_kcal: number;
  carbs_g?: number;
  sugar_g?: number;
  confidence?: "high" | "medium" | "low";
};

function buildPrompt(hint?: string, hasImage = true): string {
  const h = hint?.trim();
  return `You are a bartender with a nutrition background. Identify the alcoholic drink and estimate its serving size, ABV, ethanol content and calories. Macros are secondary — ethanol and calories are the point.

${hasImage
  ? (h
    ? `The user typed this hint: "${h}". Use it as context but TRUST THE PHOTO. Read the glassware: a pint glass, a stemmed wine glass, a tumbler with ice, a coupe, a bottle, a can.`
    : `Identify the drink from the photo. Read the glassware to get the serving size right — that matters more than the exact brand.`)
  : `No photo. The user described the drink as: "${h}". Produce a best-guess single serving.`}

SERVING SIZES — read the glass:
- Pint (UK/IE): 568ml · US pint: 473ml · half pint: 284ml
- Beer bottle: 330ml · beer can: 330ml or 500ml · "tallboy": 500ml
- Wine, standard pour: 150ml · large pour: 250ml · small: 125ml · bottle: 750ml
- Spirit single (UK): 25ml · double: 50ml · US shot: 44ml
- Cocktail (served up, coupe/martini glass): 90-150ml total liquid
- Cocktail (on the rocks, tumbler): 120-200ml liquid excluding ice
- Highball (gin & tonic, whisky soda, tall glass): 250-330ml total
- Sake, small cup (ochoko): 50ml · carafe (tokkuri): 180ml
- Hard seltzer can: 330ml

ABV REFERENCE (%):
- Lager / pilsner: 4-5 · IPA: 5.5-7 · stout: 4-8 · light beer: 3.5-4.2
- Wheat beer: 5 · strong/Belgian ale: 7-10
- Red wine: 13-14.5 · white wine: 11-13 · rosé: 11-12.5 · prosecco/champagne: 11-12
- Fortified (port, sherry): 17-20
- Whisky / vodka / gin / rum / tequila: 40 (cask strength up to 60)
- Liqueurs (Baileys, Kahlúa, Aperol): 15-25
- Sake: 15 · cider: 4.5-6 · hard seltzer: 4-5
- Cocktails: compute from the spirit content, typically 1.5-3 units of 40% spirit

CALORIES:
- Ethanol is 7 kcal per gram — that alone is most of a spirit's calories.
- Lager, pint (568ml, 4.5%): 200-230 kcal · bottle (330ml): 130-150
- IPA, pint: 250-300 · stout, pint: 200-250 · light beer, bottle: 95-110
- Red/white wine, 150ml: 120-130 · prosecco, 125ml: 90-100
- Spirit, 25ml single, neat: 55-65 · with sugar-free mixer: same · with regular cola: +45
- Gin & tonic (25ml gin + 150ml tonic): 115-130
- Margarita: 200-280 · mojito: 180-220 · old fashioned: 150-180 · piña colada: 400-500
- Cream liqueur, 50ml: 150-160

CARBS / SUGAR:
- Spirits neat: 0 carbs, 0 sugar
- Dry wine: 2-4g carbs, ~1g sugar per 150ml · sweet wine: 8-15g
- Lager, pint: 15-18g carbs · stout: 20-25g · light beer: 3-6g
- Cocktails with juice/syrup: 15-40g carbs, most of it sugar
- Hard seltzer: 2g carbs

ARITHMETIC — do this exactly, do not eyeball it:
  alcohol_g       = serving_ml × (abv_pct / 100) × 0.789
  standard_drinks = alcohol_g / 14
  uk_units        = alcohol_g / 8
Round alcohol_g to one decimal, drinks/units to one decimal, ml and kcal to integers.

RULES:
1. If it's a non-alcoholic version (0.0%, "alcohol-free", "NA beer"), set abv_pct to 0.5 or 0, compute ethanol from that, and say so in drink_name.
2. Never inflate ABV to be safe — an overestimate that tells someone they drank more than they did is as wrong as an underestimate.
3. If several drinks are visible, analyse ONE serving of the drink in focus.
4. confidence: "high" only when you can identify both the drink type and the glass size.
5. NO emojis. drink_name in Title Case, no brand names unless clearly legible on the label.

Return ONLY a single valid minified JSON object matching the schema.`;
}

const SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    drink_name:       { type: SchemaType.STRING },
    drink_name_local: { type: SchemaType.STRING },
    category:         { type: SchemaType.STRING, enum: ["beer", "wine", "spirit", "cocktail", "cider", "sake", "seltzer", "other"] },
    serving_ml:       { type: SchemaType.NUMBER },
    size_label:       { type: SchemaType.STRING },
    abv_pct:          { type: SchemaType.NUMBER },
    alcohol_g:        { type: SchemaType.NUMBER },
    standard_drinks:  { type: SchemaType.NUMBER },
    uk_units:         { type: SchemaType.NUMBER },
    calories_kcal:    { type: SchemaType.NUMBER },
    carbs_g:          { type: SchemaType.NUMBER },
    sugar_g:          { type: SchemaType.NUMBER },
    confidence:       { type: SchemaType.STRING, enum: ["high", "medium", "low"] },
  },
  required: ["drink_name", "category", "serving_ml", "abv_pct", "calories_kcal"],
} as const;

const CATEGORIES: AlcoholCategory[] = [
  "beer", "wine", "spirit", "cocktail", "cider", "sake", "seltzer", "other",
];

export async function analyzeAlcohol(
  imageBase64: string | null,
  mimeType = "image/jpeg",
  hint?: string,
): Promise<AlcoholAnalysis> {
  if (!hasGenAICredentials()) return fallback(hint);

  try {
    const model = getGenerativeModel({
      model: "gemini-3.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
        responseSchema: SCHEMA as any,
      },
    });
    const p = buildPrompt(hint, !!imageBase64);
    const parts: any[] = imageBase64
      ? [{ inlineData: { data: imageBase64, mimeType } }, p]
      : [p];
    const result = await withRetry(() => model.generateContent(parts), { label: "analyzeAlcohol" });
    const cleaned = result.response.text().trim()
      .replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/, "");
    return clamp(JSON.parse(cleaned) as AlcoholAnalysis, hint);
  } catch (e) {
    console.error("[analyzeAlcohol] gemini error:", e instanceof Error ? e.message : e);
    return fallback(hint);
  }
}

/**
 * Clamp to physically possible values and — importantly — recompute the
 * ethanol figures ourselves. The model does the identification; arithmetic is
 * not something we should be trusting a language model with when the output
 * is a health number the user will act on.
 */
function clamp(a: AlcoholAnalysis, hint?: string): AlcoholAnalysis {
  const name = (a.drink_name ?? "").trim() || hint?.trim() || "Drink";
  const category = CATEGORIES.includes(a.category) ? a.category : "other";

  let ml = Number(a.serving_ml);
  if (!Number.isFinite(ml) || ml <= 0) ml = 330;
  ml = Math.round(Math.min(1000, Math.max(20, ml)));

  let abv = Number(a.abv_pct);
  if (!Number.isFinite(abv) || abv < 0) abv = 0;
  abv = Math.min(60, abv);

  // Ethanol density is 0.789 g/ml.
  const alcoholG = Math.round(ml * (abv / 100) * 0.789 * 10) / 10;

  let kcal = Number(a.calories_kcal);
  if (!Number.isFinite(kcal) || kcal < 0) kcal = 0;
  // Floor at the ethanol's own energy — a drink cannot contain less energy
  // than the alcohol in it.
  kcal = Math.max(kcal, alcoholG * 7);
  kcal = Math.round(Math.min(1200, kcal));

  const num = (v: unknown, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(Math.min(max, n) * 10) / 10 : undefined;
  };

  return {
    drink_name: name.slice(0, 80),
    drink_name_local: a.drink_name_local?.slice(0, 80),
    category,
    serving_ml: ml,
    size_label: a.size_label?.slice(0, 20),
    abv_pct: Math.round(abv * 10) / 10,
    alcohol_g: alcoholG,
    standard_drinks: Math.round((alcoholG / 14) * 10) / 10,
    uk_units: Math.round((alcoholG / 8) * 10) / 10,
    calories_kcal: kcal,
    carbs_g: num(a.carbs_g, 100),
    sugar_g: num(a.sugar_g, 100),
    confidence: a.confidence === "high" || a.confidence === "low" ? a.confidence : "medium",
  };
}

function fallback(hint?: string): AlcoholAnalysis {
  // A 330ml 5% beer — the median drink on earth. Marked low confidence so the
  // UI pushes the user to correct it.
  const alcoholG = Math.round(330 * 0.05 * 0.789 * 10) / 10;
  return {
    drink_name: hint?.trim() || "Drink",
    category: "beer",
    serving_ml: 330,
    size_label: "bottle",
    abv_pct: 5,
    alcohol_g: alcoholG,
    standard_drinks: Math.round((alcoholG / 14) * 10) / 10,
    uk_units: Math.round((alcoholG / 8) * 10) / 10,
    calories_kcal: 140,
    carbs_g: 11,
    confidence: "low",
  };
}
