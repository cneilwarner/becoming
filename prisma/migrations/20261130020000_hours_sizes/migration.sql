-- Sizes become hours: XS ~30 min, S 1-2 h, M ~4 h, L longer (own estimate).
ALTER TABLE "Item" ADD COLUMN "minutes" INTEGER;
ALTER TABLE "Item" ADD COLUMN "weekOf" TEXT;
ALTER TABLE "Item" ADD COLUMN "repeatDays" INTEGER;
ALTER TABLE "Item" ALTER COLUMN "size" SET DEFAULT 'S';

ALTER TABLE "Settings" ADD COLUMN "minutesXS" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Settings" ADD COLUMN "minutesS" INTEGER NOT NULL DEFAULT 90;
ALTER TABLE "Settings" ADD COLUMN "minutesM" INTEGER NOT NULL DEFAULT 240;
ALTER TABLE "Settings" ADD COLUMN "minutesL" INTEGER NOT NULL DEFAULT 480;
ALTER TABLE "Settings" ADD COLUMN "wakingHours" DOUBLE PRECISION NOT NULL DEFAULT 16;

-- Old sizes map onto the new ones: small -> XS, medium -> S, large stays L (8 h).
UPDATE "Item" SET "size" = 'XS' WHERE "size" = 'S';
UPDATE "Item" SET "size" = 'S' WHERE "size" = 'M';
-- Split pieces stored old points (large = 4); they now store minutes (large = 480).
UPDATE "Item" SET "points" = "points" * 120 WHERE "points" IS NOT NULL;
