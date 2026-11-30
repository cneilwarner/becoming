-- Neil (2026-11-29): plan 14 hours a day, leaving room for eating and showering outside sleep.
ALTER TABLE "Settings" ALTER COLUMN "wakingHours" SET DEFAULT 14;
UPDATE "Settings" SET "wakingHours" = 14 WHERE "wakingHours" = 16;
