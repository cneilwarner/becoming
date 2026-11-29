-- A large item that doesn't fit on one day is split into pieces on several days.
ALTER TABLE "Item" ADD COLUMN "points" INTEGER;
ALTER TABLE "Item" ADD COLUMN "partOf" TEXT;

CREATE INDEX "Item_partOf_idx" ON "Item"("partOf");

ALTER TABLE "Item" ADD CONSTRAINT "Item_partOf_fkey" FOREIGN KEY ("partOf") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
