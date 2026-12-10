import { prisma } from "@/lib/prisma";

/*
 * Hydration rollup — the water equivalent of `intake.ts`, and shaped the same
 * way so the Body Score and correlation engine can consume both identically.
 */

export type HydrationDay = {
  date: string;
  totalMl: number;
  entries: number;
};

export type HydrationWindow = {
  days: number;
  daily: HydrationDay[];
  daysLogged: number;
  goalMl: number;
  /** Mean over days that had at least one entry. */
  avgPerLoggedDayMl: number;
  todayMl: number;
};

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

/**
 * Bodyweight-scaled target, the standard clinical starting point of ~35ml per
 * kg, nudged up for high activity. Clamped to a sane band so a bad profile
 * number can't produce a target that's either trivial or dangerous.
 *
 * This is a default, not advice — the user can override it in settings.
 */
export function deriveWaterGoalMl(profile: {
  dailyWaterMl?: number | null;
  weightKg?: number | null;
  activityLevel?: string | null;
}): number {
  if (profile.dailyWaterMl && profile.dailyWaterMl > 0) return profile.dailyWaterMl;

  const kg = profile.weightKg && profile.weightKg > 0 ? profile.weightKg : 70;
  let ml = kg * 35;

  switch (profile.activityLevel) {
    case "active":      ml += 500; break;
    case "very_active": ml += 750; break;
    case "moderate":    ml += 250; break;
    default:            break;
  }

  // Round to the nearest 100ml so the UI never shows "2447ml".
  const rounded = Math.round(ml / 100) * 100;
  return Math.max(1500, Math.min(5000, rounded));
}

export async function getHydrationWindow(
  userId: string,
  windowDays = 7,
): Promise<HydrationWindow> {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (windowDays - 1));

  const [logs, profile] = await Promise.all([
    prisma.waterLog.findMany({
      where: { userId, loggedAt: { gte: since } },
      select: { amountMl: true, loggedAt: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { dailyWaterMl: true, weightKg: true, activityLevel: true },
    }),
  ]);

  const map: Record<string, HydrationDay> = {};
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    map[isoDate(d)] = { date: isoDate(d), totalMl: 0, entries: 0 };
  }

  for (const l of logs) {
    const key = isoDate(l.loggedAt);
    if (!map[key]) map[key] = { date: key, totalMl: 0, entries: 0 };
    map[key].totalMl += l.amountMl;
    map[key].entries += 1;
  }

  const daily = Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  const logged = daily.filter((d) => d.entries > 0);
  const sum = logged.reduce((acc, d) => acc + d.totalMl, 0);

  return {
    days: windowDays,
    daily,
    daysLogged: logged.length,
    goalMl: deriveWaterGoalMl(profile ?? {}),
    avgPerLoggedDayMl: logged.length ? Math.round(sum / logged.length) : 0,
    todayMl: map[isoDate(new Date())]?.totalMl ?? 0,
  };
}
