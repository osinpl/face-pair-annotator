-- CreateTable
CREATE TABLE "DatasetAnnotator" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "datasetId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DatasetAnnotator_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "Dataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DatasetAnnotator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DatasetAnnotator_datasetId_idx" ON "DatasetAnnotator"("datasetId");

-- CreateIndex
CREATE UNIQUE INDEX "DatasetAnnotator_datasetId_userId_key" ON "DatasetAnnotator"("datasetId", "userId");

-- Backfill team membership from existing assignments
INSERT INTO "DatasetAnnotator" ("id", "datasetId", "userId", "createdAt")
SELECT
  lower(hex(randomblob(4))) || lower(hex(randomblob(2))) || '-4' ||
  substr(lower(hex(randomblob(2))), 2) || '-4' ||
  substr(lower(hex(randomblob(2))), 2) || '-' ||
  substr('89ab' || lower(hex(randomblob(2))), 2) ||
  substr(lower(hex(randomblob(6))), 2),
  "datasetId",
  "userId",
  CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT p."datasetId" AS "datasetId", a."userId" AS "userId"
  FROM "Assignment" a
  INNER JOIN "Pair" p ON a."pairId" = p."id"
) AS distinct_pairs
WHERE NOT EXISTS (
  SELECT 1 FROM "DatasetAnnotator" da
  WHERE da."datasetId" = distinct_pairs."datasetId"
    AND da."userId" = distinct_pairs."userId"
);
