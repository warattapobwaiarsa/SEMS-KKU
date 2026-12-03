-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'ROUND_EVALUATORS_UPDATE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN "passwordHash" TEXT;

-- CreateTable
CREATE TABLE "round_evaluators" (
    "id" SERIAL NOT NULL,
    "roundId" INTEGER NOT NULL,
    "evaluatorId" INTEGER NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "round_evaluators_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "round_evaluators_roundId_idx" ON "round_evaluators"("roundId");

-- CreateIndex
CREATE INDEX "round_evaluators_evaluatorId_idx" ON "round_evaluators"("evaluatorId");

-- CreateIndex
CREATE UNIQUE INDEX "round_evaluators_roundId_evaluatorId_key" ON "round_evaluators"("roundId", "evaluatorId");

-- AddForeignKey
ALTER TABLE "round_evaluators" ADD CONSTRAINT "round_evaluators_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "scholarship_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_evaluators" ADD CONSTRAINT "round_evaluators_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
