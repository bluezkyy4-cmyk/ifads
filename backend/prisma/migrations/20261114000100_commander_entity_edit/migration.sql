ALTER TYPE "Role" ADD VALUE 'COMMANDER';

-- Keep existing targets unmarked. New records receive a server timestamp.
ALTER TABLE "positions" ADD COLUMN "created_at" TIMESTAMP(3);
ALTER TABLE "positions" ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;
