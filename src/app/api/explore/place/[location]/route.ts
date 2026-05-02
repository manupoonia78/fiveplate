import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: { location: string } }) {
  const location = decodeURIComponent(params.location);

  const meals = await prisma.mealLog.findMany({
    where: { location: { equals: location, mode: "insensitive" }, isPublic: true },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: {
      user: { select: { username: true, displayName: true, avatarUrl: true } },
      competition: { select: { id: true, title: true } },
    },
  });

  if (meals.length === 0) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Top dishes at this place.
  const dishCounts: Record<string, number> = {};
  for (const m of meals) dishCounts[m.mealName] = (dishCounts[m.mealName] ?? 0) + 1;
  const topDishes = Object.entries(dishCounts)
    .sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  const userIds = new Set(meals.map((m) => m.userId));

  return NextResponse.json({
    location: meals[0].location,
    logCount: meals.length,
    userCount: userIds.size,
    topDishes,
    meals,
  });
}
