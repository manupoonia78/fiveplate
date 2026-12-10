import { prisma } from "@/lib/prisma";

// Shared intake-window aggregation. The correlation engine and Body Score
// both join "what you ate recently" against panel history, so the 7-day
// rollup lives here instead of being re-derived per route.

export type IntakeDay = {
  date: string;
  calories: number; protein: number; carbs: number; fat: number;
  fiber: number; sugar: number; sodium: number; meals: number;
};

export type IntakeWindow = {
  days: number;
  daily: IntakeDay[];
  daysLogged: number;
  vegRatio: number;
  avgPerLoggedDay: Omit<IntakeDay, "date" | "meals">;
};

function isoDate(d: Date) { return d.toISOString().slice(0, 10); }

export async function getIntakeWindow(userId: string, windowDays = 7): Promise<IntakeWindow> {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (windowDays - 1));

  const meals = await prisma.mealLog.findMany({
    where: { userId, createdAt: { gte: since } },
    select: {
      createdAt: true, isVegetarian: true,
      caloriesKcal: true, proteinG: true, carbsG: true, fatG: true,
      fiberG: true, sugarG: true, sodiumMg: true,
    },
  });

  const dailyMap: Record<string, IntakeDay> = {};
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(since); d.setUTCDate(since.getUTCDate() + i);
    dailyMap[isoDate(d)] = {
      date: isoDate(d),
      calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0, meals: 0,
    };
  }

  let vegMeals = 0, totalMeals = 0;
  for (const m of meals) {
    const day = dailyMap[isoDate(m.createdAt)];
    if (!day) continue;
    day.calories += m.caloriesKcal ?? 0;
    day.protein  += m.proteinG    ?? 0;
    day.carbs    += m.carbsG      ?? 0;
    day.fat      += m.fatG        ?? 0;
    day.fiber    += m.fiberG      ?? 0;
    day.sugar    += m.sugarG      ?? 0;
    day.sodium   += m.sodiumMg    ?? 0;
    day.meals    += 1;
    if (m.isVegetarian === true) vegMeals++;
    totalMeals++;
  }

  const daily = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      ...d,
      calories: Math.round(d.calories), protein: Math.round(d.protein),
      carbs: Math.round(d.carbs), fat: Math.round(d.fat),
      fiber: Math.round(d.fiber), sugar: Math.round(d.sugar), sodium: Math.round(d.sodium),
    }));

  const logged = daily.filter((d) => d.meals > 0);
  const sum = logged.reduce(
    (acc, d) => ({
      calories: acc.calories + d.calories, protein: acc.protein + d.protein,
      carbs: acc.carbs + d.carbs, fat: acc.fat + d.fat,
      fiber: acc.fiber + d.fiber, sugar: acc.sugar + d.sugar, sodium: acc.sodium + d.sodium,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 },
  );
  const n = Math.max(1, logged.length);

  return {
    days: windowDays,
    daily,
    daysLogged: logged.length,
    vegRatio: totalMeals > 0 ? vegMeals / totalMeals : 0,
    avgPerLoggedDay: {
      calories: Math.round(sum.calories / n), protein: Math.round(sum.protein / n),
      carbs: Math.round(sum.carbs / n), fat: Math.round(sum.fat / n),
      fiber: Math.round(sum.fiber / n), sugar: Math.round(sum.sugar / n),
      sodium: Math.round(sum.sodium / n),
    },
  };
}
