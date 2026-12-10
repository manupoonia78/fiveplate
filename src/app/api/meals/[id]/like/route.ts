import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { pushLike } from "@/lib/push/social";
import { isBlockedBetween } from "@/lib/moderation";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // A like generates a notification, so a block has to stop it here too.
  if (meal.userId !== user.id && (await isBlockedBetween(user.id, meal.userId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const existing = await prisma.mealLike.findUnique({
    where: { userId_mealId: { userId: user.id, mealId: params.id } },
  });

  if (existing) {
    await prisma.$transaction([
      prisma.mealLike.delete({ where: { id: existing.id } }),
      prisma.mealLog.update({ where: { id: params.id }, data: { likeCount: { decrement: 1 } } }),
      // Tidy up the matching notification so the bell doesn't show stale likes.
      prisma.notification.deleteMany({
        where: { type: "LIKE", actorId: user.id, mealId: params.id, recipientId: meal.userId },
      }),
    ]);
    return NextResponse.json({ liked: false });
  }

  await prisma.$transaction([
    prisma.mealLike.create({ data: { userId: user.id, mealId: params.id } }),
    prisma.mealLog.update({ where: { id: params.id }, data: { likeCount: { increment: 1 } } }),
  ]);
  if (meal.userId !== user.id) {
    await prisma.notification.create({
      data: { type: "LIKE", recipientId: meal.userId, actorId: user.id, mealId: params.id },
    });
    // Delivery must never fail the like — the in-app notification above is the
    // source of truth, push is the courtesy on top.
    await pushLike({ recipientId: meal.userId, actorId: user.id, mealId: params.id })
      .catch((e) => console.error("[push] like", e));
  }
  return NextResponse.json({ liked: true });
}
