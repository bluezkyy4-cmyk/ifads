ALTER TABLE "mission_rounds"
ADD COLUMN "firing_unit_id" TEXT,
ADD COLUMN "firing_point_id" TEXT;

ALTER TABLE "mission_rounds"
ADD CONSTRAINT "mission_rounds_firing_unit_id_fkey"
FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "mission_rounds"
ADD CONSTRAINT "mission_rounds_firing_point_id_fkey"
FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "mission_rounds_mission_id_firing_point_id_firing_unit_id_round_seq_key"
ON "mission_rounds"("mission_id", "firing_point_id", "firing_unit_id", "round_seq");

CREATE INDEX "mission_rounds_firing_unit_id_firing_point_id_idx"
ON "mission_rounds"("firing_unit_id", "firing_point_id");

DROP INDEX "mission_fire_events_mission_id_firing_point_id_shot_number_key";

CREATE UNIQUE INDEX "mission_fire_events_mission_id_firing_point_id_firing_unit_id_shot_number_key"
ON "mission_fire_events"("mission_id", "firing_point_id", "firing_unit_id", "shot_number");
