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

  // Shared meals create one row per eater. We only want the creator's row
  // (userId === sharedById) to appear in the feed, with sibling eaters
  // attached as `sharedWith`. Non-shared meals have sharedGroupId=null and
  // are always included.
  const dedupeShared = {
    OR: [
      { sharedGroupId: null },
      { sharedById: { equals: prisma.mealLog.fields.userId } },
    ],
  };

  let where: any = { isPublic: true, ...dedupeShared };
  if (filter === "following" && user) {
    const follows = await prisma.follow.findMany({
      where: { followerId: user.id },
      select: { followingId: true },
    });
    const ids = follows.map((f) => f.followingId);
    if (!ids.length) return NextResponse.json({ meals: [], nextCursor: null });
    where = { isPublic: true, userId: { in: ids }, ...dedupeShared };
  } else if (filter === "competitions") {
    where = { isPublic: true, competitionId: { not: null }, ...dedupeShared };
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

  // Hydrate sharedWith for any shared meal in the page.
  const sharedGroupIds = page.map((m) => m.sharedGroupId).filter(Boolean) as string[];
  let sharedByGroup: Record<string, { id: string; username: string; displayName: string; avatarUrl: string | null }[]> = {};
  if (sharedGroupIds.length) {
    const siblings = await prisma.mealLog.findMany({
      where: { sharedGroupId: { in: sharedGroupIds } },
      select: {
        sharedGroupId: true,
        userId: true,
        sharedById: true,
        user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });
    for (const s of siblings) {
      // Skip the creator — sharedWith is the *other* eaters.
      if (s.userId === s.sharedById) continue;
      const k = s.sharedGroupId!;
      (sharedByGroup[k] ||= []).push(s.user);
    }
  }
  const annotated = page.map((m) => ({
    ...m,
    sharedWith: m.sharedGroupId ? (sharedByGroup[m.sharedGroupId] ?? []) : [],
  }));

  const data = { meals: annotated, nextCursor };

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
