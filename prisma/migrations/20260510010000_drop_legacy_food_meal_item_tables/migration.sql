-- Drop the legacy Food/FoodAlias/MealItem tables. None of them are read by
-- any application code anymore — Food/FoodAlias were the old fuzzy-matched
-- ingredient corpus, and MealItem was a per-item write that nothing queried.
-- Cache lookups now live entirely in Dish.

DROP TABLE IF EXISTS "MealItem";
DROP TABLE IF EXISTS "FoodAlias";
DROP TABLE IF EXISTS "Food";
