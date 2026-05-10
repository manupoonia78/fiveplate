import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const me = await getCurrentUser();
  const comp = await prisma.competition.findUnique({
    where: { id: params.id },
    include: {
      creator: { select: { username: true, displayName: true, avatarUrl: true } },
      participants: {
        orderBy: [{ score: "desc" }],
        take: 100,
        include: { user: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
      },
      meals: {
        where: { isPublic: true },
        orderBy: { createdAt: "desc" },
        take: 24,
        include: { user: { select: { username: true, displayName: true, avatarUrl: true } } },
      },
    },
  });
  if (!comp) return NextResponse.json({ error: "not_found" }, { status: 404 });

  let joined = false;
  if (me) {
    const p = await prisma.competitionParticipant.findUnique({
      where: { userId_competitionId: { userId: me.id, competitionId: comp.id } },
    });
    joined = !!p;
  }
  const isCreator = !!me && me.id === comp.creatorId;
  return NextResponse.json({ competition: comp, joined, isCreator });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const comp = await prisma.competition.findUnique({
    where: { id: params.id },
    select: { id: true, creatorId: true },
  });
  if (!comp) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (comp.creatorId !== me.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  // Detach tagged meals (keep the meals themselves; just unlink them).
  await prisma.mealLog.updateMany({
    where: { competitionId: comp.id },
    data: { competitionId: null },
  });
  // Cascades handle participants + invites.
  await prisma.competition.delete({ where: { id: comp.id } });

  return NextResponse.json({ ok: true });
}
