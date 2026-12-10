import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

type Period = "day" | "week" | "month";

function startOfDay(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); return x;
}

function periodStart(period: Period) {
  const d = startOfDay();
  if (period === "day") return d;
  if (period === "week") {
    const offset = (d.getDay() + 6) % 7; // Monday=0
    d.setDate(d.getDate() - offset);
    return d;
  }
  // month
  d.setDate(1);
  return d;
}

export async function GET(req: NextRequest, { params }: { params: { username: string } }) {
  const url = new URL(req.url);
  const period = (url.searchParams.get("period") as Period) || "day";

  const user = await prisma.user.findUnique({
    where: { username: params.username.toLowerCase() },
    select: { id: true },
  });
  if (!user) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const me = await getCurrentUser();
  const isMe = me?.id === user.id;

  const start = periodStart(period);
  const meals = await prisma.mealLog.findMany({
    where: isMe
      ? { userId: user.id, createdAt: { gte: start } }
      : { userId: user.id, createdAt: { gte: start }, isPublic: true },
    select: {
      caloriesKcal: true, proteinG: true, carbsG: true, fatG: true,
      fiberG: true, sugarG: true, sodiumMg: true,
      createdAt: true, mealType: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const totals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + (m.caloriesKcal ?? 0),
      protein: acc.protein + (m.proteinG ?? 0),
      carbs: acc.carbs + (m.carbsG ?? 0),
      fat: acc.fat + (m.fatG ?? 0),
      fiber: acc.fiber + (m.fiberG ?? 0),
      sugar: acc.sugar + (m.sugarG ?? 0),
      sodium: acc.sodium + (m.sodiumMg ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 },
  );

  // Bucket per day for charting.
  const buckets: Record<string, { date: string; calories: number; protein: number; carbs: number; fat: number; meals: number }> = {};
  // Pre-fill all days in the period so the chart has empty days.
  const today = startOfDay();
  for (let cursor = new Date(start); cursor <= today; cursor.setDate(cursor.getDate() + 1)) {
    const key = cursor.toISOString().slice(0, 10);
    buckets[key] = { date: key, calories: 0, protein: 0, carbs: 0, fat: 0, meals: 0 };
  }
  for (const m of meals) {
    const key = startOfDay(m.createdAt).toISOString().slice(0, 10);
    if (!buckets[key]) buckets[key] = { date: key, calories: 0, protein: 0, carbs: 0, fat: 0, meals: 0 };
    buckets[key].calories += m.caloriesKcal ?? 0;
    buckets[key].protein += m.proteinG ?? 0;
    buckets[key].carbs += m.carbsG ?? 0;
    buckets[key].fat += m.fatG ?? 0;
    buckets[key].meals += 1;
  }
  const days = Object.values(buckets).sort((a, b) => a.date.localeCompare(b.date));

  // Which meal windows today already have something in them. Drives the
  // mobile "you haven't logged lunch" reminders — a nudge that fires after
  // you've already logged is worse than no nudge at all. An explicit mealType
  // wins; otherwise fall back to the clock, since AI-analysed logs don't
  // always carry one.
  const todayStart = startOfDay();
  const windows = { lunch: false, dinner: false };
  for (const m of meals) {
    if (m.createdAt < todayStart) continue;
    const h = m.createdAt.getHours();
    if (m.mealType === "LUNCH" || (!m.mealType && h >= 11 && h < 16)) windows.lunch = true;
    if (m.mealType === "DINNER" || (!m.mealType && h >= 18 && h < 23)) windows.dinner = true;
  }

  // Average over days that had at least 1 meal — more meaningful than dividing by all days.
  const activeDays = days.filter((d) => d.meals > 0).length;
  const avgPerDay = activeDays > 0 ? {
    calories: totals.calories / activeDays,
    protein: totals.protein / activeDays,
    carbs: totals.carbs / activeDays,
    fat: totals.fat / activeDays,
  } : null;

  return NextResponse.json({
    period,
    start: start.toISOString(),
    totals,
    avgPerDay,
    activeDays,
    daysInPeriod: days.length,
    mealCount: meals.length,
    windows,
    days,
  });
}
