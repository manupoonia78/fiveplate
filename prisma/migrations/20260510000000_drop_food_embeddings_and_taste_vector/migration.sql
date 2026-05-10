-- Drop ingredient lookup infrastructure: Food embeddings, UserFoodProfile,
-- and all seeded Food rows. New flow uses Dish cache + legacy analyzeFood
-- only; nothing reads Food.embedding or UserFoodProfile.tasteVector anymore.

-- Drop the user taste-vector table (only consumer was the legacy matcher).
DROP TABLE IF EXISTS "UserFoodProfile";

-- Drop the Food embedding columns (only consumer was lookupIngredient).
ALTER TABLE "Food" DROP COLUMN IF EXISTS "embedding";
ALTER TABLE "Food" DROP COLUMN IF EXISTS "embeddingText";

-- Wipe Food rows. The table itself stays as the FK target for historical
-- MealItem.foodId values (onDelete: SetNull will null them out). New
-- MealItem writes set foodId=null directly.
DELETE FROM "Food";
