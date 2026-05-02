import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { safeRedis } from "@/lib/redis";

const PAGE = 12;

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const cursor = url.searchParams.get("cursor");
  const filter = (url.searchParams.get("filter") || "all").toLowerCase();
  const user = await getCurrentUser();

  // Try Redis cache for the public first page only.
  const cacheKey =
    !cursor && filter === "all"
      ? `feed:public:p1`
      : null;

  if (cacheKey) {
    const hit = await safeRedis(async (r) => r.get(cacheKey), null);
    if (hit) {
      try {
        const data = JSON.parse(hit);
        return NextResponse.json(await annotateLikes(data, user?.id));
      } catch {}
    }
  }

  let where: any = { isPublic: true };
  if (filter === "following" && user) {
    const follows = await prisma.follow.findMany({
      where: { followerId: user.id },
      select: { followingId: true },
    });
    const ids = follows.map((f) => f.followingId);
    if (!ids.length) return NextResponse.json({ meals: [], nextCursor: null });
    where = { isPublic: true, userId: { in: ids } };
  } else if (filter === "competitions") {
    where = { isPublic: true, competitionId: { not: null } };
  }

  const meals = await prisma.mealLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: PAGE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      competition: { select: { id: true, title: true, type: true } },
    },
  });

  const nextCursor = meals.length > PAGE ? meals[PAGE].id : null;
  const page = meals.slice(0, PAGE);
  const data = { meals: page, nextCursor };

  if (cacheKey) {
    await safeRedis(async (r) => r.set(cacheKey, JSON.stringify(data), "EX", 30), undefined);
  }
  return NextResponse.json(await annotateLikes(data, user?.id));
}

async function annotateLikes(data: any, userId?: string) {
  if (!userId || !data?.meals?.length) return data;
  const ids = data.meals.map((m: any) => m.id);
  const [likes, saves] = await Promise.all([
    prisma.mealLike.findMany({ where: { userId, mealId: { in: ids } }, select: { mealId: true } }),
    prisma.mealSave.findMany({ where: { userId, mealId: { in: ids } }, select: { mealId: true } }),
  ]);
  const likeSet = new Set(likes.map((l) => l.mealId));
  const saveSet = new Set(saves.map((s) => s.mealId));
  data.meals = data.meals.map((m: any) => ({
    ...m,
    liked: likeSet.has(m.id),
    saved: saveSet.has(m.id),
  }));
  return data;
}
