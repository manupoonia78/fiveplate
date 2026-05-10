-- CreateEnum
CREATE TYPE "MealType" AS ENUM ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK', 'DRINK', 'DESSERT');

-- CreateEnum
CREATE TYPE "CompetitionType" AS ENUM ('CALORIES', 'PROTEIN', 'CARBS', 'FAT', 'MEAL_COUNT', 'CUSTOM_METRIC');

-- CreateEnum
CREATE TYPE "CompetitionStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "CompetitionScope" AS ENUM ('PUBLIC', 'FRIENDS', 'CITY', 'INVITED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('LIKE', 'COMMENT');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" VARCHAR(30) NOT NULL,
    "displayName" VARCHAR(60) NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "bio" VARCHAR(200),
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT 'IN',
    "isVeg" BOOLEAN NOT NULL DEFAULT false,
    "dietaryTags" TEXT[],
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastLogDate" TIMESTAMP(3),
    "totalMeals" INTEGER NOT NULL DEFAULT 0,
    "dailyCalories" INTEGER,
    "dailyProteinG" DOUBLE PRECISION,
    "dailyCarbsG" DOUBLE PRECISION,
    "dailyFatG" DOUBLE PRECISION,
    "goalType" TEXT,
    "sex" TEXT,
    "age" INTEGER,
    "heightCm" DOUBLE PRECISION,
    "weightKg" DOUBLE PRECISION,
    "bodyType" TEXT,
    "activityLevel" TEXT,
    "targetWeightKg" DOUBLE PRECISION,
    "targetTimeWeeks" INTEGER,
    "planSummary" TEXT,
    "planTips" TEXT[],
    "planWarnings" TEXT[],
    "goalsSetAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Follow" (
    "id" TEXT NOT NULL,
    "followerId" TEXT NOT NULL,
    "followingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Follow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "imageUrl" TEXT,
    "caption" VARCHAR(300),
    "location" VARCHAR(100),
    "mealType" "MealType",
    "mealName" TEXT NOT NULL,
    "mealNameLocal" TEXT,
    "cuisine" TEXT,
    "servingSizeG" DOUBLE PRECISION,
    "caloriesKcal" INTEGER NOT NULL,
    "proteinG" DOUBLE PRECISION NOT NULL,
    "carbsG" DOUBLE PRECISION NOT NULL,
    "fatG" DOUBLE PRECISION NOT NULL,
    "fiberG" DOUBLE PRECISION,
    "sugarG" DOUBLE PRECISION,
    "sodiumMg" DOUBLE PRECISION,
    "isVegetarian" BOOLEAN,
    "mainIngredients" TEXT[],
    "aiConfidence" TEXT,
    "userEdited" BOOLEAN NOT NULL DEFAULT false,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "commentCount" INTEGER NOT NULL DEFAULT 0,
    "saveCount" INTEGER NOT NULL DEFAULT 0,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "competitionId" TEXT,
    "sharedGroupId" TEXT,
    "sharedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealLike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mealId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MealLike_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealComment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mealId" TEXT NOT NULL,
    "text" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MealComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealSave" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mealId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MealSave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StreakLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "logDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StreakLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Competition" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "imageUrl" TEXT,
    "type" "CompetitionType" NOT NULL,
    "scope" "CompetitionScope" NOT NULL DEFAULT 'PUBLIC',
    "city" TEXT,
    "status" "CompetitionStatus" NOT NULL DEFAULT 'DRAFT',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "targetMetric" DOUBLE PRECISION,
    "rules" VARCHAR(1000) NOT NULL,
    "participantCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionParticipant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rank" INTEGER,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetitionParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionInvite" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "inviteeEmail" TEXT NOT NULL,
    "inviteeUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetitionInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "recipientId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "mealId" TEXT,
    "commentId" TEXT,
    "preview" VARCHAR(200),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Food" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "nameAliases" TEXT[],
    "category" TEXT,
    "subcategory" TEXT,
    "source" TEXT,
    "caloriesPer100g" DOUBLE PRECISION,
    "proteinPer100g" DOUBLE PRECISION,
    "carbsPer100g" DOUBLE PRECISION,
    "fatPer100g" DOUBLE PRECISION,
    "fiberPer100g" DOUBLE PRECISION,
    "sugarPer100g" DOUBLE PRECISION,
    "sodiumPer100mg" DOUBLE PRECISION,
    "defaultServingG" DOUBLE PRECISION,
    "servingDescription" TEXT,
    "embedding" vector(1536),
    "embeddingText" TEXT,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Food_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodAlias" (
    "id" SERIAL NOT NULL,
    "alias" TEXT NOT NULL,
    "canonicalFoodId" INTEGER NOT NULL,
    "correctionCount" INTEGER NOT NULL DEFAULT 1,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FoodAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealItem" (
    "id" TEXT NOT NULL,
    "mealLogId" TEXT NOT NULL,
    "foodId" INTEGER,
    "geminiIdentifiedName" TEXT NOT NULL,
    "matchedFoodName" TEXT,
    "similarityScore" DOUBLE PRECISION,
    "matchWasAuto" BOOLEAN NOT NULL DEFAULT false,
    "quantityG" DOUBLE PRECISION NOT NULL,
    "quantityDescription" TEXT,
    "caloriesKcal" DOUBLE PRECISION NOT NULL,
    "proteinG" DOUBLE PRECISION NOT NULL,
    "carbsG" DOUBLE PRECISION NOT NULL,
    "fatG" DOUBLE PRECISION NOT NULL,
    "fiberG" DOUBLE PRECISION,
    "userConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "userCorrectedToId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MealItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealCorrection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mealItemId" TEXT,
    "geminiReturned" TEXT NOT NULL,
    "systemSuggestedFoodId" INTEGER,
    "systemSuggestedSimilarity" DOUBLE PRECISION,
    "userSelectedFoodId" INTEGER,
    "mealSlot" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MealCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFoodProfile" (
    "userId" TEXT NOT NULL,
    "tasteVector" vector(1536),
    "logCount" INTEGER NOT NULL DEFAULT 0,
    "lastUpdated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFoodProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_username_idx" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_city_idx" ON "User"("city");

-- CreateIndex
CREATE INDEX "Follow_followerId_idx" ON "Follow"("followerId");

-- CreateIndex
CREATE INDEX "Follow_followingId_idx" ON "Follow"("followingId");

-- CreateIndex
CREATE UNIQUE INDEX "Follow_followerId_followingId_key" ON "Follow"("followerId", "followingId");

-- CreateIndex
CREATE INDEX "MealLog_userId_idx" ON "MealLog"("userId");

-- CreateIndex
CREATE INDEX "MealLog_createdAt_idx" ON "MealLog"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "MealLog_competitionId_idx" ON "MealLog"("competitionId");

-- CreateIndex
CREATE INDEX "MealLog_userId_createdAt_idx" ON "MealLog"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "MealLog_isPublic_createdAt_idx" ON "MealLog"("isPublic", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "MealLog_sharedGroupId_idx" ON "MealLog"("sharedGroupId");

-- CreateIndex
CREATE INDEX "MealLike_mealId_idx" ON "MealLike"("mealId");

-- CreateIndex
CREATE UNIQUE INDEX "MealLike_userId_mealId_key" ON "MealLike"("userId", "mealId");

-- CreateIndex
CREATE INDEX "MealComment_mealId_idx" ON "MealComment"("mealId");

-- CreateIndex
CREATE INDEX "MealComment_createdAt_idx" ON "MealComment"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "MealSave_userId_createdAt_idx" ON "MealSave"("userId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "MealSave_userId_mealId_key" ON "MealSave"("userId", "mealId");

-- CreateIndex
CREATE INDEX "StreakLog_userId_idx" ON "StreakLog"("userId");

-- CreateIndex
CREATE INDEX "StreakLog_logDate_idx" ON "StreakLog"("logDate");

-- CreateIndex
CREATE UNIQUE INDEX "StreakLog_userId_logDate_key" ON "StreakLog"("userId", "logDate");

-- CreateIndex
CREATE INDEX "Competition_status_idx" ON "Competition"("status");

-- CreateIndex
CREATE INDEX "Competition_city_idx" ON "Competition"("city");

-- CreateIndex
CREATE INDEX "Competition_scope_idx" ON "Competition"("scope");

-- CreateIndex
CREATE INDEX "Competition_startDate_endDate_idx" ON "Competition"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "Competition_status_startDate_idx" ON "Competition"("status", "startDate");

-- CreateIndex
CREATE INDEX "CompetitionParticipant_competitionId_score_idx" ON "CompetitionParticipant"("competitionId", "score" DESC);

-- CreateIndex
CREATE INDEX "CompetitionParticipant_competitionId_rank_idx" ON "CompetitionParticipant"("competitionId", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionParticipant_userId_competitionId_key" ON "CompetitionParticipant"("userId", "competitionId");

-- CreateIndex
CREATE INDEX "CompetitionInvite_inviteeEmail_idx" ON "CompetitionInvite"("inviteeEmail");

-- CreateIndex
CREATE INDEX "CompetitionInvite_status_idx" ON "CompetitionInvite"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionInvite_competitionId_inviteeEmail_key" ON "CompetitionInvite"("competitionId", "inviteeEmail");

-- CreateIndex
CREATE INDEX "Notification_recipientId_createdAt_idx" ON "Notification"("recipientId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Notification_recipientId_readAt_idx" ON "Notification"("recipientId", "readAt");

-- CreateIndex
CREATE INDEX "Food_category_idx" ON "Food"("category");

-- CreateIndex
CREATE INDEX "Food_source_idx" ON "Food"("source");

-- CreateIndex
CREATE UNIQUE INDEX "FoodAlias_alias_key" ON "FoodAlias"("alias");

-- CreateIndex
CREATE INDEX "FoodAlias_canonicalFoodId_idx" ON "FoodAlias"("canonicalFoodId");

-- CreateIndex
CREATE INDEX "MealItem_mealLogId_idx" ON "MealItem"("mealLogId");

-- CreateIndex
CREATE INDEX "MealItem_foodId_idx" ON "MealItem"("foodId");

-- CreateIndex
CREATE INDEX "MealCorrection_userId_idx" ON "MealCorrection"("userId");

-- CreateIndex
CREATE INDEX "MealCorrection_geminiReturned_idx" ON "MealCorrection"("geminiReturned");

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLog" ADD CONSTRAINT "MealLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLog" ADD CONSTRAINT "MealLog_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLike" ADD CONSTRAINT "MealLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLike" ADD CONSTRAINT "MealLike_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "MealLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealComment" ADD CONSTRAINT "MealComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealComment" ADD CONSTRAINT "MealComment_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "MealLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealSave" ADD CONSTRAINT "MealSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealSave" ADD CONSTRAINT "MealSave_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "MealLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StreakLog" ADD CONSTRAINT "StreakLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionParticipant" ADD CONSTRAINT "CompetitionParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionParticipant" ADD CONSTRAINT "CompetitionParticipant_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionInvite" ADD CONSTRAINT "CompetitionInvite_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "MealLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodAlias" ADD CONSTRAINT "FoodAlias_canonicalFoodId_fkey" FOREIGN KEY ("canonicalFoodId") REFERENCES "Food"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealItem" ADD CONSTRAINT "MealItem_mealLogId_fkey" FOREIGN KEY ("mealLogId") REFERENCES "MealLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealItem" ADD CONSTRAINT "MealItem_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealCorrection" ADD CONSTRAINT "MealCorrection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealCorrection" ADD CONSTRAINT "MealCorrection_systemSuggestedFoodId_fkey" FOREIGN KEY ("systemSuggestedFoodId") REFERENCES "Food"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealCorrection" ADD CONSTRAINT "MealCorrection_userSelectedFoodId_fkey" FOREIGN KEY ("userSelectedFoodId") REFERENCES "Food"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFoodProfile" ADD CONSTRAINT "UserFoodProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
