import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getHydrationWindow } from "@/lib/insights/hydration";

export const runtime = "nodejs";

// GET /api/water — today's total + goal + entries, plus the 7-day window the
// Body screen charts. One call so the hydration panel never has to fan out.
export async function GET(_req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [window, entries] = await Promise.all([
    getHydrationWindow(user.id, 7),
    prisma.waterLog.findMany({
      where: { userId: user.id, loggedAt: { gte: startOfToday } },
      orderBy: { loggedAt: "desc" },
      select: { id: true, amountMl: true, loggedAt: true },
    }),
  ]);

  return NextResponse.json({
    totalMl: window.todayMl,
    goalMl: window.goalMl,
    entries,
    week: window.daily,
    avgPerLoggedDayMl: window.avgPerLoggedDayMl,
    daysLogged: window.daysLogged,
  });
}

const PostBody = z.object({
  // 10ml floor rejects fat-finger zeros; 4L ceiling per single entry is well
  // past any real glass and keeps a typo from wrecking the day's read.
  amountMl: z.number().int().min(10).max(4000),
  loggedAt: z.string().datetime().optional(),
});

// POST /api/water — add one drink.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = PostBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "validation", detail: parsed.error.flatten() }, { status: 400 });
  }

  const entry = await prisma.waterLog.create({
    data: {
      userId: user.id,
      amountMl: parsed.data.amountMl,
      ...(parsed.data.loggedAt ? { loggedAt: new Date(parsed.data.loggedAt) } : {}),
    },
    select: { id: true, amountMl: true, loggedAt: true },
  });

  const window = await getHydrationWindow(user.id, 7);
  return NextResponse.json({
    entry,
    totalMl: window.todayMl,
    goalMl: window.goalMl,
  });
}

// DELETE /api/water?id=… — undo one entry.
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing_id" }, { status: 400 });

  // Scope the delete to the owner so an id guess can't touch someone else's row.
  const { count } = await prisma.waterLog.deleteMany({ where: { id, userId: user.id } });
  if (count === 0) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const window = await getHydrationWindow(user.id, 7);
  return NextResponse.json({ ok: true, totalMl: window.todayMl, goalMl: window.goalMl });
}
