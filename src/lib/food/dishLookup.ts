// Composite-dish cache lookups.
//
//   normalizeName()   — canonical key for Dish.name and exact alias hits
//   lookupDish()      — exact / alias / embedding ladder
//   upsertDish()      — write-through after a user confirms or edits macros
//
// Lookup ladder:
//   1. exact match on normalized name (Dish.name OR alias hit)
//   2. embedding cosine ≥ 0.90 (only fires for 1-3 char spelling variants
//      like "biriyani" vs "biryani"; threshold is intentionally high so we
//      never blend two distinct dishes)

import { prisma } from "@/lib/prisma";
import { embedOne, toVectorLiteral, type Embedding } from "./embed";

export type DishHit = {
  dishId: number;
  name: string;
  displayName: string;
  standardServingG: number;
  servingLabel: string | null;
  kcalPerServing: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  trusted: boolean;
  matchType: "exact" | "alias" | "embedding";
  similarity: number;
};

export const DISH_EMBEDDING_THRESHOLD = 0.9;

export function normalizeName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

// ─── Dish cache ──────────────────────────────────────────────────────────────

// Cheap DB-only check (steps 1+2 of the ladder, no embedding).
// Multi-item callers run this for every item upfront, then batch-embed only
// the queries that miss exact/alias — saves an embedding call per cache hit.
export async function lookupDishExactOrAlias(query: string): Promise<DishHit | null> {
  const norm = normalizeName(query);
  if (!norm) return null;

  const exact = await prisma.dish.findUnique({ where: { name: norm } });
  if (exact) return toDishHit(exact, "exact", 1);

  const aliasHit = await prisma.dish.findFirst({ where: { aliases: { has: norm } } });
  if (aliasHit) return toDishHit(aliasHit, "alias", 1);

  return null;
}

// Vector-only step. Expects a pre-computed embedding so callers can amortize
// embedding cost across many lookups.
export async function lookupDishVector(queryVec: Embedding): Promise<DishHit | null> {
  try {
    const lit = toVectorLiteral(queryVec);
    const rows: Array<{
      id: number; name: string; displayName: string;
      standardServingG: number; servingLabel: string | null;
      kcalPerServing: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null;
      trusted: boolean; similarity: number;
    }> = await prisma.$queryRawUnsafe(
      `SELECT id, name, "displayName", "standardServingG", "servingLabel",
              "kcalPerServing", "proteinG", "carbsG", "fatG", "fiberG", trusted,
              1 - (embedding <=> $1::vector) AS similarity
       FROM "Dish"
       WHERE embedding IS NOT NULL
       ORDER BY embedding <=> $1::vector
       LIMIT 1`,
      lit,
    );
    const top = rows[0];
    if (top && Number(top.similarity) >= DISH_EMBEDDING_THRESHOLD) {
      return {
        dishId: top.id,
        name: top.name,
        displayName: top.displayName,
        standardServingG: top.standardServingG,
        servingLabel: top.servingLabel,
        kcalPerServing: top.kcalPerServing,
        proteinG: top.proteinG,
        carbsG: top.carbsG,
        fatG: top.fatG,
        fiberG: top.fiberG,
        trusted: top.trusted,
        matchType: "embedding",
        similarity: Number(top.similarity),
      };
    }
  } catch (e) {
    console.warn("[lookupDishVector] failed", e);
  }
  return null;
}

// Combined ladder used by Mode A (single dish name). Runs exact → alias →
// embedding-fallback all in one call. Lazy-embeds only when the cheap
// checks miss.
export async function lookupDish(
  query: string,
  // Optional pre-computed embedding. Multi-item callers (list / vision mode)
  // pass a pre-computed embedding to skip a redundant Gemini call.
  queryVec?: Embedding,
): Promise<DishHit | null> {
  const norm = normalizeName(query);
  if (!norm) return null;

  const cheap = await lookupDishExactOrAlias(query);
  if (cheap) return cheap;

  const vec = queryVec ?? await embedOne(norm);
  return await lookupDishVector(vec);
}

function toDishHit(d: {
  id: number; name: string; displayName: string;
  standardServingG: number; servingLabel: string | null;
  kcalPerServing: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null;
  trusted: boolean;
}, matchType: "exact" | "alias", similarity: number): DishHit {
  return {
    dishId: d.id, name: d.name, displayName: d.displayName,
    standardServingG: d.standardServingG, servingLabel: d.servingLabel,
    kcalPerServing: d.kcalPerServing, proteinG: d.proteinG,
    carbsG: d.carbsG, fatG: d.fatG, fiberG: d.fiberG,
    trusted: d.trusted, matchType, similarity,
  };
}

// ─── Write-through after user save ───────────────────────────────────────────
// Upsert a Dish row from a saved meal. Bumps confirmedCount on cache hits,
// inserts a new row on misses. Embedding is generated async (best-effort) so
// the next user with a spelling variant gets an embedding-match.

export type DishUpsertInput = {
  query: string;              // user-typed dish name (or normalized name from analyzer)
  displayName: string;        // user-facing capitalization
  servingG: number;
  servingLabel?: string | null;
  kcalPerServing: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number | null;
  ingredients?: string[];
  cuisine?: string | null;
  source: "gemini-confirmed-by-user" | "gemini-edited-by-user" | "admin-curated";
  edited: boolean;
};

export async function upsertDish(input: DishUpsertInput): Promise<number | null> {
  const norm = normalizeName(input.query);
  if (!norm) return null;

  const existing = await prisma.dish.findUnique({ where: { name: norm } });
  if (existing) {
    const next = await prisma.dish.update({
      where: { id: existing.id },
      data: input.edited
        ? {
            // User edited macros materially — overwrite stored values + bump editedCount.
            displayName: input.displayName,
            standardServingG: input.servingG,
            servingLabel: input.servingLabel ?? existing.servingLabel,
            kcalPerServing: input.kcalPerServing,
            proteinG: input.proteinG,
            carbsG: input.carbsG,
            fatG: input.fatG,
            fiberG: input.fiberG ?? existing.fiberG,
            editedCount: { increment: 1 },
            source: input.source,
          }
        : {
            // Pure confirm — bump confirmedCount, mark trusted at 3+.
            confirmedCount: { increment: 1 },
            trusted: existing.confirmedCount + 1 >= 3 && existing.editedCount === 0,
          },
    });
    return next.id;
  }

  const created = await prisma.dish.create({
    data: {
      name: norm,
      displayName: input.displayName,
      aliases: [],
      cuisine: input.cuisine ?? null,
      standardServingG: input.servingG,
      servingLabel: input.servingLabel ?? null,
      kcalPerServing: input.kcalPerServing,
      proteinG: input.proteinG,
      carbsG: input.carbsG,
      fatG: input.fatG,
      fiberG: input.fiberG ?? null,
      ingredientsHint: input.ingredients ?? [],
      source: input.source,
      confirmedCount: 1,
      editedCount: input.edited ? 1 : 0,
    },
  });

  // Best-effort embedding write — never block the save.
  embedDishAsync(created.id, norm).catch((e) =>
    console.warn("[upsertDish] embedding write failed", e),
  );
  return created.id;
}

async function embedDishAsync(dishId: number, normalizedName: string): Promise<void> {
  const vec = await embedOne(normalizedName);
  const lit = toVectorLiteral(vec);
  await prisma.$executeRawUnsafe(
    `UPDATE "Dish" SET embedding = $1::vector, "embeddingText" = $2 WHERE id = $3`,
    lit,
    normalizedName,
    dishId,
  );
}
