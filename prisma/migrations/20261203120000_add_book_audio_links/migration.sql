-- CreateTable
CREATE TABLE "BookAudioLink" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BookAudioLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookAudioLink_bookId_idx" ON "BookAudioLink"("bookId");

-- AddForeignKey
ALTER TABLE "BookAudioLink" ADD CONSTRAINT "BookAudioLink_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;
