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

  // Cache provenance from analyzeMeal — drives the Dish cache write-through.
  cacheSource: z.enum(["dish-cache", "gemini-dish"]).optional(),
  cachedDishId: z.number().int().nullable().optional(),
  standardServingG: z.number().positive().optional(),

  // Coffee-specific fields. Only meaningful when kind=COFFEE. The client
  // collects brew/milk via the post-log "barista quiz" so these are all
  // optional on first save and can be patched later via PATCH /api/meals/[id].
  kind: z.enum(["MEAL", "COFFEE", "ALCOHOL"]).optional().default("MEAL"),
  caffeineMg: z.number().int().min(0).max(500).optional().nullable(),
  servingMl:  z.number().int().min(20).max(1000).optional().nullable(),
  brewMethod: z.enum([
    "ESPRESSO","FILTER","POUR_OVER","FRENCH_PRESS","MOKA","AEROPRESS",
    "COLD_BREW","INSTANT","TURKISH","SOUTH_INDIAN_FILTER","OTHER",
  ]).optional().nullable(),
  milkType: z.enum([
    "NONE","WHOLE","SKIM","OAT","ALMOND","SOY","COCONUT","BUFFALO","OTHER",
  ]).optional().nullable(),
  sizeLabel:  z.string().max(20).optional().nullable(),
  stickerUrl: z.string().url().optional().nullable(),

  // Alcohol-specific (kind=ALCOHOL). Ethanol is stored in grams; the client
  // renders units/standard drinks from it. `servingMl` above is the pour.
  abvPct:   z.number().min(0).max(60).optional().nullable(),
  alcoholG: z.number().min(0).max(200).optional().nullable(),

  // Restaurant / place data — captured when the user picks from the
  // location autocomplete. `location` (above) stays as the display string
  // so we don't break existing feed queries; these are the structured
  // fields we can filter/aggregate on.
  placeId:      z.string().max(200).optional().nullable(),
  placeName:    z.string().max(200).optional().nullable(),
  placeAddress: z.string().max(300).optional().nullable(),
  placeLat:     z.number().optional().nullable(),
  placeLng:     z.number().optional().nullable(),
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

    // Coffee fields. Default everything to null for meal logs so the row
    // shape is uniform; the Brews query filters by kind=COFFEE.
    kind: body.kind ?? "MEAL",
    caffeineMg: body.kind === "COFFEE" ? (body.caffeineMg ?? null) : null,
    // Serving volume belongs to both drink kinds — a pint and a flat white
    // are both "how much liquid".
    servingMl:  body.kind === "COFFEE" || body.kind === "ALCOHOL"
      ? (body.servingMl ?? null) : null,
    brewMethod: body.kind === "COFFEE" ? (body.brewMethod ?? null) : null,
    milkType:   body.kind === "COFFEE" ? (body.milkType   ?? null) : null,
    sizeLabel:  body.kind === "COFFEE" || body.kind === "ALCOHOL"
      ? (body.sizeLabel ?? null) : null,
    stickerUrl: body.kind === "COFFEE" ? (body.stickerUrl ?? null) : null,

    abvPct:   body.kind === "ALCOHOL" ? (body.abvPct   ?? null) : null,
    alcoholG: body.kind === "ALCOHOL" ? (splitOpt(body.alcoholG ?? null)) : null,

    placeId:      body.placeId      ?? null,
    placeName:    body.placeName    ?? null,
    placeAddress: body.placeAddress ?? null,
    placeLat:     body.placeLat     ?? null,
    placeLng:     body.placeLng     ?? null,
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

  // Write-through to Dish cache. Cache hits bump confirmedCount, edits blend
  // via weighted average. Driven by cacheSource from analyzeMeal — covers
  // both the cache-hit and Gemini-fallback paths. Skipped for coffees:
  // Dish cache stores per-100g food nutrition, not per-cup drinks.
  // Dish cache stores per-100g food nutrition — neither drink kind belongs.
  if (body.cacheSource && body.kind === "MEAL") {
    const userEdited = body.userEdited ?? false;
    const source = userEdited ? "gemini-edited-by-user" : "gemini-confirmed-by-user";
    // body macros are full-plate (not yet split). servingG is the canonical
    // standard serving — for cache hits, the row's existing standardServingG;
    // for Gemini fallback, analyzeFood's serving_size_g.
    const servingG = body.standardServingG ?? body.servingSizeG ?? 200;
    upsertDish({
      query: body.mealName,
      displayName: body.mealName,
      servingG,
      servingLabel: null,
      kcalPerServing: body.caloriesKcal,
      proteinG: body.proteinG,
      carbsG: body.carbsG,
      fatG: body.fatG,
      fiberG: body.fiberG ?? null,
      sugarG: body.sugarG ?? null,
      sodiumMg: body.sodiumMg ?? null,
      cuisine: body.cuisine ?? null,
      source,
      edited: userEdited,
    }).catch((e) => console.warn("[meals.POST] dish upsert failed", e));
  }

  // Return the creator's row so the existing client flow (redirect to feed)
  // still works.
  const meal = await prisma.mealLog.findFirst({
    where: { userId: user.id, ...(sharedGroupId ? { sharedGroupId } : { sharedGroupId: null }) },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ meal, sharedCount: sharerIds.length });
}
