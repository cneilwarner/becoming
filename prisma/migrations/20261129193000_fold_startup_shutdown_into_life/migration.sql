-- Neil folded the "Startup shutdown" area into Life (2026-11-29).
-- Move its items and routines to Life (keeping their due dates), then archive the old area.
UPDATE "Item" SET "areaId" = (SELECT "id" FROM "Area" WHERE "slug" = 'life')
WHERE "areaId" = (SELECT "id" FROM "Area" WHERE "slug" = 'startup-shutdown')
  AND EXISTS (SELECT 1 FROM "Area" WHERE "slug" = 'life');

UPDATE "Routine" SET "areaId" = (SELECT "id" FROM "Area" WHERE "slug" = 'life')
WHERE "areaId" = (SELECT "id" FROM "Area" WHERE "slug" = 'startup-shutdown')
  AND EXISTS (SELECT 1 FROM "Area" WHERE "slug" = 'life');

UPDATE "Area" SET "archivedAt" = NOW()
WHERE "slug" = 'startup-shutdown' AND "archivedAt" IS NULL
  AND EXISTS (SELECT 1 FROM "Area" WHERE "slug" = 'life');
