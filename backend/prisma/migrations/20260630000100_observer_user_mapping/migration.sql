ALTER TYPE "Role" ADD VALUE 'OBSERVER';

CREATE TABLE "observer_user_mappings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "observer_id" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "observer_user_mappings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "observer_user_mappings_user_id_key" ON "observer_user_mappings"("user_id");
CREATE INDEX "observer_user_mappings_scenario_id_idx" ON "observer_user_mappings"("scenario_id");
CREATE INDEX "observer_user_mappings_observer_id_idx" ON "observer_user_mappings"("observer_id");

ALTER TABLE "observer_user_mappings" ADD CONSTRAINT "observer_user_mappings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "observer_user_mappings" ADD CONSTRAINT "observer_user_mappings_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "observer_user_mappings" ADD CONSTRAINT "observer_user_mappings_observer_id_fkey" FOREIGN KEY ("observer_id") REFERENCES "observers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
