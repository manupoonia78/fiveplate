import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { safeRedis } from "@/lib/redis";
import { getIntakeWindow } from "@/lib/insights/intake";
import { getHydrationWindow, type HydrationWindow } from "@/lib/insights/hydration";
import { evaluateCorrelations } from "@/lib/insights/correlations";
import { computeBodyScore } from "@/lib/insights/bodyScore";

export const runtime = "nodejs";

// Body Score + correlation findings. Deterministic (no LLM call), so cheap —
// the daily cache exists to give "nightly job" semantics: the number the user
// sees is stable for the day, not jittering with every meal edit.

const CACHE_TTL_SECONDS = 60 * 60 * 30;

function todayKey(userId: string) {
  return `body:${userId}:${new Date().toISOString().slice(0, 10)}`;
}

function hydrationPayload(h: HydrationWindow) {
  return {
    todayMl: h.todayMl,
    goalMl: h.goalMl,
    week: h.daily,
    avgPerLoggedDayMl: h.avgPerLoggedDayMl,
    daysLogged: h.daysLogged,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const force = req.nextUrl.searchParams.get("force") === "1";
  const cacheKey = todayKey(user.id);

  // Hydration is the one live number on this screen. The score is meant to
  // hold still for the day ("nightly job" semantics), but a user who just
  // logged a glass has to see it land — so today's water is always computed
  // fresh and merged over whatever the cache holds.
  if (!force) {
    const cached = await safeRedis<string | null>((r) => r.get(cacheKey), null);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const live = await getHydrationWindow(user.id, 7);
        return NextResponse.json({
          ...parsed,
          hydration: hydrationPayload(live),
          cached: true,
        });
      } catch { /* regenerate */ }
    }
  }

  const [intake, hydration, panels, profile] = await Promise.all([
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
      select: { goalType: true, dailyProteinG: true, isVeg: true },
    }),
  ]);

  const panelInput = panels.map((p) => ({ takenAt: p.takenAt, markers: p.markers }));
  const correlations = evaluateCorrelations({
    intake,
    panels: panelInput,
    profile: profile ?? {},
  });
  const bodyScore = computeBodyScore({
    intake,
    hydration,
    panels: panelInput,
    profile: profile ?? {},
  });

  // Hydration rides along so the Body screen can draw its panel without a
  // second round-trip — it's already loaded for the score.
  const payload = {
    bodyScore,
    correlations,
    hydration: hydrationPayload(hydration),
    generatedAt: new Date().toISOString(),
  };
  await safeRedis((r) => r.set(cacheKey, JSON.stringify(payload), "EX", CACHE_TTL_SECONDS), "OK");

  return NextResponse.json({ ...payload, cached: false });
}
