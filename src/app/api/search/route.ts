import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hiddenUserIds } from "@/lib/moderation";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ q, dishes: [], people: [], places: [] });
  const me = await getCurrentUser();
  // Blocked accounts must not be findable by search either.
  const hidden = await hiddenUserIds(me?.id);

  const like = `%${q}%`;

  const [dishesRaw, people, placesRaw] = await Promise.all([
    prisma.$queryRaw<{ name: string; cuisine: string | null; log_count: bigint; sample_image: string }[]>`
      SELECT "mealName" AS name,
             MIN("cuisine") AS cuisine,
             COUNT(*)::bigint AS log_count,
             (ARRAY_AGG("imageUrl" ORDER BY "createdAt" DESC))[1] AS sample_image
      FROM "MealLog"
      WHERE "isPublic" = true AND "mealName" ILIKE ${like}
      GROUP BY "mealName"
      ORDER BY log_count DESC
      LIMIT 12
    `,
    prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: "insensitive" } },
          { displayName: { contains: q, mode: "insensitive" } },
        ],
        ...(hidden.length ? { id: { notIn: hidden } } : {}),
      },
      orderBy: [{ totalMeals: "desc" }, { lastLogDate: { sort: "desc", nulls: "last" } }],
      take: 12,
      select: {
        id: true, username: true, displayName: true, avatarUrl: true,
        city: true, currentStreak: true, totalMeals: true,
      },
    }),
    prisma.$queryRaw<{ location: string; log_count: bigint }[]>`
      SELECT "location",
             COUNT(*)::bigint AS log_count
      FROM "MealLog"
      WHERE "isPublic" = true AND "location" ILIKE ${like}
      GROUP BY "location"
      ORDER BY log_count DESC
      LIMIT 8
    `,
  ]);

  let followingIds = new Set<string>();
  if (me && people.length) {
    const f = await prisma.follow.findMany({
      where: { followerId: me.id, followingId: { in: people.map((p) => p.id) } },
      select: { followingId: true },
    });
    followingIds = new Set(f.map((x) => x.followingId));
  }

  return NextResponse.json({
    q,
    dishes: dishesRaw.map((d) => ({
      name: d.name, cuisine: d.cuisine,
      logCount: Number(d.log_count), sampleImage: d.sample_image,
    })),
    people: people.map((p) => ({
      ...p,
      isFollowing: followingIds.has(p.id),
      isMe: me?.id === p.id,
    })),
    places: placesRaw.map((p) => ({
      location: p.location, logCount: Number(p.log_count),
    })),
  });
}
