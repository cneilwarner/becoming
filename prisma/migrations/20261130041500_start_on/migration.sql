-- Items can carry their own start day, whatever their size.
ALTER TABLE "Item" ADD COLUMN "startOn" TEXT;

-- Catch-up readings: due before the Dec 14 final, to be worked in from now on.
UPDATE "Item" SET "deadline" = '2026-12-13', "startOn" = '2026-11-29'
WHERE "deadline" IS NULL AND "notes" LIKE '%catch-up readings%' AND "status" IN ('inbox', 'active');
