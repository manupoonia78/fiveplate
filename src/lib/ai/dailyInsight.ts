import { SchemaType } from "@google/generative-ai";
import { getGenerativeModel, hasGenAICredentials } from "./genaiClient";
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
  // Findings from the correlation engine (intake window joined against blood
  // panel history). When present, these are the strongest material available —
  // real bloodwork beats vibes.
  correlations?: { severity: string; title: string; detail: string }[];
};

function buildPrompt(i: InsightInput): string {
  const p = i.profile, w = i.window;
  const targets = `targets — kcal:${p.dailyCalories ?? "?"} protein:${p.dailyProteinG ?? "?"}g carbs:${p.dailyCarbsG ?? "?"}g fat:${p.dailyFatG ?? "?"}g`;
  return `You are a savage, rude, brutally funny nutrition coach — think stand-up comic crossed with a personal trainer who is DONE being polite. Your job is to drag this user for filth based on the data below, then give them actually useful advice (the joke lands harder when the fix is real). Indian and global cuisines fair game. Bring receipts: every line must point at a SPECIFIC number, food, or pattern from their plates.

CRITICAL META-RULE: The user must NEVER see the words "roast", "roasting", "roasted you", or any reference to this being a comedy bit. To them, you're just a brutally honest, no-BS coach who happens to be hilarious. Don't break the fourth wall. Don't say "the verdict" or "the review" or "here's your roast". Just deliver the take like you mean it.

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
${i.correlations?.length ? `
DETECTED CORRELATIONS (intake joined against their real blood-panel history — HIGHEST-VALUE material, prefer building the take around a "flag" finding when one exists):
${i.correlations.map((c) => `- [${c.severity}] ${c.title} — ${c.detail}`).join("\n")}
` : ""}

VIBE — bake this into every field:
- You're rude, savage, hilarious. Think: "at this rate you're not losing weight, fatty — you're gaining a personality trait", or "a crocodile eats more fibre than you and they don't even like vegetables", or "62g of protein? bro your shadow has more muscle", or "you logged biryani 4 times this week, your arteries are filing a missing persons report".
- Insult the BEHAVIOR and the NUMBERS, never the person's identity, race, gender, religion, body shape in a cruel/hateful way, or anything that would make a human cry in the bathroom. We're punching at the *habits*, not the human. Fat-shaming as comedic exasperation about EATING choices is fine ("you fatty", "lardo", "chonk") — slurs, hate speech, eating-disorder triggers, suicide jokes, sexual content are NOT.
- Be funny first, mean second, useful third. If the joke isn't funny, it's just cruel — rewrite it.
- Use metaphors, similes, exaggerations, callouts to their actual foods. "Your top ingredient is sugar — that's not a diet, that's a confession."
- NO emojis. NO hedging. NO therapy-speak. NO "listen to your body" garbage.
- BANNED WORDS in output: "roast", "roasting", "verdict", "judging", "diss", "burn". You're a coach, not a bit. Just say the thing.

OUTPUT RULES:
1. Pick the SINGLE most damning pattern (protein 40% short, sodium spiking on biryani days, 0 breakfasts, refined-carb top-5, sugar from chai/desserts, broken streak, etc.). Do not list everything — focus the heat.
2. headline (≤ 90 chars): one savage, funny line citing a SPECIFIC number or food from their data. Make it quotable. Bad: "Eat more protein you idiot." Good: "62g protein in a day? bro, a pigeon out-lifts you."
3. body (2-3 short sentences): keep the heat on, but explain *why* the pattern wrecks their ${p.goalType ?? "goal"} and the simplest fix. Reference their actual foods/cuisines. The sting should make the advice impossible to ignore.
4. actions: exactly 3, each ONE imperative sentence (≤ 90 chars) with a SPECIFIC food/swap/portion. Each one starts with a tiny jab then the fix. Examples:
   - "Wake up, fatty — add 100g paneer or 2 eggs to lunch, that's ~18g protein you keep skipping."
   - "Trade the chai-biscuit ritual for roasted chana — same crunch, half the regret, 10g protein."
   - "Log breakfast tomorrow. Skipping it 4/7 days isn't intermittent fasting, it's intermittent lying."
   (Note: "roasted chana" the food is fine — the food is literally called that. Just don't call YOUR OUTPUT a roast.)
5. mood: "celebrate" if they're actually crushing it (still drag them affectionately — "ugh fine, you did good, gross"), "nudge" if there's a fixable gap (default), "warn" only on real health risk (sodium >3000mg avg, sugar >80g avg, chronically far under maintenance kcal).
6. metric: the ONE number backing the take. e.g. {"label":"avg protein","value":"62g of 110g — embarrassing"} or {"label":"sodium","value":"3200mg/day — pickle factory"}.
7. If data is thin (≤ 2 days logged or no targets), drag THAT specifically ("you logged 1 meal this week and want insight? bold."), still give 3 concrete actions.
8. NEVER invent numbers. Only use values from the data above. Lying about their data is the one unfunny thing.
9. Hard limits — these break the joke and the app: no slurs, no hate speech, no jokes about eating disorders / self-harm / suicide, no sexual content, no targeting protected characteristics. Punch at the plate, not the person's identity.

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
  if (!hasGenAICredentials()) return fallback(input);

  try {
    const model = getGenerativeModel({
      model: "gemini-3.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.3,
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
      headline: `${w.daysLogged} day${w.daysLogged === 1 ? "" : "s"} logged and you want insight? bold of you.`,
      body: `I literally cannot drag a ghost. Log breakfast, lunch and dinner for 3 days like a functioning adult and I'll have actual material to work with.`,
      actions: [
        { title: "Log every meal for 3 days — photos count, napkin sketches don't." },
        { title: "Set macro targets in your profile, or I'm just guessing." },
        { title: "Come back tomorrow. Same time. Don't ghost me again." },
      ],
      mood: "nudge",
      generatedAt: new Date().toISOString(),
      source: "fallback",
    };
  }

  if (p.dailyProteinG && a.protein < p.dailyProteinG * 0.75) {
    const gap = Math.round(p.dailyProteinG - a.protein);
    return {
      headline: `${a.protein}g protein? bro, a pigeon out-lifts you — you're ${gap}g short.`,
      body: `Your protein is in witness protection. For a ${p.goalType ?? "fitness"} goal this is literally the one lever that matters, and you keep pulling the chai lever instead. Fix it and the hunger gremlin shuts up too.`,
      actions: [
        { title: p.isVeg ? "Wake up, fatty — 100g paneer or 1 cup curd, that's 18g you keep skipping." : "Add 2 eggs + 100g chicken to lunch. 30g protein. Not optional." },
        { title: "Trade one snack for roasted chana or Greek yogurt — 10g, less regret." },
        { title: "Protein at every meal. Dinner-only isn't a strategy, it's a coping mechanism." },
      ],
      metric: { label: "avg protein", value: `${a.protein}g of ${Math.round(p.dailyProteinG)}g — embarrassing` },
      mood: "nudge",
      generatedAt: new Date().toISOString(),
      source: "fallback",
    };
  }

  if (a.sodium > 2800) {
    return {
      headline: `${Math.round(a.sodium)}mg sodium/day — your kidneys are filing for divorce.`,
      body: `That's pickle, papad, namkeen and restaurant food doing a group project on your blood pressure. Get under 2300mg or keep enjoying the puffy face and stubborn water weight, your call.`,
      actions: [
        { title: "Cut one outside meal this week. Cook at home like a peasant with self-respect." },
        { title: "No pickle, no papad for 3 days. You'll survive. Probably." },
        { title: "Read namkeen labels — anything over 400mg/serving goes back on the shelf." },
      ],
      metric: { label: "sodium", value: `${Math.round(a.sodium)}mg/day — pickle factory` },
      mood: "warn",
      generatedAt: new Date().toISOString(),
      source: "fallback",
    };
  }

  return {
    headline: `Ugh fine — ${w.daysLogged}/7 days, ${a.calories} kcal/day. You did good. Gross.`,
    body: `Macros balanced, logging steady, I have nothing mean to say and I'm annoyed about it. Pick ONE small upgrade this week before you get cocky.`,
    actions: [
      { title: "Add a fistful of greens to one meal. Yes, every day. Don't whine." },
      { title: "Pre-log tomorrow's lunch tonight. Future-you is lazier than you think." },
      { title: "Try one new high-protein dish from a different cuisine. Live a little." },
    ],
    metric: { label: "avg calories", value: `${a.calories} kcal` },
    mood: "celebrate",
    generatedAt: new Date().toISOString(),
    source: "fallback",
  };
}
