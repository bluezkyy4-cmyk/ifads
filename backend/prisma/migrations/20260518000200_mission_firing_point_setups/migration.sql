CREATE TABLE "mission_firing_point_setups" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "firing_point_id" TEXT NOT NULL,
  "firing_unit_id" TEXT,
  "computed_data" JSONB,
  "computation_snapshot" JSONB,
  "controls" JSONB,
  "is_precision_registration" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "mission_firing_point_setups_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mission_firing_point_setups_mission_id_firing_point_id_key"
  ON "mission_firing_point_setups"("mission_id", "firing_point_id");

CREATE INDEX "mission_firing_point_setups_scenario_id_idx"
  ON "mission_firing_point_setups"("scenario_id");

CREATE INDEX "mission_firing_point_setups_scenario_id_mission_id_idx"
  ON "mission_firing_point_setups"("scenario_id", "mission_id");

CREATE INDEX "mission_firing_point_setups_scenario_id_firing_point_id_idx"
  ON "mission_firing_point_setups"("scenario_id", "firing_point_id");

ALTER TABLE "mission_firing_point_setups"
  ADD CONSTRAINT "mission_firing_point_setups_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mission_firing_point_setups"
  ADD CONSTRAINT "mission_firing_point_setups_mission_id_fkey"
  FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mission_firing_point_setups"
  ADD CONSTRAINT "mission_firing_point_setups_firing_point_id_fkey"
  FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE CASCADE ON UPDATE CASCADE;
