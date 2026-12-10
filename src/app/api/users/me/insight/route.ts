import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { safeRedis } from "@/lib/redis";
import { generateDailyInsight, type DailyInsight, type InsightInput } from "@/lib/ai/dailyInsight";
import { evaluateCorrelations } from "@/lib/insights/correlations";

export const runtime = "nodejs";

const WINDOW_DAYS = 7;
const CACHE_TTL_SECONDS = 60 * 60 * 30; // ~30h — covers a full day even with timezone wobble

function todayKey(userId: string) {
  // UTC date — good enough for daily-once semantics. (Could add tz later.)
  const d = new Date().toISOString().slice(0, 10);
  return `insight:${userId}:${d}`;
}

function isoDate(d: Date) { return d.toISOString().slice(0, 10); }

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const force = req.nextUrl.searchParams.get("force") === "1";
  const cacheKey = todayKey(user.id);

  // Serve cached insight if present (one-per-day rule).
  if (!force) {
    const cached = await safeRedis<string | null>((r) => r.get(cacheKey), null);
    if (cached) {
      try { return NextResponse.json({ insight: JSON.parse(cached) as DailyInsight, cached: true }); }
      catch { /* fall through and regenerate */ }
    }
  }

  // Pull profile + last 7 days of meals.
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (WINDOW_DAYS - 1));

  const [profile, meals, panels] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        sex: true, age: true, heightCm: true, weightKg: true, bodyType: true, activityLevel: true,
        goalType: true, targetWeightKg: true, targetTimeWeeks: true,
        isVeg: true, dietaryTags: true,
        dailyCalories: true, dailyProteinG: true, dailyCarbsG: true, dailyFatG: true,
        currentStreak: true, longestStreak: true,
        planSummary: true,
      },
    }),
    prisma.mealLog.findMany({
      where: { userId: user.id, createdAt: { gte: since } },
      select: {
        createdAt: true, mealType: true, cuisine: true, mainIngredients: true, isVegetarian: true,
        caloriesKcal: true, proteinG: true, carbsG: true, fatG: true,
        fiberG: true, sugarG: true, sodiumMg: true,
      },
    }),
    prisma.bloodPanel.findMany({
      where: { userId: user.id },
      orderBy: { takenAt: "desc" },
      take: 6,
      include: { markers: true },
    }),
  ]);

  if (!profile) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Aggregate.
  const dailyMap: Record<string, { calories: number; protein: number; carbs: number; fat: number; fiber: number; sugar: number; sodium: number; meals: number }> = {};
  const byMealType: Record<string, number> = {};
  const cuisineCounts: Record<string, number> = {};
  const ingredientCounts: Record<string, number> = {};
  let vegMeals = 0, totalMeals = 0;

  for (let i = 0; i < WINDOW_DAYS; i++) {
    const d = new Date(since); d.setUTCDate(since.getUTCDate() + i);
    dailyMap[isoDate(d)] = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0, meals: 0 };
  }
  for (const m of meals) {
    const k = isoDate(m.createdAt);
    const day = dailyMap[k];
    if (!day) continue;
    day.calories += m.caloriesKcal ?? 0;
    day.protein  += m.proteinG    ?? 0;
    day.carbs    += m.carbsG      ?? 0;
    day.fat      += m.fatG        ?? 0;
    day.fiber    += m.fiberG      ?? 0;
    day.sugar    += m.sugarG      ?? 0;
    day.sodium   += m.sodiumMg    ?? 0;
    day.meals    += 1;

    if (m.mealType) byMealType[m.mealType] = (byMealType[m.mealType] ?? 0) + 1;
    if (m.cuisine) cuisineCounts[m.cuisine] = (cuisineCounts[m.cuisine] ?? 0) + 1;
    for (const ing of m.mainIngredients ?? []) {
      const key = ing.toLowerCase().trim();
      if (key) ingredientCounts[key] = (ingredientCounts[key] ?? 0) + 1;
    }
    if (m.isVegetarian === true) vegMeals++;
    totalMeals++;
  }

  const daily = Object.entries(dailyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      calories: Math.round(v.calories),
      protein:  Math.round(v.protein),
      carbs:    Math.round(v.carbs),
      fat:      Math.round(v.fat),
      fiber:    Math.round(v.fiber),
      sugar:    Math.round(v.sugar),
      sodium:   Math.round(v.sodium),
      meals:    v.meals,
    }));

  const daysLogged = daily.filter((d) => d.meals > 0).length;
  const sumLogged = daily.reduce(
    (acc, d) => d.meals > 0 ? {
      calories: acc.calories + d.calories, protein: acc.protein + d.protein,
      carbs: acc.carbs + d.carbs, fat: acc.fat + d.fat,
      fiber: acc.fiber + d.fiber, sugar: acc.sugar + d.sugar, sodium: acc.sodium + d.sodium,
    } : acc,
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 },
  );
  const avgPerLoggedDay = daysLogged > 0
    ? {
        calories: Math.round(sumLogged.calories / daysLogged),
        protein:  Math.round(sumLogged.protein  / daysLogged),
        carbs:    Math.round(sumLogged.carbs    / daysLogged),
        fat:      Math.round(sumLogged.fat      / daysLogged),
        fiber:    Math.round(sumLogged.fiber    / daysLogged),
        sugar:    Math.round(sumLogged.sugar    / daysLogged),
        sodium:   Math.round(sumLogged.sodium   / daysLogged),
      }
    : { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 };

  const topCuisines = Object.entries(cuisineCounts)
    .sort(([, a], [, b]) => b - a).slice(0, 5)
    .map(([cuisine, count]) => ({ cuisine, count }));
  const topIngredients = Object.entries(ingredientCounts)
    .sort(([, a], [, b]) => b - a).slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  // Join the intake window against panel history — findings sharpen the take.
  const vegRatio = totalMeals > 0 ? vegMeals / totalMeals : 0;
  const correlations = evaluateCorrelations({
    intake: { days: WINDOW_DAYS, daily, daysLogged, vegRatio, avgPerLoggedDay },
    panels: panels.map((p) => ({ takenAt: p.takenAt, markers: p.markers })),
    profile: { goalType: profile.goalType, dailyProteinG: profile.dailyProteinG, isVeg: profile.isVeg ?? undefined },
  });

  const input: InsightInput = {
    profile,
    window: {
      days: WINDOW_DAYS,
      daily,
      byMealType,
      topCuisines,
      topIngredients,
      vegRatio,
      daysLogged,
      avgPerLoggedDay,
    },
    correlations: correlations.map((c) => ({ severity: c.severity, title: c.title, detail: c.detail })),
  };

  const insight = await generateDailyInsight(input);
  await safeRedis((r) => r.set(cacheKey, JSON.stringify(insight), "EX", CACHE_TTL_SECONDS), "OK");

  return NextResponse.json({ insight, cached: false });
}
