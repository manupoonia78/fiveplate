import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const existing = await prisma.mealLike.findUnique({
    where: { userId_mealId: { userId: user.id, mealId: params.id } },
  });

  if (existing) {
    await prisma.$transaction([
      prisma.mealLike.delete({ where: { id: existing.id } }),
      prisma.mealLog.update({ where: { id: params.id }, data: { likeCount: { decrement: 1 } } }),
    ]);
    return NextResponse.json({ liked: false });
  }

  await prisma.$transaction([
    prisma.mealLike.create({ data: { userId: user.id, mealId: params.id } }),
    prisma.mealLog.update({ where: { id: params.id }, data: { likeCount: { increment: 1 } } }),
  ]);
  return NextResponse.json({ liked: true });
}
