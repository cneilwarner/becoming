-- Neil added a "Shopping list" area (2026-11-29).
INSERT INTO "Area" ("id", "slug", "name", "color", "sortOrder", "isWork", "temporary")
VALUES ('area_shopping_list', 'shopping', 'Shopping list', '#9a8a6a', 4, false, false)
ON CONFLICT ("slug") DO NOTHING;
