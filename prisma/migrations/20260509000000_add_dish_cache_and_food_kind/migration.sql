-- Phase 1: additive schema for the new food architecture.
-- Adds:
--   1. Food.kind column (default 'unknown') + index
--   2. New Dish table for composite/prepared-dish cache (per-serving macros, not per-100g)
-- No data is deleted or transformed. Composite-row classification + deletion is done
-- in a separate, reviewable migration.

-- ─── 1. Food.kind column ─────────────────────────────────────────────────────
ALTER TABLE "Food"
  ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'unknown';

CREATE INDEX IF NOT EXISTS "Food_kind_idx" ON "Food"("kind");

-- ─── 2. Dish table ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "Dish" (
  "id"                SERIAL          PRIMARY KEY,
  "name"              TEXT            NOT NULL UNIQUE,
  "displayName"       TEXT            NOT NULL,
  "aliases"           TEXT[]          NOT NULL DEFAULT '{}',
  "cuisine"           TEXT,
  "standardServingG"  DOUBLE PRECISION NOT NULL,
  "servingLabel"      TEXT,
  "kcalPerServing"    DOUBLE PRECISION NOT NULL,
  "proteinG"          DOUBLE PRECISION NOT NULL,
  "carbsG"            DOUBLE PRECISION NOT NULL,
  "fatG"              DOUBLE PRECISION NOT NULL,
  "fiberG"            DOUBLE PRECISION,
  "ingredientsHint"   TEXT[]          NOT NULL DEFAULT '{}',
  "source"            TEXT            NOT NULL,
  "confirmedCount"    INTEGER         NOT NULL DEFAULT 1,
  "editedCount"       INTEGER         NOT NULL DEFAULT 0,
  "trusted"           BOOLEAN         NOT NULL DEFAULT false,
  "embedding"         vector(768),
  "embeddingText"     TEXT,
  "createdAt"         TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"         TIMESTAMP(3)    NOT NULL
);

CREATE INDEX IF NOT EXISTS "Dish_cuisine_idx" ON "Dish"("cuisine");
CREATE INDEX IF NOT EXISTS "Dish_trusted_idx" ON "Dish"("trusted");

-- IVFFlat index for cosine similarity on dish-name embeddings.
-- Same pattern as the Food.embedding index (see 20260508120000_gemini_embeddings_768d).
CREATE INDEX IF NOT EXISTS "Dish_embedding_ivfflat_idx"
  ON "Dish" USING ivfflat ("embedding" vector_cosine_ops)
  WITH (lists = 50);
