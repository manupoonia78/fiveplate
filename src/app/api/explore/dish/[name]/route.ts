import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: { name: string } }) {
  const name = decodeURIComponent(params.name);

  const meals = await prisma.mealLog.findMany({
    where: { mealName: { equals: name, mode: "insensitive" }, isPublic: true },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: {
      user: { select: { username: true, displayName: true, avatarUrl: true } },
      competition: { select: { id: true, title: true } },
    },
  });

  if (meals.length === 0) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const totals = meals.reduce(
    (a, m) => ({
      cal: a.cal + m.caloriesKcal,
      protein: a.protein + m.proteinG,
      carbs: a.carbs + m.carbsG,
      fat: a.fat + m.fatG,
    }),
    { cal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  const avg = {
    cal: Math.round(totals.cal / meals.length),
    protein: Math.round(totals.protein / meals.length),
    carbs: Math.round(totals.carbs / meals.length),
    fat: Math.round(totals.fat / meals.length),
  };
  const cuisine = meals.find((m) => m.cuisine)?.cuisine ?? null;
  const isVeg = meals.every((m) => m.isVegetarian);

  return NextResponse.json({
    name: meals[0].mealName,
    cuisine,
    isVeg,
    logCount: meals.length,
    avg,
    meals,
  });
}
