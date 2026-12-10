import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { recomputeScore } from "@/lib/competitions";
import { upsertDish } from "@/lib/food/dishLookup";
import { safeRedis } from "@/lib/redis";
import { hiddenUserIds } from "@/lib/moderation";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const me = await getCurrentUser();
  const hidden = await hiddenUserIds(me?.id);
  const meal = await prisma.mealLog.findUnique({
    where: { id: params.id },
    include: {
      user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      comments: {
        orderBy: { createdAt: "asc" },
        take: 100,
        include: { user: { select: { username: true, displayName: true, avatarUrl: true } } },
      },
    },
  });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // Private meals are visible only to their owner.
  if (!meal.isPublic && meal.userId !== me?.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  // Blocked either way — the meal simply doesn't exist for this viewer.
  // 404 rather than 403 so we don't confirm the account is still there.
  if (hidden.includes(meal.userId)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // Comments from blocked accounts drop out of the thread.
  if (hidden.length) {
    meal.comments = meal.comments.filter((c) => !hidden.includes(c.userId));
  }

  let liked = false;
  let saved = false;
  if (me) {
    const [l, s] = await Promise.all([
      prisma.mealLike.findUnique({ where: { userId_mealId: { userId: me.id, mealId: meal.id } } }).catch(() => null),
      prisma.mealSave.findUnique({ where: { userId_mealId: { userId: me.id, mealId: meal.id } } }).catch(() => null),
    ]);
    liked = !!l;
    saved = !!s;
  }

  // If this is part of a shared meal, surface everyone who's eating it
  // (creator + friends) so the detail page can show "Shared with @x, @y".
  let sharedWith: { id: string; username: string; displayName: string; avatarUrl: string | null }[] = [];
  if (meal.sharedGroupId) {
    const siblings = await prisma.mealLog.findMany({
      where: {
        sharedGroupId: meal.sharedGroupId,
        NOT: { userId: meal.userId },
        ...(hidden.length ? { userId: { notIn: hidden } } : {}),
      },
      select: {
        user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });
    sharedWith = siblings.map((s) => s.user);
  }

  const isMine = !!me && meal.userId === me.id;
  return NextResponse.json({ meal: { ...meal, liked, saved, sharedWith, isMine } });
}

// PATCH — owner-only edit. Macros come in as FULL-plate values (matching the
// detail-page display). We re-divide by the new total eater count and apply
// to every row in the sharedGroupId.
//
// Sharer-set semantics:
//   - body.sharedWithUserIds is the FULL desired set (excluding owner)
//   - new IDs → insert MealLog rows (with current per-person macros)
//   - dropped IDs → delete those MealLog rows
//   - everyone left + owner → re-divide macros against newCount
//
// Privacy flip semantics (private mode):
//   - Owner's row goes private + leaves the sharedGroupId
//   - Sharers' rows stay public on their own profiles, link among themselves
//   - We don't redistribute macros — sharers ate what they ate
const Patch = z.object({
  caloriesKcal: z.number().int().nonnegative().optional(),
  proteinG: z.number().nonnegative().optional(),
  carbsG: z.number().nonnegative().optional(),
  fatG: z.number().nonnegative().optional(),
  fiberG: z.number().nonnegative().nullable().optional(),
  sugarG: z.number().nonnegative().nullable().optional(),
  sodiumMg: z.number().nonnegative().nullable().optional(),
  caption: z.string().max(300).nullable().optional(),
  location: z.string().max(100).nullable().optional(),
  mealType: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK", "DESSERT"]).nullable().optional(),
  cuisine: z.string().max(50).nullable().optional(),
  isPublic: z.boolean().optional(),
  competitionId: z.string().nullable().optional(),
  sharedWithUserIds: z.array(z.string()).max(9).optional(),

  // Coffee fields — patched by the post-log barista quiz on the detail screen.
  // Applied verbatim to every row in the share group; coffee fields aren't
  // macro-divided.
  caffeineMg: z.number().int().min(0).max(500).nullable().optional(),
  servingMl:  z.number().int().min(20).max(1000).nullable().optional(),
  brewMethod: z.enum([
    "ESPRESSO","FILTER","POUR_OVER","FRENCH_PRESS","MOKA","AEROPRESS",
    "COLD_BREW","INSTANT","TURKISH","SOUTH_INDIAN_FILTER","OTHER",
  ]).nullable().optional(),
  milkType: z.enum([
    "NONE","WHOLE","SKIM","OAT","ALMOND","SOY","COCONUT","BUFFALO","OTHER",
  ]).nullable().optional(),
  sizeLabel:  z.string().max(20).nullable().optional(),
  stickerUrl: z.string().url().nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body;
  try { body = Patch.parse(await req.json()); }
  catch (e: any) { return NextResponse.json({ error: "validation", details: e.errors }, { status: 400 }); }

  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (meal.userId !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  // Pull the current group (owner's row + any sharers).
  const groupRows = meal.sharedGroupId
    ? await prisma.mealLog.findMany({ where: { sharedGroupId: meal.sharedGroupId } })
    : [meal];
  const currentSharerIds = groupRows.filter((r) => r.userId !== user.id).map((r) => r.userId);

  // ── Resolve final isPublic + sharer set ────────────────────────────────────
  const wantPublic = body.isPublic ?? meal.isPublic;
  // Private meals have no sharers. Force-empty if going private.
  const desiredSharerIdsRaw = wantPublic
    ? Array.from(new Set(body.sharedWithUserIds ?? currentSharerIds)).filter((id) => id !== user.id)
    : [];

  let desiredSharerIds: string[] = [];
  if (desiredSharerIdsRaw.length > 0) {
    const found = await prisma.user.findMany({
      where: { id: { in: desiredSharerIdsRaw } },
      select: { id: true },
    });
    desiredSharerIds = found.map((u) => u.id);
  }

  // ── Resolve full-plate macros (caller passes full plate, DB stores split) ──
  const eatersBefore = groupRows.length;
  const fullCalories = body.caloriesKcal ?? Math.round(meal.caloriesKcal * eatersBefore);
  const fullProtein  = body.proteinG    ?? +(meal.proteinG * eatersBefore).toFixed(1);
  const fullCarbs    = body.carbsG      ?? +(meal.carbsG   * eatersBefore).toFixed(1);
  const fullFat      = body.fatG        ?? +(meal.fatG     * eatersBefore).toFixed(1);
  const fullFiber    = body.fiberG !== undefined
    ? body.fiberG
    : (meal.fiberG != null ? +(meal.fiberG * eatersBefore).toFixed(1) : null);
  const fullSugar    = body.sugarG !== undefined
    ? body.sugarG
    : (meal.sugarG != null ? +(meal.sugarG * eatersBefore).toFixed(1) : null);
  const fullSodium   = body.sodiumMg !== undefined
    ? body.sodiumMg
    : (meal.sodiumMg != null ? +(meal.sodiumMg * eatersBefore).toFixed(1) : null);

  // ── Decide final group shape ───────────────────────────────────────────────
  // Owner is in the group iff the meal stays public OR isn't shared at all.
  // (Per spec (a), private flip removes only the owner from the group.)
  const ownerStays = wantPublic;
  const finalGroupUserIds = ownerStays
    ? [user.id, ...desiredSharerIds]
    : desiredSharerIds; // (always [] when going private)
  const finalEaters = Math.max(1, ownerStays ? finalGroupUserIds.length : 1 + desiredSharerIds.length);
  // ↑ When owner goes private, finalEaters for owner's row is 1 (their own private meal).
  //   For sharers' rows still in the group, we keep their division at the original eatersBefore
  //   since we're not re-dividing on privacy flip per spec.

  const split = (n: number) => n / finalEaters;
  const splitInt = (n: number) => Math.round(split(n));

  // ── Apply changes ──────────────────────────────────────────────────────────
  const competitionChanged = body.competitionId !== undefined && body.competitionId !== meal.competitionId;
  const macrosChanged = (
    fullCalories !== Math.round(meal.caloriesKcal * eatersBefore) ||
    fullProtein  !== +(meal.proteinG * eatersBefore).toFixed(1) ||
    fullCarbs    !== +(meal.carbsG   * eatersBefore).toFixed(1) ||
    fullFat      !== +(meal.fatG     * eatersBefore).toFixed(1)
  );

  await prisma.$transaction(async (tx) => {
    if (wantPublic) {
      // Stay public (or go from private→public). Standard sharer reconciliation.

      // Sharer diff
      const wantedSet = new Set(desiredSharerIds);
      const currentSet = new Set(currentSharerIds);
      const toAdd = desiredSharerIds.filter((id) => !currentSet.has(id));
      const toRemove = currentSharerIds.filter((id) => !wantedSet.has(id));

      // Pick a sharedGroupId: keep existing if any, else mint one if we now
      // have sharers; else null (solo public).
      const groupId = meal.sharedGroupId ?? (desiredSharerIds.length > 0 ? randomUUID() : null);

      // Common per-person payload for every row in the group (after re-divide).
      const sharedPatch = {
        caption: body.caption !== undefined ? body.caption : meal.caption,
        location: body.location !== undefined ? body.location : meal.location,
        mealType: body.mealType !== undefined ? body.mealType : meal.mealType,
        cuisine:  body.cuisine  !== undefined ? body.cuisine  : meal.cuisine,
        isPublic: true,
        sharedGroupId: groupId,
        sharedById: groupId ? user.id : null,
        caloriesKcal: splitInt(fullCalories),
        proteinG: split(fullProtein),
        carbsG:   split(fullCarbs),
        fatG:     split(fullFat),
        fiberG:   fullFiber  != null ? split(fullFiber)  : null,
        sugarG:   fullSugar  != null ? split(fullSugar)  : null,
        sodiumMg: fullSodium != null ? split(fullSodium) : null,
        servingSizeG: meal.servingSizeG != null
          ? (meal.servingSizeG * eatersBefore) / finalEaters
          : null,
      };

      // Update existing rows that are still in the group (owner + retained sharers).
      const retainedUserIds = [user.id, ...currentSharerIds.filter((id) => wantedSet.has(id))];
      if (retainedUserIds.length > 0) {
        await tx.mealLog.updateMany({
          where: meal.sharedGroupId
            ? { sharedGroupId: meal.sharedGroupId, userId: { in: retainedUserIds } }
            : { id: meal.id },
          data: sharedPatch,
        });
      }

      // Owner's row owns the competition tag — apply that separately.
      const ownerCompetitionId = body.competitionId !== undefined ? body.competitionId : meal.competitionId;
      await tx.mealLog.update({
        where: { id: meal.id },
        data: { competitionId: ownerCompetitionId },
      });

      // Drop sharer rows that were removed.
      if (toRemove.length > 0) {
        await tx.mealLog.deleteMany({
          where: { sharedGroupId: meal.sharedGroupId ?? "__none__", userId: { in: toRemove } },
        });
        // Decrement removed sharers' totalMeals.
        for (const uid of toRemove) {
          await tx.user.update({ where: { id: uid }, data: { totalMeals: { decrement: 1 } } });
        }
      }

      // Insert new sharer rows (clones of the owner's updated row, no competition).
      if (toAdd.length > 0 && groupId) {
        const ownerRow = await tx.mealLog.findUnique({ where: { id: meal.id } });
        if (ownerRow) {
          await tx.mealLog.createMany({
            data: toAdd.map((uid) => ({
              userId: uid,
              imageUrl: ownerRow.imageUrl,
              caption: ownerRow.caption,
              location: ownerRow.location,
              mealType: ownerRow.mealType,
              isPublic: true,
              userEdited: ownerRow.userEdited,
              sharedGroupId: groupId,
              sharedById: user.id,
              mealName: ownerRow.mealName,
              mealNameLocal: ownerRow.mealNameLocal,
              cuisine: ownerRow.cuisine,
              servingSizeG: ownerRow.servingSizeG,
              caloriesKcal: ownerRow.caloriesKcal,
              proteinG: ownerRow.proteinG,
              carbsG: ownerRow.carbsG,
              fatG: ownerRow.fatG,
              fiberG: ownerRow.fiberG,
              sugarG: ownerRow.sugarG,
              sodiumMg: ownerRow.sodiumMg,
              isVegetarian: ownerRow.isVegetarian,
              mainIngredients: ownerRow.mainIngredients,
              aiConfidence: ownerRow.aiConfidence,
              competitionId: null,
            })),
          });
          for (const uid of toAdd) {
            await tx.user.update({ where: { id: uid }, data: { totalMeals: { increment: 1 } } });
          }
        }
      }
    } else {
      // Going private (or staying private). Owner's row leaves the group;
      // sharers stay public + link among themselves. We do NOT re-divide
      // sharers' macros — they ate what they ate.
      await tx.mealLog.update({
        where: { id: meal.id },
        data: {
          isPublic: false,
          sharedGroupId: null,
          sharedById: null,
          // Owner's portion stays at what they actually ate (per-person
          // value already in DB). No macro change unless caller edited.
          caloriesKcal: body.caloriesKcal !== undefined ? splitInt(fullCalories) : meal.caloriesKcal,
          proteinG:     body.proteinG    !== undefined ? split(fullProtein)      : meal.proteinG,
          carbsG:       body.carbsG      !== undefined ? split(fullCarbs)        : meal.carbsG,
          fatG:         body.fatG        !== undefined ? split(fullFat)          : meal.fatG,
          fiberG:       body.fiberG      !== undefined ? (fullFiber  != null ? split(fullFiber)  : null) : meal.fiberG,
          sugarG:       body.sugarG      !== undefined ? (fullSugar  != null ? split(fullSugar)  : null) : meal.sugarG,
          sodiumMg:     body.sodiumMg    !== undefined ? (fullSodium != null ? split(fullSodium) : null) : meal.sodiumMg,
          caption: body.caption !== undefined ? body.caption : meal.caption,
          location: body.location !== undefined ? body.location : meal.location,
          mealType: body.mealType !== undefined ? body.mealType : meal.mealType,
          cuisine:  body.cuisine  !== undefined ? body.cuisine  : meal.cuisine,
          // Private meals can't be in competitions.
          competitionId: null,
        },
      });
    }
  });

  // ── Side effects ───────────────────────────────────────────────────────────
  // Competition leaderboard: recompute for old + new comp if either touched
  // by macros / sharer / comp changes.
  const compIdsToRefresh = new Set<string>();
  if (meal.competitionId) compIdsToRefresh.add(meal.competitionId);
  if (body.competitionId) compIdsToRefresh.add(body.competitionId);
  if (compIdsToRefresh.size > 0 && (competitionChanged || macrosChanged)) {
    for (const cid of compIdsToRefresh) {
      await recomputeScore(user.id, cid).catch(() => {});
    }
  }

  // Dish cache: blend the edit if macros materially changed.
  if (macrosChanged) {
    upsertDish({
      query: meal.mealName,
      displayName: meal.mealName,
      servingG: (meal.servingSizeG && meal.servingSizeG > 0) ? meal.servingSizeG * eatersBefore : 200,
      servingLabel: null,
      kcalPerServing: fullCalories,
      proteinG: fullProtein,
      carbsG: fullCarbs,
      fatG: fullFat,
      fiberG: fullFiber,
      sugarG: fullSugar,
      sodiumMg: fullSodium,
      cuisine: meal.cuisine,
      source: "gemini-edited-by-user",
      edited: true,
    }).catch((e) => console.warn("[meals.PATCH] dish blend failed", e));
  }

  // Coffee fields — apply verbatim to every row in the share group. These
  // are properties of the drink itself (caffeine, serving, brew, milk, size,
  // sticker), not macros, so no splitting needed. Run outside the main
  // transaction since they're additive and never collide with sharer/macro
  // reshuffles above.
  const coffeePatch: Record<string, unknown> = {};
  if (body.caffeineMg !== undefined) coffeePatch.caffeineMg = body.caffeineMg;
  if (body.servingMl  !== undefined) coffeePatch.servingMl  = body.servingMl;
  if (body.brewMethod !== undefined) coffeePatch.brewMethod = body.brewMethod;
  if (body.milkType   !== undefined) coffeePatch.milkType   = body.milkType;
  if (body.sizeLabel  !== undefined) coffeePatch.sizeLabel  = body.sizeLabel;
  if (body.stickerUrl !== undefined) coffeePatch.stickerUrl = body.stickerUrl;
  if (Object.keys(coffeePatch).length > 0) {
    await prisma.mealLog.updateMany({
      where: meal.sharedGroupId
        ? { sharedGroupId: meal.sharedGroupId }
        : { id: meal.id },
      data: coffeePatch,
    });
  }

  // Invalidate public feed cache.
  await safeRedis(async (r) => r.del("feed:public:p1"), 0);

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const meal = await prisma.mealLog.findUnique({ where: { id: params.id } });
  if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (meal.userId !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  // Delete just this user's row. Shared-meal siblings (other eaters) stay
  // intact — they each have their own MealLog. Cascade handles likes,
  // comments, saves, and notifications via the schema.
  await prisma.$transaction([
    prisma.mealLog.delete({ where: { id: params.id } }),
    prisma.user.update({
      where: { id: user.id },
      data: { totalMeals: { decrement: 1 } },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
