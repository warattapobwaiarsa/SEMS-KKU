-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'ALLOCATION_OPTIONS_UPDATE';

-- CreateTable
CREATE TABLE "allocation_amount_options" (
    "id" SERIAL NOT NULL,
    "roundId" INTEGER NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "allocation_amount_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "allocation_amount_options_roundId_sortOrder_idx" ON "allocation_amount_options"("roundId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "allocation_amount_options_roundId_amount_key" ON "allocation_amount_options"("roundId", "amount");

-- AddForeignKey
ALTER TABLE "allocation_amount_options" ADD CONSTRAINT "allocation_amount_options_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "scholarship_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
