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
  sugarG: number | null;
  sodiumMg: number | null;
  trusted: boolean;
  matchType: "exact" | "alias" | "embedding";
  similarity: number;
};

export const DISH_EMBEDDING_THRESHOLD = 0.9;

// Words that meaningfully change a dish's macros. If the embedding kNN match
// differs from the query by any of these tokens, we reject the match — it's
// a different dish, not a typo. Catches the "burger" vs "chicken burger",
// "pasta" vs "veg pasta", "biryani" vs "mutton biryani" failure mode.
const DISCRIMINATOR_TOKENS = new Set([
  "chicken", "mutton", "beef", "pork", "lamb", "prawn", "shrimp", "fish",
  "egg", "eggless", "paneer", "tofu", "soya", "soy", "mushroom",
  "veg", "vegan", "nonveg",
  "cheese", "mozzarella", "double",
  "mango", "chocolate", "vanilla", "strawberry", "banana",
]);

export function normalizeName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function tokensOf(name: string): Set<string> {
  return new Set(name.split(/\s+/).filter(Boolean));
}

// True if the symmetric token diff between query and matched name contains
// any discriminator. Used to gate embedding-only matches.
function hasDiscriminatorMismatch(query: string, matched: string): boolean {
  const q = tokensOf(normalizeName(query));
  const m = tokensOf(normalizeName(matched));
  for (const t of q) if (!m.has(t) && DISCRIMINATOR_TOKENS.has(t)) return true;
  for (const t of m) if (!q.has(t) && DISCRIMINATOR_TOKENS.has(t)) return true;
  return false;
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
// embedding cost across many lookups. The original query string is required
// for the discriminator-token guard — embedding similarity alone can't tell
// "burger" apart from "chicken burger".
export async function lookupDishVector(
  queryVec: Embedding,
  queryName: string,
): Promise<DishHit | null> {
  try {
    const lit = toVectorLiteral(queryVec);
    const rows: Array<{
      id: number; name: string; displayName: string;
      standardServingG: number; servingLabel: string | null;
      kcalPerServing: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null;
      sugarG: number | null; sodiumMg: number | null;
      trusted: boolean; similarity: number;
    }> = await prisma.$queryRawUnsafe(
      `SELECT id, name, "displayName", "standardServingG", "servingLabel",
              "kcalPerServing", "proteinG", "carbsG", "fatG", "fiberG",
              "sugarG", "sodiumMg", trusted,
              1 - (embedding <=> $1::vector) AS similarity
       FROM "Dish"
       WHERE embedding IS NOT NULL
       ORDER BY embedding <=> $1::vector
       LIMIT 1`,
      lit,
    );
    const top = rows[0];
    if (top && Number(top.similarity) >= DISH_EMBEDDING_THRESHOLD) {
      if (hasDiscriminatorMismatch(queryName, top.name)) {
        // Embedding score is high but a meaning-changing word differs
        // ("chicken burger" vs "burger"). Treat as a miss — let the caller
        // fall through to Gemini so we get the right macros + a new row.
        return null;
      }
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
        sugarG: top.sugarG,
        sodiumMg: top.sodiumMg,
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
  return await lookupDishVector(vec, norm);
}

function toDishHit(d: {
  id: number; name: string; displayName: string;
  standardServingG: number; servingLabel: string | null;
  kcalPerServing: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null;
  sugarG: number | null; sodiumMg: number | null;
  trusted: boolean;
}, matchType: "exact" | "alias", similarity: number): DishHit {
  return {
    dishId: d.id, name: d.name, displayName: d.displayName,
    standardServingG: d.standardServingG, servingLabel: d.servingLabel,
    kcalPerServing: d.kcalPerServing, proteinG: d.proteinG,
    carbsG: d.carbsG, fatG: d.fatG, fiberG: d.fiberG,
    sugarG: d.sugarG, sodiumMg: d.sodiumMg,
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
  sugarG?: number | null;
  sodiumMg?: number | null;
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
        ? blendEdit(existing, input)
        : {
            // Pure confirm — bump confirmedCount, mark trusted at 3+. Macros
            // stay as-is (the user agreed with them), but backfill any micro
            // the row is still missing so old cache entries heal over time.
            confirmedCount: { increment: 1 },
            trusted: existing.confirmedCount + 1 >= 3 && existing.editedCount === 0,
            ...(existing.sugarG == null && input.sugarG != null
              ? { sugarG: input.sugarG }
              : {}),
            ...(existing.sodiumMg == null && input.sodiumMg != null
              ? { sodiumMg: input.sodiumMg }
              : {}),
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
      sugarG: input.sugarG ?? null,
      sodiumMg: input.sodiumMg ?? null,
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

// Blend a user edit into the existing per-serving macros via weighted
// average. Each prior confirmation/edit counts as one observation; the new
// edit also counts as one. So new = (existing * w + edit * 1) / (w + 1)
// where w = confirmedCount + editedCount.
//
// We normalize the user's edit to the existing standardServingG before
// averaging so we're comparing per-serving macros at the same anchor —
// otherwise a 250g edit would distort the average against a 200g standard.
type ExistingDish = {
  standardServingG: number; servingLabel: string | null;
  kcalPerServing: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null;
  sugarG: number | null; sodiumMg: number | null;
  confirmedCount: number; editedCount: number;
};

function blendEdit(existing: ExistingDish, input: DishUpsertInput) {
  const w = Math.max(1, existing.confirmedCount + existing.editedCount);
  // Scale the user's per-serving macros to match existing.standardServingG so
  // both sides of the average are anchored to the same gram weight.
  const scale = existing.standardServingG / Math.max(1, input.servingG);
  const editKcal    = input.kcalPerServing * scale;
  const editProtein = input.proteinG * scale;
  const editCarbs   = input.carbsG * scale;
  const editFat     = input.fatG * scale;
  const editFiber   = (input.fiberG ?? existing.fiberG ?? 0) * scale;

  const blend = (cur: number, edit: number) => round1((cur * w + edit) / (w + 1));

  // Micros were only added to the cache later, so most rows start null.
  // Blending against a null would read it as 0 and halve the first real
  // observation — seed instead, and only average once both sides exist.
  const blendOptional = (cur: number | null, next: number | null | undefined) => {
    if (next == null) return cur;
    const scaled = next * scale;
    return cur == null ? round1(scaled) : blend(cur, scaled);
  };

  return {
    displayName: input.displayName,
    standardServingG: existing.standardServingG,
    servingLabel: input.servingLabel ?? existing.servingLabel,
    kcalPerServing: blend(existing.kcalPerServing, editKcal),
    proteinG: blend(existing.proteinG, editProtein),
    carbsG: blend(existing.carbsG, editCarbs),
    fatG: blend(existing.fatG, editFat),
    fiberG: blend(existing.fiberG ?? 0, editFiber),
    sugarG: blendOptional(existing.sugarG, input.sugarG),
    sodiumMg: blendOptional(existing.sodiumMg, input.sodiumMg),
    editedCount: { increment: 1 },
    source: input.source,
  };
}

function round1(n: number): number { return Math.round(n * 10) / 10; }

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
