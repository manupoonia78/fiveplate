import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const status = url.searchParams.get("status") as "DRAFT" | "ACTIVE" | "ENDED" | null;
  const city = url.searchParams.get("city");
  const me = await getCurrentUser();

  const now = new Date();
  let where: any = {};
  if (status === "ACTIVE") where = { startDate: { lte: now }, endDate: { gte: now } };
  else if (status === "ENDED") where = { endDate: { lt: now } };
  else if (status === "DRAFT") where = { startDate: { gt: now } };
  if (city) where.city = city;

  const comps = await prisma.competition.findMany({
    where,
    orderBy: [{ startDate: "asc" }],
    take: 50,
    include: {
      creator: { select: { username: true, displayName: true, avatarUrl: true } },
      _count: { select: { participants: true } },
    },
  });

  // Did current user join?
  let joined: Set<string> = new Set();
  if (me) {
    const ps = await prisma.competitionParticipant.findMany({
      where: { userId: me.id, competitionId: { in: comps.map((c) => c.id) } },
      select: { competitionId: true },
    });
    joined = new Set(ps.map((p) => p.competitionId));
  }

  return NextResponse.json({
    competitions: comps.map((c) => ({ ...c, joined: joined.has(c.id) })),
  });
}

const Body = z.object({
  title: z.string().min(3).max(100),
  description: z.string().max(500),
  imageUrl: z.string().optional(),
  type: z.enum(["CALORIES", "PROTEIN", "CARBS", "FAT", "MEAL_COUNT", "CUSTOM_METRIC"]),
  scope: z.enum(["PUBLIC", "FRIENDS", "CITY", "INVITED"]).default("PUBLIC"),
  city: z.string().optional(),
  startDate: z.string(),
  endDate: z.string(),
  rules: z.string().max(1000).default(""),
  targetMetric: z.number().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch (e: any) { return NextResponse.json({ error: "validation", details: e.errors }, { status: 400 }); }

  const start = new Date(body.startDate);
  const end = new Date(body.endDate);
  if (isNaN(+start) || isNaN(+end) || end <= start) {
    return NextResponse.json({ error: "invalid_dates" }, { status: 400 });
  }

  const comp = await prisma.competition.create({
    data: {
      creatorId: user.id,
      title: body.title,
      description: body.description,
      imageUrl: body.imageUrl,
      type: body.type,
      scope: body.scope,
      city: body.city,
      startDate: start,
      endDate: end,
      rules: body.rules || "",
      targetMetric: body.targetMetric,
      status: start <= new Date() ? "ACTIVE" : "DRAFT",
    },
  });
  // Auto-join creator.
  await prisma.competitionParticipant.create({
    data: { userId: user.id, competitionId: comp.id },
  });
  await prisma.competition.update({
    where: { id: comp.id },
    data: { participantCount: { increment: 1 } },
  });
  return NextResponse.json({ competition: comp });
}
