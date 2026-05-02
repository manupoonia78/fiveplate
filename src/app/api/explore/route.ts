import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const SINCE_DAYS = 14;

export async function GET(_req: NextRequest) {
  const me = await getCurrentUser();
  const since = new Date(Date.now() - SINCE_DAYS * 86400 * 1000);

  // ── Trending dishes (most-logged dishes in the last 14 days) ──
  const dishesRaw = await prisma.$queryRaw<{
    name: string;
    cuisine: string | null;
    log_count: bigint;
    avg_cal: number;
    avg_protein: number;
    avg_carbs: number;
    avg_fat: number;
    sample_image: string;
    last_logged: Date;
  }[]>`
    SELECT
      "mealName" AS name,
      MIN("cuisine") AS cuisine,
      COUNT(*)::bigint AS log_count,
      AVG("caloriesKcal")::float AS avg_cal,
      AVG("proteinG")::float AS avg_protein,
      AVG("carbsG")::float AS avg_carbs,
      AVG("fatG")::float AS avg_fat,
      (ARRAY_AGG("imageUrl" ORDER BY "createdAt" DESC))[1] AS sample_image,
      MAX("createdAt") AS last_logged
    FROM "MealLog"
    WHERE "isPublic" = true AND "createdAt" >= ${since}
    GROUP BY "mealName"
    HAVING COUNT(*) >= 1
    ORDER BY log_count DESC, last_logged DESC
    LIMIT 12
  `;
  const dishes = dishesRaw.map((d) => ({
    name: d.name,
    cuisine: d.cuisine,
    logCount: Number(d.log_count),
    avgCal: Math.round(d.avg_cal),
    avgProtein: Math.round(d.avg_protein),
    avgCarbs: Math.round(d.avg_carbs),
    avgFat: Math.round(d.avg_fat),
    sampleImage: d.sample_image,
  }));

  // ── Popular places (most-logged free-text locations in the last 14 days) ──
  const placesRaw = await prisma.$queryRaw<{
    location: string;
    log_count: bigint;
    user_count: bigint;
    sample_image: string;
    sample_dish: string;
  }[]>`
    SELECT
      "location" AS location,
      COUNT(*)::bigint AS log_count,
      COUNT(DISTINCT "userId")::bigint AS user_count,
      (ARRAY_AGG("imageUrl" ORDER BY "createdAt" DESC))[1] AS sample_image,
      (ARRAY_AGG("mealName" ORDER BY "createdAt" DESC))[1] AS sample_dish
    FROM "MealLog"
    WHERE "isPublic" = true
      AND "createdAt" >= ${since}
      AND "location" IS NOT NULL
      AND "location" <> ''
    GROUP BY "location"
    ORDER BY log_count DESC
    LIMIT 8
  `;
  const places = placesRaw.map((p) => ({
    location: p.location,
    logCount: Number(p.log_count),
    userCount: Number(p.user_count),
    sampleImage: p.sample_image,
    sampleDish: p.sample_dish,
  }));

  // ── People to follow (active users you don't already follow) ──
  let excludeIds: string[] = [];
  if (me) {
    excludeIds = [me.id];
    const f = await prisma.follow.findMany({
      where: { followerId: me.id },
      select: { followingId: true },
    });
    excludeIds.push(...f.map((x) => x.followingId));
  }
  const people = await prisma.user.findMany({
    where: {
      ...(excludeIds.length && { id: { notIn: excludeIds } }),
      // Active in the last 14 days OR has logged at least one meal.
      OR: [
        { lastLogDate: { gte: since } },
        { totalMeals: { gt: 0 } },
      ],
    },
    orderBy: [
      { lastLogDate: { sort: "desc", nulls: "last" } },
      { totalMeals: "desc" },
    ],
    take: 12,
    select: {
      id: true, username: true, displayName: true, avatarUrl: true,
      city: true, bio: true, currentStreak: true, totalMeals: true,
    },
  });

  // ── Cuisine cloud ──
  const cuisinesRaw = await prisma.$queryRaw<{ cuisine: string; cnt: bigint }[]>`
    SELECT "cuisine" AS cuisine, COUNT(*)::bigint AS cnt
    FROM "MealLog"
    WHERE "isPublic" = true AND "createdAt" >= ${since} AND "cuisine" IS NOT NULL AND "cuisine" <> ''
    GROUP BY "cuisine"
    ORDER BY cnt DESC
    LIMIT 10
  `;
  const cuisines = cuisinesRaw.map((c) => ({ name: c.cuisine, count: Number(c.cnt) }));

  return NextResponse.json({ dishes, places, people, cuisines });
}
