import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { bumpStreak } from "@/lib/streak";
import { recomputeScore } from "@/lib/competitions";
import { safeRedis } from "@/lib/redis";
import { upsertDish } from "@/lib/food/dishLookup";

const Body = z.object({
  imageUrl: z.string().min(1).optional().nullable(),
  caption: z.string().max(300).optional(),
  location: z.string().max(100).optional(),
  mealType: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK", "DESSERT"]).optional(),
  competitionId: z.string().optional().nullable(),
  isPublic: z.boolean().optional(),
  userEdited: z.boolean().optional(),
  // Other users to split this meal with. Macros get divided across the
  // creator + everyone in this list.
  sharedWithUserIds: z.array(z.string()).max(9).optional().default([]),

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

  // Per-item breakdown from the food-matching analyzer. Optional — legacy
  // analysis path doesn't produce it. When present, persisted under the
  // creator's MealLog only (sharers' rows stay item-free).
  items: z.array(z.object({
    geminiName: z.string(),
    displayName: z.string().optional(),
    quantityG: z.number().nonnegative(),
    quantityDescription: z.string().optional().nullable(),
    matchedFoodName: z.string().nullable().optional(),
    similarity: z.number().nullable().optional(),
    autoConfirmed: z.boolean().optional().default(true),
    caloriesKcal: z.number().nonnegative(),
    proteinG: z.number().nonnegative(),
    carbsG: z.number().nonnegative(),
    fatG: z.number().nonnegative(),
    fiberG: z.number().nonnegative().optional().default(0),
    // Per-item dish-cache provenance. Echoed back from analyze so we know
    // whether to upsert into Dish on save.
    source: z.enum(["dish-cache", "gemini-dish", "none"]).optional(),
    dishId: z.number().int().nullable().optional(),
    standardServingG: z.number().positive().optional(),
  })).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch (e: any) { return NextResponse.json({ error: "validation", details: e.errors }, { status: 400 }); }

  // Private meals can't participate in competitions or be shared with others.
  const isPublic = body.isPublic ?? true;
  const competitionId = isPublic ? (body.competitionId || null) : null;

  // Resolve & dedupe sharers. Drop self, then verify each id is a real user.
  const sharerIdsRaw = isPublic ? Array.from(new Set(body.sharedWithUserIds ?? [])).filter((id) => id !== user.id) : [];
  let sharerIds: string[] = [];
  if (sharerIdsRaw.length > 0) {
    const found = await prisma.user.findMany({
      where: { id: { in: sharerIdsRaw } },
      select: { id: true },
    });
    sharerIds = found.map((u) => u.id);
  }

  const totalEaters = 1 + sharerIds.length;
  const sharedGroupId = sharerIds.length > 0 ? randomUUID() : null;

  // Split each macro evenly. Calories rounds to int; everything else stays
  // as a float to avoid losing precision on small portions.
  const split = (n: number) => n / totalEaters;
  const splitOpt = (n: number | null | undefined) => (n == null ? null : n / totalEaters);

  const baseData = {
    imageUrl: body.imageUrl || null,
    caption: body.caption,
    location: body.location,
    mealType: body.mealType,
    isPublic,
    userEdited: body.userEdited ?? false,
    sharedGroupId,
    sharedById: sharedGroupId ? user.id : null,

    mealName: body.mealName,
    mealNameLocal: body.mealNameLocal || null,
    cuisine: body.cuisine || null,
    servingSizeG: splitOpt(body.servingSizeG ?? null),
    caloriesKcal: Math.round(split(body.caloriesKcal)),
    proteinG: split(body.proteinG),
    carbsG: split(body.carbsG),
    fatG: split(body.fatG),
    fiberG: splitOpt(body.fiberG ?? null),
    sugarG: splitOpt(body.sugarG ?? null),
    sodiumMg: splitOpt(body.sodiumMg ?? null),
    isVegetarian: body.isVegetarian ?? null,
    mainIngredients: body.mainIngredients ?? [],
    aiConfidence: body.aiConfidence || null,
  };

  // The creator's row carries the competition tag (if any). Friends'
  // rows don't — we don't auto-enroll them in the creator's competition.
  const allUserIds = [user.id, ...sharerIds];
  await prisma.mealLog.createMany({
    data: allUserIds.map((uid) => ({
      ...baseData,
      userId: uid,
      competitionId: uid === user.id ? competitionId : null,
    })),
  });

  // Bump per-user totals + streak for everyone the meal counts toward.
  await Promise.all(allUserIds.map((uid) =>
    prisma.user.update({ where: { id: uid }, data: { totalMeals: { increment: 1 } } })
      .then(() => bumpStreak(uid))
  ));

  if (competitionId) await recomputeScore(user.id, competitionId);

  // Invalidate public feed cache.
  if (isPublic) await safeRedis(async (r) => r.del("feed:public:p1"), 0);

  // Return the creator's row so the existing client flow (redirect to feed)
  // still works.
  const meal = await prisma.mealLog.findFirst({
    where: { userId: user.id, ...(sharedGroupId ? { sharedGroupId } : { sharedGroupId: null }) },
    orderBy: { createdAt: "desc" },
  });

  // Persist per-item breakdown under the creator's MealLog. Item macros
  // are NOT split across sharers — they describe the original full plate.
  if (meal && body.items?.length) {
    await prisma.mealItem.createMany({
      data: body.items.map((it) => ({
        mealLogId: meal.id,
        foodId: null,
        geminiIdentifiedName: it.geminiName,
        matchedFoodName: it.matchedFoodName ?? it.displayName ?? null,
        similarityScore: it.similarity ?? null,
        matchWasAuto: it.autoConfirmed,
        quantityG: it.quantityG,
        quantityDescription: it.quantityDescription ?? null,
        caloriesKcal: it.caloriesKcal,
        proteinG: it.proteinG,
        carbsG: it.carbsG,
        fatG: it.fatG,
        fiberG: it.fiberG ?? 0,
        userConfirmed: it.autoConfirmed,
      })),
    });

    // Write-through to Dish cache. Cache hits bump confirmedCount, misses
    // insert a new row, edits overwrite + bump editedCount.
    const userEdited = body.userEdited ?? false;
    const cacheSource = userEdited ? "gemini-edited-by-user" : "gemini-confirmed-by-user";
    Promise.all(
      body.items
        .filter((it) => it.source === "dish-cache" || it.source === "gemini-dish")
        .map((it) => {
          const servingG = it.standardServingG ?? it.quantityG ?? 100;
          // Reverse the portion scale to recover per-serving macros from the
          // saved per-portion macros: per-portion / portion * standardServing.
          const factor = it.quantityG > 0 ? servingG / it.quantityG : 1;
          return upsertDish({
            query: it.displayName ?? it.geminiName,
            displayName: it.displayName ?? it.geminiName,
            servingG,
            servingLabel: it.quantityDescription ?? null,
            kcalPerServing: it.caloriesKcal * factor,
            proteinG: it.proteinG * factor,
            carbsG: it.carbsG * factor,
            fatG: it.fatG * factor,
            fiberG: (it.fiberG ?? 0) * factor,
            cuisine: body.cuisine ?? null,
            source: cacheSource,
            edited: userEdited,
          }).catch((e) => console.warn("[meals.POST] dish upsert failed", e));
        }),
    ).catch(() => {});
  }

  return NextResponse.json({ meal, sharedCount: sharerIds.length });
}
