import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { pushComment } from "@/lib/push/social";
import { isBlockedBetween } from "@/lib/moderation";

export const runtime = "nodejs";

const Body = z.object({ text: z.string().min(1).max(500) });

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "validation" }, { status: 400 }); }

  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Blocked in either direction — the meal is invisible to this user, so
  // commenting on it must fail the same way a missing meal does.
  if (meal.userId !== user.id && (await isBlockedBetween(user.id, meal.userId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const [comment] = await prisma.$transaction([
    prisma.mealComment.create({
      data: { userId: user.id, mealId: params.id, text: body.text },
      include: { user: { select: { username: true, displayName: true, avatarUrl: true } } },
    }),
    prisma.mealLog.update({ where: { id: params.id }, data: { commentCount: { increment: 1 } } }),
  ]);

  if (meal.userId !== user.id) {
    await prisma.notification.create({
      data: {
        type: "COMMENT",
        recipientId: meal.userId,
        actorId: user.id,
        mealId: params.id,
        commentId: comment.id,
        preview: body.text.slice(0, 200),
      },
    });
    await pushComment({
      recipientId: meal.userId,
      actorId: user.id,
      mealId: params.id,
      text: body.text,
    }).catch((e) => console.error("[push] comment", e));
  }

  return NextResponse.json({ comment });
}
