-- Neil's daily basics (2026-11-29): first meal, second meal, physical therapy.
-- Renames the seeded routines and turns off the other daily ones. Weekly chores are repeating to-dos now.
UPDATE "Routine" SET "name" = 'First meal' WHERE "kind" = 'anchor' AND "name" = 'Breakfast';
UPDATE "Routine" SET "name" = 'Second meal' WHERE "kind" = 'anchor' AND "name" = 'Lunch';
UPDATE "Routine" SET "name" = 'Physical therapy', "sortOrder" = 2 WHERE "kind" = 'anchor' AND "name" = 'PT / stretching';
UPDATE "Routine" SET "active" = false WHERE "kind" = 'anchor' AND "name" IN ('Dinner', 'Replies block (texts + urgent email)', 'School reading');
