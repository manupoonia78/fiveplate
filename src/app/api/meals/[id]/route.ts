import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const me = await getCurrentUser();
  const meal = await prisma.mealLog.findUnique({
    where: { id: params.id },
    include: {
      user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      comments: {
        orderBy: { createdAt: "asc" },
        take: 100,
        include: { user: { select: { username: true, displayName: true, avatarUrl: true } } },
      },
    },
  });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // Private meals are visible only to their owner.
  if (!meal.isPublic && meal.userId !== me?.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let liked = false;
  let saved = false;
  if (me) {
    const [l, s] = await Promise.all([
      prisma.mealLike.findUnique({ where: { userId_mealId: { userId: me.id, mealId: meal.id } } }).catch(() => null),
      prisma.mealSave.findUnique({ where: { userId_mealId: { userId: me.id, mealId: meal.id } } }).catch(() => null),
    ]);
    liked = !!l;
    saved = !!s;
  }

  // If this is part of a shared meal, surface everyone who's eating it
  // (creator + friends) so the detail page can show "Shared with @x, @y".
  let sharedWith: { id: string; username: string; displayName: string; avatarUrl: string | null }[] = [];
  if (meal.sharedGroupId) {
    const siblings = await prisma.mealLog.findMany({
      where: { sharedGroupId: meal.sharedGroupId, NOT: { userId: meal.userId } },
      select: {
        user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });
    sharedWith = siblings.map((s) => s.user);
  }

  const isMine = !!me && meal.userId === me.id;
  return NextResponse.json({ meal: { ...meal, liked, saved, sharedWith, isMine } });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (meal.userId !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  // Delete just this user's row. Shared-meal siblings (other eaters) stay
  // intact — they each have their own MealLog. Cascade handles likes,
  // comments, saves, and notifications via the schema.
  await prisma.$transaction([
    prisma.mealLog.delete({ where: { id: params.id } }),
    prisma.user.update({
      where: { id: user.id },
      data: { totalMeals: { decrement: 1 } },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
