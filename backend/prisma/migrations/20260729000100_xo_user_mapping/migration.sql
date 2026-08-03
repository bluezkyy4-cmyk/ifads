ALTER TYPE "Role" ADD VALUE 'XO';

CREATE TABLE "xo_user_mappings" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "xo_user_mappings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "xo_user_mappings_user_id_key"
  ON "xo_user_mappings"("user_id");

CREATE UNIQUE INDEX "xo_user_mappings_scenario_id_firing_unit_id_key"
  ON "xo_user_mappings"("scenario_id", "firing_unit_id");

CREATE INDEX "xo_user_mappings_scenario_id_idx"
  ON "xo_user_mappings"("scenario_id");

CREATE INDEX "xo_user_mappings_firing_unit_id_idx"
  ON "xo_user_mappings"("firing_unit_id");

ALTER TABLE "xo_user_mappings"
  ADD CONSTRAINT "xo_user_mappings_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "xo_user_mappings"
  ADD CONSTRAINT "xo_user_mappings_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "xo_user_mappings"
  ADD CONSTRAINT "xo_user_mappings_firing_unit_id_fkey"
  FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
