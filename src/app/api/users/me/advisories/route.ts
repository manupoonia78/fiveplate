import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getIntakeWindow } from "@/lib/insights/intake";
import { getHydrationWindow } from "@/lib/insights/hydration";
import { buildAdvisories, type DeviceSignals } from "@/lib/insights/advisories";

export const runtime = "nodejs";

/*
 * Actionable advisories for the Body tab.
 *
 * POST rather than GET on purpose: sleep, active burn and steps live in
 * HealthKit / Health Connect and never touch our database, so the client
 * hands them over with the request. That gets us the multi-signal rules
 * ("six hours of sleep on top of 3,400mg of sodium") without inventing a
 * whole wearable-sync pipeline and a migration for data we'd only read back
 * out again.
 *
 * Deliberately NOT cached per-day like /body and /insight: these are meant to
 * respond to what you just ate and how you slept. They're cheap — two
 * aggregate queries and pure functions, no LLM call.
 */

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function numArray(v: unknown, max = 7): number[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map(num).filter((x): x is number => x !== null).slice(0, max);
  return out.length ? out : null;
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let raw: Record<string, unknown> = {};
  try { raw = (await req.json()) ?? {}; } catch { /* device signals are optional */ }

  const device: DeviceSignals = {
    sleepMinutes: num(raw.sleepMinutes),
    sleepAvgMinutes: num(raw.sleepAvgMinutes),
    nightsWithSleep: num(raw.nightsWithSleep),
    activeKcalByDay: numArray(raw.activeKcalByDay),
    basalKcal: num(raw.basalKcal),
    stepsByDay: numArray(raw.stepsByDay),
    restingHr: num(raw.restingHr),
  };

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - 6);

  const [intake, hydration, panels, profile, drinks] = await Promise.all([
    getIntakeWindow(user.id, 7),
    getHydrationWindow(user.id, 7),
    prisma.bloodPanel.findMany({
      where: { userId: user.id },
      orderBy: { takenAt: "desc" },
      take: 6,
      include: { markers: true },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        sex: true, age: true, heightCm: true, weightKg: true,
        goalType: true, activityLevel: true, isVeg: true,
        dailyCalories: true, dailyProteinG: true, dailyFatG: true,
      },
    }),
    prisma.mealLog.findMany({
      where: {
        userId: user.id,
        kind: { in: ["COFFEE", "ALCOHOL"] },
        createdAt: { gte: since },
      },
      select: { createdAt: true, kind: true, caffeineMg: true, alcoholG: true },
    }),
  ]);

  // Caffeine and ethanol per day, most recent day first — index 0 is today.
  const caffeineByDay: number[] = new Array(7).fill(0);
  const alcoholGByDay: number[] = new Array(7).fill(0);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  for (const b of drinks) {
    const daysAgo = Math.floor(
      (todayStart.getTime() - new Date(b.createdAt).setHours(0, 0, 0, 0)) / 86_400_000,
    );
    if (daysAgo < 0 || daysAgo >= 7) continue;
    if (b.kind === "ALCOHOL") alcoholGByDay[daysAgo] += b.alcoholG ?? 0;
    else caffeineByDay[daysAgo] += b.caffeineMg ?? 0;
  }

  const advisories = buildAdvisories({
    intake,
    hydration,
    panels: panels.map((p) => ({ takenAt: p.takenAt, markers: p.markers })),
    profile: profile ?? {},
    caffeineByDay,
    alcoholGByDay,
    device,
  });

  return NextResponse.json({
    advisories,
    generatedAt: new Date().toISOString(),
    // The client shows this once, under the list. Health copy without it is
    // a liability, and the rules are population guidance, not a diagnosis.
    disclaimer:
      "These are patterns in your own logs read against public health guidance — "
      + "not a diagnosis. Anything flagged from bloodwork is worth taking to a doctor.",
  });
}
