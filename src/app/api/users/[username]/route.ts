import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasBlocked, isBlockedBetween } from "@/lib/moderation";

export async function GET(_req: NextRequest, { params }: { params: { username: string } }) {
  const username = params.username.toLowerCase();
  const me = await getCurrentUser();
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true, username: true, displayName: true, avatarUrl: true, bio: true,
      city: true, country: true, isVeg: true, dietaryTags: true,
      currentStreak: true, longestStreak: true, totalMeals: true,
      dailyCalories: true, dailyProteinG: true, dailyCarbsG: true, dailyFatG: true,
      goalType: true, weightKg: true, targetWeightKg: true, targetTimeWeeks: true,
      planSummary: true, planTips: true, planWarnings: true, goalsSetAt: true,
      createdAt: true,
    },
  });
  if (!user) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const isMe = me?.id === user.id;

  // Guideline 1.2 — a blocked relationship hides the profile's content in
  // both directions. We still return the shell (username, avatar) so the
  // blocker can find the account again and unblock it, but no plates, no
  // counts, no activity.
  if (me && !isMe && (await isBlockedBetween(me.id, user.id))) {
    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        bio: null,
        city: null,
        country: user.country,
        isVeg: false,
        dietaryTags: [],
        currentStreak: 0,
        longestStreak: 0,
        totalMeals: 0,
        createdAt: user.createdAt,
      },
      meals: [],
      coffees: [],
      saved: [],
      followerCount: 0,
      followingCount: 0,
      isFollowing: false,
      streakCounts: {},
      isMe: false,
      isBlocked: await hasBlocked(me.id, user.id),
      blockedRelationship: true,
    });
  }

  const [meals, coffees, followerCount, followingCount, isFollowing, mealsByDay, savedRows] = await Promise.all([
    // Plates grid — kind=MEAL only. The Brews section consumes the
    // `coffees` array below.
    prisma.mealLog.findMany({
      where: {
        userId: user.id,
        kind: "MEAL",
        ...(isMe ? {} : { isPublic: true }),
      },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        id: true, imageUrl: true, mealName: true, mealType: true, cuisine: true,
        caloriesKcal: true, proteinG: true, carbsG: true, fatG: true,
        likeCount: true, commentCount: true, createdAt: true, isPublic: true,
      },
    }),
    // Brews section — kind=COFFEE only. We over-fetch (48) because the
    // sticker collage on the profile feels good with more cups in the pile.
    prisma.mealLog.findMany({
      where: {
        userId: user.id,
        kind: "COFFEE",
        ...(isMe ? {} : { isPublic: true }),
      },
      orderBy: { createdAt: "desc" },
      take: 48,
      select: {
        id: true, imageUrl: true, stickerUrl: true, mealName: true,
        caffeineMg: true, servingMl: true, sizeLabel: true,
        brewMethod: true, milkType: true,
        caloriesKcal: true, sugarG: true,
        likeCount: true, commentCount: true, createdAt: true, isPublic: true,
      },
    }),
    prisma.follow.count({ where: { followingId: user.id } }),
    prisma.follow.count({ where: { followerId: user.id } }),
    me ? prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: me.id, followingId: user.id } },
    }) : null,
    prisma.$queryRaw<{ d: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS d, COUNT(*)::bigint AS count
      FROM "MealLog"
      WHERE "userId" = ${user.id}
        AND "createdAt" >= ${new Date(Date.now() - 84 * 86400 * 1000)}
      GROUP BY 1
    `,
    isMe
      ? prisma.mealSave.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 60,
          include: {
            meal: {
              select: {
                id: true, imageUrl: true, mealName: true, caloriesKcal: true,
                proteinG: true, carbsG: true, fatG: true, createdAt: true,
                user: { select: { username: true, displayName: true, avatarUrl: true } },
              },
            },
          },
        })
      : Promise.resolve([] as any[]),
  ]);

  const saved = savedRows
    .map((s: any) => s.meal)
    .filter(Boolean);

  const streakCounts: Record<string, number> = {};
  for (const row of mealsByDay) {
    streakCounts[row.d.toISOString().slice(0, 10)] = Number(row.count);
  }

  // Plan + goal targets are private — only the owner can see them.
  const safeUser = isMe
    ? user
    : {
        ...user,
        dailyCalories: null,
        dailyProteinG: null,
        dailyCarbsG: null,
        dailyFatG: null,
        goalType: null,
        weightKg: null,
        targetWeightKg: null,
        targetTimeWeeks: null,
        planSummary: null,
        planTips: [],
        planWarnings: [],
        goalsSetAt: null,
      };

  return NextResponse.json({
    user: safeUser,
    meals,
    coffees,
    saved,
    followerCount,
    followingCount,
    isFollowing: !!isFollowing,
    streakCounts,
    isMe,
    isBlocked: false,
    blockedRelationship: false,
  });
}
