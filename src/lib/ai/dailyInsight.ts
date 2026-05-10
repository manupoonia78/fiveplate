import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { withRetry } from "./retry";

export type InsightAction = { title: string; detail?: string };
export type DailyInsight = {
  headline: string;        // 1-line "wow" hook (≤ 90 chars)
  body: string;            // 2-3 sentence diagnosis
  actions: InsightAction[];// 3 concrete next steps
  metric?: { label: string; value: string }; // supporting number
  mood: "celebrate" | "nudge" | "warn";
  generatedAt: string;     // ISO
  source: "ai" | "fallback";
};

export type InsightInput = {
  profile: {
    sex?: string | null; age?: number | null;
    heightCm?: number | null; weightKg?: number | null;
    bodyType?: string | null; activityLevel?: string | null;
    goalType?: string | null; targetWeightKg?: number | null; targetTimeWeeks?: number | null;
    isVeg?: boolean; dietaryTags?: string[];
    dailyCalories?: number | null; dailyProteinG?: number | null;
    dailyCarbsG?: number | null;   dailyFatG?: number | null;
    currentStreak?: number; longestStreak?: number;
    planSummary?: string | null;
  };
  window: {
    days: number;
    daily: { date: string; calories: number; protein: number; carbs: number; fat: number; fiber: number; sugar: number; sodium: number; meals: number }[];
    byMealType: Record<string, number>;
    topCuisines: { cuisine: string; count: number }[];
    topIngredients: { name: string; count: number }[];
    vegRatio: number;          // 0..1 of meals marked vegetarian
    daysLogged: number;        // days in window with at least 1 meal
    avgPerLoggedDay: { calories: number; protein: number; carbs: number; fat: number; fiber: number; sugar: number; sodium: number };
  };
};

function buildPrompt(i: InsightInput): string {
  const p = i.profile, w = i.window;
  const targets = `targets — kcal:${p.dailyCalories ?? "?"} protein:${p.dailyProteinG ?? "?"}g carbs:${p.dailyCarbsG ?? "?"}g fat:${p.dailyFatG ?? "?"}g`;
  return `You are a sharp, candid nutrition coach who knows Indian and global cuisines. Generate ONE personal daily insight for this user, based ONLY on the data below. The insight must feel like it was written by someone who actually looked at their plate — specific, surprising, and immediately useful.

USER PROFILE
sex:${p.sex ?? "?"} age:${p.age ?? "?"} h:${p.heightCm ?? "?"}cm w:${p.weightKg ?? "?"}kg body:${p.bodyType ?? "?"} activity:${p.activityLevel ?? "?"}
goal:${p.goalType ?? "?"} target:${p.targetWeightKg ?? "?"}kg in ${p.targetTimeWeeks ?? "?"}w · veg:${p.isVeg ? "yes" : "no"} tags:${(p.dietaryTags ?? []).join(",") || "—"}
${targets}
streak:${p.currentStreak ?? 0} (longest ${p.longestStreak ?? 0})
plan_summary: ${p.planSummary ?? "—"}

LAST ${w.days} DAYS (logged ${w.daysLogged}/${w.days} days)
avg_per_logged_day — kcal:${w.avgPerLoggedDay.calories} protein:${w.avgPerLoggedDay.protein}g carbs:${w.avgPerLoggedDay.carbs}g fat:${w.avgPerLoggedDay.fat}g fiber:${w.avgPerLoggedDay.fiber}g sugar:${w.avgPerLoggedDay.sugar}g sodium:${w.avgPerLoggedDay.sodium}mg
veg_ratio:${(w.vegRatio * 100).toFixed(0)}%
meal_type_counts:${JSON.stringify(w.byMealType)}
top_cuisines:${JSON.stringify(w.topCuisines)}
top_ingredients:${JSON.stringify(w.topIngredients)}
daily_series:${JSON.stringify(w.daily)}

GUIDELINES — read carefully:
1. Pick the SINGLE most important pattern in this data (e.g. protein consistently 40% short, sodium spiking on biryani days, no breakfasts logged 5/7 days, fiber low because all top ingredients are refined carbs, sugar load from chai/desserts, missing days breaking streak). Do not list everything.
2. The headline must mention a SPECIFIC number or food/cuisine from their data. Bad: "Try eating more protein". Good: "You're eating 62g protein — 56g short of your goal, and dal alone won't close it".
3. Body (2-3 short sentences): explain the pattern, why it matters for THIS user's goal (lose/gain/maintain/recomp), and the simplest mechanism to fix it. Reference their actual foods/cuisines when possible.
4. Actions: exactly 3, each ONE imperative sentence (≤ 90 chars), with a specific food/swap/portion — not generic advice. Examples:
   - "Add 100g paneer or 2 eggs to lunch — closes ~18g protein gap."
   - "Swap one chai-biscuit snack for roasted chana — ~10g protein, lower sugar."
   - "Log breakfast tomorrow — you've skipped it 4 of 7 days, which is why kcal looks low."
5. Mood: "celebrate" if they're crushing their goal this week, "nudge" if there's a clear gap to close, "warn" only if a real health/risk pattern (sodium > 3000mg avg, sugar > 80g avg, repeatedly far below maintenance kcal, etc.).
6. Metric: pick the ONE number that backs the insight. e.g. {"label":"avg protein","value":"62g of 110g target"} or {"label":"sodium","value":"3200mg/day — high"}.
7. If data is too thin (≤ 2 days logged or no targets set), say so honestly in the headline and body — direct them to log more or set goals — but still give 3 concrete actions.
8. Never invent numbers. Only use values from the data above.
9. Tone: warm, direct, expert. NO emojis. NO hedging ("might", "could be"). NO clichés ("listen to your body").

Return ONLY a single valid minified JSON object matching the schema.`;
}

const SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    headline: { type: SchemaType.STRING },
    body:     { type: SchemaType.STRING },
    actions: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          title:  { type: SchemaType.STRING },
          detail: { type: SchemaType.STRING },
        },
        required: ["title"],
      },
    },
    metric: {
      type: SchemaType.OBJECT,
      properties: {
        label: { type: SchemaType.STRING },
        value: { type: SchemaType.STRING },
      },
    },
    mood: { type: SchemaType.STRING, enum: ["celebrate", "nudge", "warn"] },
  },
  required: ["headline", "body", "actions", "mood"],
} as const;

export async function generateDailyInsight(input: InsightInput): Promise<DailyInsight> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fallback(input);

  try {
    const genai = new GoogleGenerativeAI(key);
    const model = genai.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.4,
        responseSchema: SCHEMA as any,
      },
    });
    const result = await withRetry(() => model.generateContent(buildPrompt(input)), { label: "dailyInsight" });
    const raw = result.response.text().trim();
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as Omit<DailyInsight, "generatedAt" | "source">;
    return {
      headline: String(parsed.headline ?? "").slice(0, 140),
      body: String(parsed.body ?? "").slice(0, 600),
      actions: (parsed.actions ?? []).slice(0, 3).map((a) => ({
        title: String(a.title ?? "").slice(0, 140),
        detail: a.detail ? String(a.detail).slice(0, 200) : undefined,
      })),
      metric: parsed.metric?.label && parsed.metric?.value
        ? { label: String(parsed.metric.label).slice(0, 40), value: String(parsed.metric.value).slice(0, 60) }
        : undefined,
      mood: parsed.mood === "celebrate" || parsed.mood === "warn" ? parsed.mood : "nudge",
      generatedAt: new Date().toISOString(),
      source: "ai",
    };
  } catch (e) {
    console.error("[dailyInsight] gemini error:", e instanceof Error ? e.message : e);
    return fallback(input);
  }
}

// Deterministic backup so the card never shows broken when Gemini is down or
// data is thin. We pick the sharpest gap we can compute locally.
function fallback(i: InsightInput): DailyInsight {
  const w = i.window, p = i.profile;
  const a = w.avgPerLoggedDay;

  if (w.daysLogged <= 1) {
    return {
      headline: "Log a few more meals to unlock real insight.",
      body: `Only ${w.daysLogged} day${w.daysLogged === 1 ? "" : "s"} of meals in the last week — not enough to spot a pattern yet. Log breakfast, lunch and dinner for 3 days and a clear picture will emerge.`,
      actions: [
        { title: "Log every meal for the next 3 days, photos help." },
        { title: "Set daily macro targets in your profile if you haven't." },
        { title: "Check back tomorrow — fresh insight refreshes daily." },
      ],
      mood: "nudge",
      generatedAt: new Date().toISOString(),
      source: "fallback",
    };
  }

  if (p.dailyProteinG && a.protein < p.dailyProteinG * 0.75) {
    const gap = Math.round(p.dailyProteinG - a.protein);
    return {
      headline: `You're averaging ${a.protein}g protein — ${gap}g below your ${Math.round(p.dailyProteinG)}g target.`,
      body: `Across the days you logged, protein landed well short. For a ${p.goalType ?? "fitness"} goal, this is the single biggest lever — fixing it usually fixes hunger and energy too.`,
      actions: [
        { title: p.isVeg ? "Add 100g paneer or 1 cup curd to one meal — ~18g protein." : "Add 1 boiled egg + 100g chicken to lunch — ~30g protein." },
        { title: "Swap one snack for roasted chana or Greek yogurt — ~10g extra." },
        { title: "Aim for protein at every meal, not just dinner." },
      ],
      metric: { label: "avg protein", value: `${a.protein}g of ${Math.round(p.dailyProteinG)}g` },
      mood: "nudge",
      generatedAt: new Date().toISOString(),
      source: "fallback",
    };
  }

  if (a.sodium > 2800) {
    return {
      headline: `Sodium is averaging ${Math.round(a.sodium)}mg/day — that's high.`,
      body: `Most of this is likely coming from restaurant food, pickles, papad, and packaged snacks. Bringing it under 2300mg/day reduces water retention and blood pressure load.`,
      actions: [
        { title: "Cut one outside/restaurant meal this week — replace with home cooking." },
        { title: "Skip pickle/papad on rice for the next 3 days." },
        { title: "Read labels on namkeen and chips — pick under 400mg per serving." },
      ],
      metric: { label: "sodium", value: `${Math.round(a.sodium)}mg/day` },
      mood: "warn",
      generatedAt: new Date().toISOString(),
      source: "fallback",
    };
  }

  return {
    headline: `Solid week — ${w.daysLogged}/7 days logged, ${a.calories} kcal/day.`,
    body: `Your logging is consistent and macros look balanced. Keep the same rhythm and lean into one small upgrade this week.`,
    actions: [
      { title: "Add a fistful of greens to one meal daily — fiber boost." },
      { title: "Pre-log tomorrow's lunch tonight — keeps the streak alive." },
      { title: "Try one new high-protein dish from a different cuisine." },
    ],
    metric: { label: "avg calories", value: `${a.calories} kcal` },
    mood: "celebrate",
    generatedAt: new Date().toISOString(),
    source: "fallback",
  };
}
