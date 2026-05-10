import { GoogleGenerativeAI } from "@google/generative-ai";
import type { GoalSurvey, Baseline } from "@/lib/goals";
import { withRetry } from "./retry";

export type GoalNarrative = {
  summary: string;
  tips: string[];
  warnings: string[];
};

const SYSTEM_PROMPT = `You are a pragmatic, kind nutrition coach writing personalized advice for ONE specific user. Output ONLY a single valid minified JSON object — no prose, no markdown — with this shape:

{
  "summary": string,        // 2-3 sentences. MUST reference at least two specific facts about THIS user (their goal direction, weekly pace, training type, diet, conditions, sleep, or cuisine). No generic openers like "Your plan is designed to...".
  "tips": string[],         // 4-6 tips. Each tip MUST be tied to something concrete from the profile. NO generic advice.
  "warnings": string[]      // 0-2 caution lines if pace is risky, sleep is low, conditions clash with macros, or numbers are extreme. Empty array if all good.
}

Hard rules — re-check before answering:
- Every tip must reference a specific input (training type, meals/day, cuisine, condition, dislike, diet, sleep, age, sex, body type, pace). If a tip would still make sense for a totally different user, REWRITE it or DROP it.
- Don't restate macro numbers verbatim — translate them into behaviour ("split protein into ~Xg per meal across your N meals").
- If the user lists a cuisine, use foods/dishes from THAT cuisine in tips (e.g. Indian → dal, paneer, rajma, curd-rice; Mediterranean → chickpeas, feta, olive oil; etc.).
- If the user has a health condition (diabetes, PCOS, hypertension, thyroid, IBS, cholesterol), at least one tip MUST reflect it (low-GI carbs, sodium, fibre, etc.). If diabetes is listed, do NOT suggest sugary drinks or refined-carb-heavy ideas.
- If the user dislikes/avoids specific foods, NEVER suggest those foods.
- If meals/day is small (≤3), suggest higher-protein anchor meals; if large (≥5), suggest light protein-rich snacks.
- If training is "resistance" or "mixed", mention pre/post-workout protein or carb timing. If "none" or "cardio", focus on satiety and steady-energy meals — do NOT push lifting-style protein timing.
- If diet is vegetarian/vegan, ONLY suggest plant proteins (dal, tofu, tempeh, soya chunks, paneer for veg; tofu/tempeh/seitan/legumes for vegan — no dairy/eggs for vegan).
- Tone: encouraging, no jargon, no hype. Short sentences.`;

export async function generateNarrative(survey: GoalSurvey, baseline: Baseline): Promise<GoalNarrative> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return mock(survey, baseline);

  const dietLabel =
    survey.dietPreference ??
    (survey.isVeg ? "vegetarian" : "omnivore");

  const conditions = (survey.healthConditions ?? []).filter(c => c && c !== "none");
  const userBlock = `User profile (use these specifics — do not write advice that ignores them):
- Goal: ${survey.goalType} (target ${survey.targetWeightKg} kg from current ${survey.weightKg} kg over ${survey.targetTimeWeeks} weeks)
- Sex: ${survey.sex}, age ${survey.age}, height ${survey.heightCm} cm
- Self-described build: ${survey.bodyType}
- Daily activity: ${survey.activityLevel.replace("_", " ")}
- Training type: ${survey.trainingType ?? "not specified"}
- Meals per day: ${survey.mealsPerDay ?? "not specified"}
- Sleep: ${survey.sleepHours ?? "not specified"} hours/night
- Diet preference: ${dietLabel}
- Cuisine preference: ${survey.cuisine ?? "not specified"}
- Disliked / avoided foods: ${survey.dislikedFoods?.trim() || "none stated"}
- Health conditions: ${conditions.length ? conditions.join(", ") : "none"}

Computed plan (don't restate, talk about behaviour):
- BMR: ${baseline.bmr} kcal, TDEE: ${baseline.tdee} kcal
- Daily target: ${baseline.calories} kcal (${baseline.caloriesDelta >= 0 ? "+" : ""}${baseline.caloriesDelta} from TDEE)
- Macros: ${baseline.protein}g protein (${baseline.proteinPerKg} g/kg of ${baseline.referenceWeightKg} kg ref weight), ${baseline.carbs}g carbs, ${baseline.fat}g fat
- Pace: ${baseline.weeklyKgChange.toFixed(2)} kg/week (${baseline.paceLabel})
${survey.mealsPerDay ? `- Per-meal protein hint: ~${Math.round(baseline.protein / survey.mealsPerDay)}g across ${survey.mealsPerDay} meals` : ""}
`;

  try {
    const genai = new GoogleGenerativeAI(key);
    const model = genai.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
    });
    const result = await withRetry(
      () => model.generateContent([
        { text: SYSTEM_PROMPT },
        { text: userBlock },
      ]),
      { label: "goalNarrative" },
    );
    const raw = result.response.text().trim();
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as GoalNarrative;
    return {
      summary: parsed.summary?.toString() ?? "",
      tips: Array.isArray(parsed.tips) ? parsed.tips.slice(0, 6).map(String) : [],
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings.slice(0, 2).map(String) : [],
    };
  } catch (e) {
    console.error("[goalNarrative] gemini error:", e instanceof Error ? e.message : e);
    return mock(survey, baseline);
  }
}

