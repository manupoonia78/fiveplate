-- Switch food / taste embeddings from OpenAI text-embedding-3-small (1536d)
-- to Gemini text-embedding-004 (768d). Safe to ALTER TYPE because no row
-- has a non-NULL embedding yet — the OpenAI seed pass hit insufficient_quota
-- before any vector landed.

DROP INDEX IF EXISTS food_embedding_ivfflat_idx;

ALTER TABLE "Food"            ALTER COLUMN "embedding"   TYPE vector(768);
ALTER TABLE "UserFoodProfile" ALTER COLUMN "tasteVector" TYPE vector(768);
