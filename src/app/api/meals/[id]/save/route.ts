import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const existing = await prisma.mealSave.findUnique({
    where: { userId_mealId: { userId: user.id, mealId: params.id } },
  });
  if (existing) {
    await prisma.$transaction([
      prisma.mealSave.delete({ where: { id: existing.id } }),
      prisma.mealLog.update({ where: { id: params.id }, data: { saveCount: { decrement: 1 } } }),
    ]);
    return NextResponse.json({ saved: false });
  }
  await prisma.$transaction([
    prisma.mealSave.create({ data: { userId: user.id, mealId: params.id } }),
    prisma.mealLog.update({ where: { id: params.id }, data: { saveCount: { increment: 1 } } }),
  ]);
  return NextResponse.json({ saved: true });
}
