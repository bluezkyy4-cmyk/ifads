ALTER TABLE "fire_stations"
ADD COLUMN "owner_user_id" TEXT;

ALTER TABLE "fire_missions"
ADD COLUMN "destination_fire_station_id" TEXT;

CREATE TABLE "cff_alert_acknowledgements" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "mission_id" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cff_alert_acknowledgements_pkey" PRIMARY KEY ("id")
);

-- The CFF JSON remains the immutable display snapshot. This relational key is
-- backfilled only when the referenced station still exists in the same scenario.
UPDATE "fire_missions" AS mission
SET "destination_fire_station_id" = station."id"
FROM "fire_stations" AS station
WHERE station."scenario_id" = mission."scenario_id"
  AND station."id" = mission."cff" #>> '{destination,id}';

CREATE INDEX "fire_stations_owner_user_id_idx"
ON "fire_stations"("owner_user_id");

CREATE INDEX "fire_missions_destination_fire_station_id_idx"
ON "fire_missions"("destination_fire_station_id");

CREATE UNIQUE INDEX "cff_alert_acknowledgements_user_id_mission_id_key"
ON "cff_alert_acknowledgements"("user_id", "mission_id");

CREATE INDEX "cff_alert_acknowledgements_mission_id_idx"
ON "cff_alert_acknowledgements"("mission_id");

ALTER TABLE "fire_stations"
ADD CONSTRAINT "fire_stations_owner_user_id_fkey"
FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "fire_missions"
ADD CONSTRAINT "fire_missions_destination_fire_station_id_fkey"
FOREIGN KEY ("destination_fire_station_id") REFERENCES "fire_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cff_alert_acknowledgements"
ADD CONSTRAINT "cff_alert_acknowledgements_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cff_alert_acknowledgements"
ADD CONSTRAINT "cff_alert_acknowledgements_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
