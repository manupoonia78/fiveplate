-- Food matching layer: pgvector extension + tables Prisma can't model.
-- Run this BEFORE `prisma migrate dev` so the Unsupported("vector(1536)")
-- columns Prisma generates resolve to a real type.

CREATE EXTENSION IF NOT EXISTS vector;

-- The Food, FoodAlias, MealItem, MealCorrection, UserFoodProfile tables
-- themselves are created by Prisma from schema.prisma. The vector columns
-- and their indexes are added here because Prisma can't generate them.

-- IVFFlat: good for ≤500K rows with periodic reindexing. Switch to HNSW
-- only once the corpus crosses that threshold (per the build doc).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'Food' AND column_name = 'embedding') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS food_embedding_ivfflat_idx
             ON "Food" USING ivfflat (embedding vector_cosine_ops)
             WITH (lists = 100)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS food_name_aliases_gin_idx
             ON "Food" USING gin ("nameAliases")';
  END IF;
END $$;

-- Trigram-style alias lookup is exact-lowercase; we already have a unique
-- index on FoodAlias.alias from Prisma, so nothing extra needed here.
