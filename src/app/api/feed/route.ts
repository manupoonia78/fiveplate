import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { safeRedis } from "@/lib/redis";
import { hiddenUserIds, excludeBlocked } from "@/lib/moderation";

const PAGE = 12;

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const cursor = url.searchParams.get("cursor");
  const filter = (url.searchParams.get("filter") || "all").toLowerCase();
  const user = await getCurrentUser();

  // Guideline 1.2 — a blocked account's plates must not reach this feed.
  const hidden = await hiddenUserIds(user?.id);

  // Try Redis cache for the public first page only. The cached payload is
  // shared across every viewer, so anyone with blocks has to skip it —
  // otherwise they'd be served another user's unfiltered view.
  const cacheKey =
    !cursor && filter === "all" && hidden.length === 0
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

  const notBlocked = excludeBlocked(hidden);

  let where: any = { isPublic: true, ...dedupeShared, ...notBlocked };
  if (filter === "following" && user) {
    const follows = await prisma.follow.findMany({
      where: { followerId: user.id },
      select: { followingId: true },
    });
    // A block already severs the follow edge, but filter anyway so a stale
    // row can never resurrect blocked content here.
    const ids = follows.map((f) => f.followingId).filter((id) => !hidden.includes(id));
    // Your own plates belong in your own feed. Mobile has no public tab any
    // more (discovery is Explore's job), so without this a user who follows
    // nobody would stare at a permanently empty screen. Own rows bypass the
    // isPublic gate — it's your feed.
    // AND, not a spread: `dedupeShared` is itself an OR clause and would be
    // clobbered by the audience OR below.
    where = {
      AND: [
        dedupeShared,
        {
          OR: [
            { userId: user.id },
            { userId: { in: ids }, isPublic: true },
          ],
        },
      ],
    };
  } else if (filter === "competitions") {
    where = { isPublic: true, competitionId: { not: null }, ...dedupeShared, ...notBlocked };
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
      // …and skip blocked accounts, so a block can't be worked around by
      // appearing as a co-eater on someone else's plate.
      if (hidden.includes(s.userId)) continue;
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
