import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const comp = await prisma.competition.findUnique({ where: { id: params.id } });
  if (!comp) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (new Date() > comp.endDate) return NextResponse.json({ error: "ended" }, { status: 400 });

  const existing = await prisma.competitionParticipant.findUnique({
    where: { userId_competitionId: { userId: user.id, competitionId: comp.id } },
  });
  if (existing) {
    await prisma.$transaction([
      prisma.competitionParticipant.delete({ where: { id: existing.id } }),
      prisma.competition.update({ where: { id: comp.id }, data: { participantCount: { decrement: 1 } } }),
    ]);
    return NextResponse.json({ joined: false });
  }
  await prisma.$transaction([
    prisma.competitionParticipant.create({ data: { userId: user.id, competitionId: comp.id } }),
    prisma.competition.update({ where: { id: comp.id }, data: { participantCount: { increment: 1 } } }),
  ]);
  return NextResponse.json({ joined: true });
}
