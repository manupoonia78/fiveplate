import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { bumpStreak } from "@/lib/streak";
import { recomputeScore } from "@/lib/competitions";
import { safeRedis } from "@/lib/redis";

const Body = z.object({
  imageUrl: z.string().min(1),
  caption: z.string().max(300).optional(),
  location: z.string().max(100).optional(),
  mealType: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK", "DESSERT"]).optional(),
  competitionId: z.string().optional().nullable(),
  isPublic: z.boolean().optional(),
  userEdited: z.boolean().optional(),

  mealName: z.string().min(1),
  mealNameLocal: z.string().optional().nullable(),
  cuisine: z.string().optional().nullable(),
  servingSizeG: z.number().optional().nullable(),
  caloriesKcal: z.number().int().nonnegative(),
  proteinG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  fiberG: z.number().optional().nullable(),
  sugarG: z.number().optional().nullable(),
  sodiumMg: z.number().optional().nullable(),
  isVegetarian: z.boolean().optional().nullable(),
  mainIngredients: z.array(z.string()).optional().default([]),
  aiConfidence: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch (e: any) { return NextResponse.json({ error: "validation", details: e.errors }, { status: 400 }); }

  const meal = await prisma.mealLog.create({
    data: {
      userId: user.id,
      imageUrl: body.imageUrl,
      caption: body.caption,
      location: body.location,
      mealType: body.mealType,
      competitionId: body.competitionId || null,
      isPublic: body.isPublic ?? true,
      userEdited: body.userEdited ?? false,

      mealName: body.mealName,
      mealNameLocal: body.mealNameLocal || null,
      cuisine: body.cuisine || null,
      servingSizeG: body.servingSizeG ?? null,
      caloriesKcal: Math.round(body.caloriesKcal),
      proteinG: body.proteinG,
      carbsG: body.carbsG,
      fatG: body.fatG,
      fiberG: body.fiberG ?? null,
      sugarG: body.sugarG ?? null,
      sodiumMg: body.sodiumMg ?? null,
      isVegetarian: body.isVegetarian ?? null,
      mainIngredients: body.mainIngredients ?? [],
      aiConfidence: body.aiConfidence || null,
    },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { totalMeals: { increment: 1 } },
  });
  await bumpStreak(user.id);
  if (meal.competitionId) await recomputeScore(user.id, meal.competitionId);

  // Invalidate feed cache.
  await safeRedis(async (r) => r.del("feed:public:p1"), 0);

  return NextResponse.json({ meal });
}
