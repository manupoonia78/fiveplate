-- Bloodwork: one BloodPanel per uploaded report, parsed into BloodMarker rows
-- so per-marker trends are a simple indexed query.

-- CreateTable
CREATE TABLE "BloodPanel" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "labName" TEXT,
    "fileName" TEXT,
    "summary" TEXT,

    CONSTRAINT "BloodPanel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodMarker" (
    "id" TEXT NOT NULL,
    "panelId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "refLow" DOUBLE PRECISION,
    "refHigh" DOUBLE PRECISION,
    "status" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "BloodMarker_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BloodPanel_userId_takenAt_idx" ON "BloodPanel"("userId", "takenAt");

-- CreateIndex
CREATE INDEX "BloodMarker_panelId_idx" ON "BloodMarker"("panelId");

-- CreateIndex
CREATE INDEX "BloodMarker_key_idx" ON "BloodMarker"("key");

-- AddForeignKey
ALTER TABLE "BloodPanel" ADD CONSTRAINT "BloodPanel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodMarker" ADD CONSTRAINT "BloodMarker_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "BloodPanel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