function mock(s: GoalSurvey, b: Baseline): GoalNarrative {
  const direction = s.goalType === "lose" ? "lose weight" : s.goalType === "gain" ? "gain weight" : "stay where you are";
  const meals = s.mealsPerDay ?? 3;
  const perMeal = Math.round(b.protein / meals);
  const isVeg = s.dietPreference === "vegetarian" || s.dietPreference === "vegan" || s.isVeg;
  const isVegan = s.dietPreference === "vegan";
  const cuisine = s.cuisine?.toLowerCase() ?? "";

  const tips: string[] = [];
  tips.push(`Aim for ~${perMeal}g protein at each of your ${meals} daily meals — splits the day's ${b.protein}g target into chunks that are easy to actually eat.`);

  if (s.trainingType === "resistance" || s.trainingType === "mixed") {
    tips.push(`Eat your largest carb-containing meal within ~2 hours after lifting — that's where ${b.carbs}g of carbs does the most work.`);
  } else if (s.trainingType === "cardio") {
    tips.push(`Keep a small carb snack (banana, dates, oats) ready before longer cardio sessions so energy doesn't dip.`);
  } else {
    tips.push(`Walk 20-30 minutes after your biggest meal — small habit, real impact on energy and blood sugar.`);
  }

  if (cuisine.includes("indian")) {
    if (isVegan) tips.push(`Lean on soya chunks, rajma, chana, tofu, and peanut chai for protein — skip paneer/curd.`);
    else if (isVeg) tips.push(`Keep paneer, dal, rajma, curd, and soya chunks rotating through the week — don't rely on just one source.`);
    else tips.push(`Tandoori chicken, eggs, fish curry, and a side of dal+curd cover protein well within Indian meals.`);
  } else if (cuisine.includes("mediterranean")) {
    tips.push(`Build meals around chickpeas, lentils, fish or chicken, plus olive oil — they fit your macros naturally.`);
  } else {
    if (isVegan) tips.push(`Stock tofu, tempeh, lentils, and a vegan protein powder for the days you can't cook.`);
    else if (isVeg) tips.push(`Keep paneer, Greek yogurt, eggs (if you eat them), and lentils as your weekly protein anchors.`);
    else tips.push(`Have 2-3 easy protein staples ready: eggs, chicken, Greek yogurt, paneer.`);
  }

  if (s.healthConditions?.includes("diabetes")) {
    tips.push(`Pair every carb with protein/fat (e.g. roti + dal + curd, never roti alone) to flatten blood-sugar spikes.`);
  } else if (s.healthConditions?.includes("pcos")) {
    tips.push(`Front-load protein at breakfast (≥25g) — helps with insulin response and afternoon cravings.`);
  } else if (s.healthConditions?.includes("hypertension")) {
    tips.push(`Cook with less salt and watch packaged snacks — they're where most of the day's sodium hides.`);
  }

  if (s.sleepHours && s.sleepHours < 6) {
    tips.push(`Sleep is dragging on ${s.sleepHours}h — try to add even 30 min; under-sleep makes hunger and cravings noticeably harder.`);
  }

  tips.push(`Weigh yourself twice a week, same time of day — track the trendline, not the daily number.`);

  const warnings: string[] = [];
  if (b.paceLabel === "unhealthy") warnings.push("This pace is faster than recommended; consider extending the timeframe.");
  if (s.sleepHours && s.sleepHours < 6 && s.goalType === "lose") {
    warnings.push("Sleeping under 6h while in a calorie deficit usually means more muscle loss and harder hunger control.");
  }

  return {
    summary: `Your plan keeps you near ${b.calories} kcal/day to ${direction} at about ${Math.abs(b.weeklyKgChange).toFixed(2)} kg/week, with protein anchored at ${b.protein}g to protect lean mass${s.trainingType && s.trainingType !== "none" ? ` while you keep training (${s.trainingType.replace("_"," ")})` : ""}. The macro split is tuned for your ${dietLabelOf(s)} diet${conditionsLabel(s)}.`,
    tips: tips.slice(0, 6),
    warnings,
  };
}

function dietLabelOf(s: GoalSurvey): string {
  return s.dietPreference ?? (s.isVeg ? "vegetarian" : "omnivore");
}
function conditionsLabel(s: GoalSurvey): string {
  const c = (s.healthConditions ?? []).filter(x => x && x !== "none");
  return c.length ? ` and ${c.join("/")}` : "";
}
