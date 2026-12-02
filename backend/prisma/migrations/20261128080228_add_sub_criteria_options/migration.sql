-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'EVALUATION_UPDATE';

-- AlterTable
ALTER TABLE "evaluation_items" ADD COLUMN     "optionId" INTEGER;

-- CreateTable
CREATE TABLE "sub_criteria_options" (
    "id" SERIAL NOT NULL,
    "subCriteriaId" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "sub_criteria_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sub_criteria_options_subCriteriaId_sortOrder_key" ON "sub_criteria_options"("subCriteriaId", "sortOrder");

-- AddForeignKey
ALTER TABLE "sub_criteria_options" ADD CONSTRAINT "sub_criteria_options_subCriteriaId_fkey" FOREIGN KEY ("subCriteriaId") REFERENCES "sub_criteria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_items" ADD CONSTRAINT "evaluation_items_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "sub_criteria_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;
