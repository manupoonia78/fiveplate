import { SchemaType } from "@google/generative-ai";
import { getGenerativeModel, hasGenAICredentials } from "./genaiClient";
import { withRetry } from "./retry";

/// Coffee analyzer. Runs when the user picks the "Log coffee" path in the
/// capture flow — the schema and clamps are tuned to a single drink, not a
/// plate of food. The detail UI shows caffeine + serving as the headline
/// numbers and asks the user for brew_method / milk_type / size as a
/// post-log "barista quiz" rather than guessing those from a photo (the
/// photo alone usually can't tell oat from whole, or v60 from filter).

export type BrewMethod =
  | "espresso" | "filter" | "pour_over" | "french_press" | "moka"
  | "aeropress" | "cold_brew" | "instant" | "turkish"
  | "south_indian_filter" | "other";

export type MilkType =
  | "none" | "whole" | "skim" | "oat" | "almond" | "soy"
  | "coconut" | "buffalo" | "other";

export type CoffeeAnalysis = {
  drink_name: string;          // "Iced latte" / "Filter coffee" / "Flat white"
  drink_name_local?: string;   // "कैपुचीनो" etc.
  serving_ml?: number;         // best guess from cup/glass
  size_label?: string;         // "small" / "medium" / "large" or "12oz"
  caffeine_mg: number;         // headline number
  calories_kcal: number;
  sugar_g?: number;
  // Soft guesses — user confirms via the barista quiz on the detail screen.
  brew_method_guess?: BrewMethod;
  milk_type_guess?: MilkType;
  confidence?: "high" | "medium" | "low";
  error?: string;
};

function buildPrompt(hint?: string, hasImage = true): string {
  const h = hint?.trim();
  const hasHint = !!h;
  return `You are a barista + nutrition expert. Identify the coffee drink and estimate ITS NUMBERS — caffeine, serving size, calories. This is NOT food: protein/carbs/fat are not the focus. Caffeine and serving are.

${hasImage
  ? (hasHint
    ? `The user has provided this hint: "${h}". Use it as context (translate/normalise if needed) but TRUST THE PHOTO for what's actually in the cup. If the photo is blurry/dark, still produce your best estimate — do NOT refuse. If the photo clearly shows a different drink than the hint, identify what's in the photo and proceed.`
    : `Identify the coffee in the photo and estimate caffeine + serving + kcal. Look at cup shape/size (espresso cup vs takeaway cup vs glass), colour (milk ratio), ice presence. If unclear, still produce a best guess — do NOT refuse.`)
  : `No photo. The user described the drink as: "${h}". Translate/normalise if needed and produce a best-guess single serving.`}

CRITICAL — caffeine reference (mg per typical serving):
- Single espresso shot (~30ml): 60-75mg
- Double espresso / doppio (~60ml): 120-150mg
- Cortado / macchiato: 60-130mg (depends on shots)
- Flat white / latte / cappuccino (small, 1 shot, ~180ml): 60-80mg
- Latte / cappuccino (medium, 2 shots, ~350ml): 120-160mg
- Americano (medium, ~350ml): 120-180mg
- Filter coffee (pour-over / drip, 240ml): 80-120mg
- South Indian filter coffee (~150ml): 60-100mg
- French press (240ml): 90-110mg
- Cold brew (240ml): 150-250mg (it's stronger than regular)
- Iced latte / iced coffee (medium, 350ml): 100-160mg
- Frappuccino / blended coffee (medium): 65-95mg (lots of milk + ice dilutes)
- Instant coffee (240ml, 1 tsp): 60-80mg
- Turkish coffee (~80ml): 50-80mg
- Decaf: 2-5mg (always note as "decaf" in drink_name)
- Mocha (medium): caffeine like a latte (80-160mg), kcal much higher from chocolate
- Chai latte: ~50mg (it's tea + milk, not coffee)
- Matcha latte: ~70mg (tea, but you may still see it logged here)

SERVING SIZE — read the cup:
- Espresso cup / demitasse: ~30-60ml
- Cortado glass: ~120-150ml
- Standard ceramic mug: ~240-300ml
- Takeaway "small": ~240ml (8oz)
- Takeaway "medium": ~350ml (12oz)
- Takeaway "large": ~470ml (16oz)
- Iced drink in tall glass with ice: 350-500ml total volume, but ~⅓ is ice

CALORIES — typical ranges (assume whole milk unless stated):
- Espresso, americano (black): 1-10 kcal
- Cortado / cappuccino / flat white (small, no sugar): 60-100 kcal
- Latte (medium, no sugar): 150-200 kcal
- Mocha (medium): 250-350 kcal
- Frappuccino / blended (medium): 250-400 kcal
- Cold brew with splash of milk: 25-40 kcal
- Filter / pour-over / black coffee: 2-5 kcal
- South Indian filter (with sugar + milk): 60-90 kcal

BREW METHOD GUESS — only set if confident, else omit:
- Crema on top + small cup → espresso
- Tall glass + ice → cold_brew or iced (use cold_brew if dark, iced+espresso if a shot is visible)
- Paper filter cone in photo → pour_over
- Plunger / press → french_press
- Stainless steel filter drip cup → south_indian_filter
- Visible foam art + small cup → espresso (latte/cappuccino base)

MILK GUESS — only set if obvious from colour/text, else omit. Default to "whole" only if the drink is clearly milky and nothing else is visible. Never invent oat/almond from a photo.

RULES:
1. Never invent numbers. If the photo is unclear, use the typical-range midpoint for whatever drink you identified.
2. Caffeine is integer milligrams. Serving is integer millilitres. Kcal is integer.
3. Decaf → caffeine 2-5mg, prepend "Decaf " to drink_name.
4. size_label: "small" / "medium" / "large" if takeaway cup, "single" / "double" if espresso shot, or omit.
5. confidence: "high" only if you can clearly read the cup type AND drink colour.
6. NO emojis. drink_name in Title Case.

Return ONLY a single valid minified JSON object matching the schema.`;
}

const SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    drink_name:        { type: SchemaType.STRING },
    drink_name_local:  { type: SchemaType.STRING },
    serving_ml:        { type: SchemaType.NUMBER },
    size_label:        { type: SchemaType.STRING },
    caffeine_mg:       { type: SchemaType.NUMBER },
    calories_kcal:     { type: SchemaType.NUMBER },
    sugar_g:           { type: SchemaType.NUMBER },
    brew_method_guess: { type: SchemaType.STRING },
    milk_type_guess:   { type: SchemaType.STRING },
    confidence:        { type: SchemaType.STRING, enum: ["high", "medium", "low"] },
  },
  required: ["drink_name", "caffeine_mg", "calories_kcal"],
} as const;

const BREW_METHODS: BrewMethod[] = [
  "espresso", "filter", "pour_over", "french_press", "moka",
  "aeropress", "cold_brew", "instant", "turkish",
  "south_indian_filter", "other",
];
const MILK_TYPES: MilkType[] = [
  "none", "whole", "skim", "oat", "almond", "soy",
  "coconut", "buffalo", "other",
];

export async function analyzeCoffee(
  imageBase64: string | null,
  mimeType = "image/jpeg",
  hint?: string,
): Promise<CoffeeAnalysis> {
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
    const prompt = buildPrompt(hint, !!imageBase64);
    const parts: any[] = imageBase64
      ? [{ inlineData: { data: imageBase64, mimeType } }, prompt]
      : [prompt];
    const result = await withRetry(() => model.generateContent(parts), { label: "analyzeCoffee" });
    const raw = result.response.text().trim();
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as CoffeeAnalysis;
    return sanityClamp(normalise(parsed, hint));
  } catch (e) {
    console.error("[analyzeCoffee] gemini error:", e instanceof Error ? e.message : e);
    return fallback(hint);
  }
}

function normalise(a: CoffeeAnalysis, hint?: string): CoffeeAnalysis {
  if ((!a.drink_name || a.drink_name.trim().length === 0) && hint?.trim()) {
    a.drink_name = hint.trim();
  }
  if (a.brew_method_guess && !BREW_METHODS.includes(a.brew_method_guess)) {
    a.brew_method_guess = undefined;
  }
  if (a.milk_type_guess && !MILK_TYPES.includes(a.milk_type_guess)) {
    a.milk_type_guess = undefined;
  }
  return a;
}

// Backstop. Caffeine ceiling is a real safety thing — a panicky model
// claiming 800mg for a single espresso is wrong and dangerous to display.
function sanityClamp(a: CoffeeAnalysis): CoffeeAnalysis {
  if (!Number.isFinite(a.caffeine_mg) || a.caffeine_mg < 0) a.caffeine_mg = 0;
  if (a.caffeine_mg > 500) a.caffeine_mg = 500;
  if (!Number.isFinite(a.calories_kcal) || a.calories_kcal < 0) a.calories_kcal = 0;
  if (a.calories_kcal > 800) a.calories_kcal = 800;
  if (a.serving_ml != null) {
    if (a.serving_ml < 20) a.serving_ml = 20;
    if (a.serving_ml > 1000) a.serving_ml = 1000;
    a.serving_ml = Math.round(a.serving_ml);
  }
  a.caffeine_mg   = Math.round(a.caffeine_mg);
  a.calories_kcal = Math.round(a.calories_kcal);
  return a;
}

function fallback(hint?: string): CoffeeAnalysis {
  // No key / Gemini down — best generic guess so the UI still works.
  return {
    drink_name: hint?.trim() || "Coffee",
    serving_ml: 240,
    size_label: "medium",
    caffeine_mg: 95,
    calories_kcal: 5,
    confidence: "low",
  };
}
