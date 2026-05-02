import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

type Metric = "calories" | "protein" | "carbs" | "fat" | "meals";
type Period = "week" | "month" | "alltime";
type Audience = "all" | "friends";

const METRIC_TO_AGGR: Record<Metric, Prisma.Sql> = {
  calories: Prisma.sql`COALESCE(SUM(m."caloriesKcal"), 0)::float`,
  protein:  Prisma.sql`COALESCE(SUM(m."proteinG"), 0)::float`,
  carbs:    Prisma.sql`COALESCE(SUM(m."carbsG"), 0)::float`,
  fat:      Prisma.sql`COALESCE(SUM(m."fatG"), 0)::float`,
  meals:    Prisma.sql`COUNT(m.id)::float`,
};

function startOfPeriod(period: Period): Date | null {
  if (period === "alltime") return null;
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (period === "week") {
    const offset = (d.getDay() + 6) % 7; // Monday=0
    d.setDate(d.getDate() - offset);
    return d;
  }
  // month
  d.setDate(1);
  return d;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const metric = (url.searchParams.get("metric") || "calories") as Metric;
  const period = (url.searchParams.get("period") || "week") as Period;
  const audience = (url.searchParams.get("audience") || "all") as Audience;
  const city = url.searchParams.get("city");
  const competitionId = url.searchParams.get("competitionId");

  if (!METRIC_TO_AGGR[metric]) return NextResponse.json({ error: "bad_metric" }, { status: 400 });

  // Per-competition leaderboard is unchanged (uses pre-computed scores).
  if (competitionId) {
    const ps = await prisma.competitionParticipant.findMany({
      where: { competitionId },
      orderBy: [{ score: "desc" }],
      take: 100,
      include: { user: { select: { username: true, displayName: true, avatarUrl: true } } },
    });
    return NextResponse.json({ leaderboard: ps });
  }

  const me = await getCurrentUser();

  // Build user-id whitelist for friends scope.
  let idFilter: Prisma.Sql = Prisma.empty;
  if (audience === "friends") {
    if (!me) return NextResponse.json({ error: "unauthorized", leaderboard: [] }, { status: 401 });
    const follows = await prisma.follow.findMany({
      where: { followerId: me.id }, select: { followingId: true },
    });
    const ids = [me.id, ...follows.map((f) => f.followingId)];
    if (ids.length === 0) return NextResponse.json({ leaderboard: [], meId: me.id });
    idFilter = Prisma.sql`AND u.id IN (${Prisma.join(ids)})`;
  }

  let cityFilter: Prisma.Sql = Prisma.empty;
  if (city) cityFilter = Prisma.sql`AND u.city = ${city}`;

  const start = startOfPeriod(period);
  const dateFilter = start
    ? Prisma.sql`AND m."createdAt" >= ${start}`
    : Prisma.empty;

  const aggr = METRIC_TO_AGGR[metric];

  const rows = await prisma.$queryRaw<{
    id: string; username: string; displayName: string; avatarUrl: string | null;
    city: string | null; currentStreak: number; meal_count: bigint; score: number;
  }[]>`
    SELECT
      u.id, u.username, u."displayName", u."avatarUrl", u.city, u."currentStreak",
      COUNT(m.id)::bigint AS meal_count,
      ${aggr} AS score
    FROM "User" u
    LEFT JOIN "MealLog" m ON m."userId" = u.id ${dateFilter}
    WHERE 1=1
      ${cityFilter}
      ${idFilter}
    GROUP BY u.id, u.username, u."displayName", u."avatarUrl", u.city, u."currentStreak"
    HAVING ${aggr} > 0
    ORDER BY score DESC
    LIMIT 100
  `;

  return NextResponse.json({
    leaderboard: rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.displayName,
      avatarUrl: r.avatarUrl,
      city: r.city,
      currentStreak: r.currentStreak,
      mealCount: Number(r.meal_count),
      score: Math.round(r.score * 10) / 10,
    })),
    metric, period, audience,
    meId: me?.id ?? null,
  });
}
