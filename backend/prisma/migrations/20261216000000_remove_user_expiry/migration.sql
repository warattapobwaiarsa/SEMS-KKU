DROP INDEX "users_expiresAt_idx";

ALTER TABLE "users" DROP COLUMN "expiresAt";
