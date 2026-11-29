-- CreateTable
CREATE TABLE "Reading" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "itemId" TEXT,
    "title" TEXT NOT NULL,
    "authors" TEXT,
    "year" INTEGER,
    "course" TEXT,
    "abstract" TEXT,
    "starTheme" TEXT,
    "starReason" TEXT,
    "pdfParts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pdfSize" INTEGER,
    "pdfReady" BOOLEAN NOT NULL DEFAULT false,
    "pages" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Reading_key_key" ON "Reading"("key");

-- CreateIndex
CREATE UNIQUE INDEX "Reading_itemId_key" ON "Reading"("itemId");

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
