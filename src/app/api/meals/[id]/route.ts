import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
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
  if (!meal || !meal.isPublic) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ meal });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (meal.userId !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await prisma.mealLog.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
