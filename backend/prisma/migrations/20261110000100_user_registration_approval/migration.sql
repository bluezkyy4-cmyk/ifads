-- User registration approval lifecycle. Existing accounts remain approved.

CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

ALTER TABLE "users"
    ADD COLUMN "requested_role" "Role",
    ADD COLUMN "status" "AccountStatus" NOT NULL DEFAULT 'APPROVED',
    ADD COLUMN "review_note" TEXT,
    ADD COLUMN "reviewed_at" TIMESTAMP(3),
    ADD COLUMN "reviewed_by" TEXT,
    ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "users_status_idx" ON "users"("status");
CREATE INDEX "users_requested_role_idx" ON "users"("requested_role");
CREATE INDEX "users_reviewed_by_idx" ON "users"("reviewed_by");

ALTER TABLE "users" ADD CONSTRAINT "users_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
