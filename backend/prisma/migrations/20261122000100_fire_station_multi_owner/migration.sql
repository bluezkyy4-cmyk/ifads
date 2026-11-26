-- One FDC may have multiple owners, but a User may belong to only one FDC in
-- the same Scenario. Abort instead of silently discarding ambiguous legacy
-- assignments if pre-existing data violates that rule.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "fire_stations"
    WHERE "matched_user_id" IS NOT NULL
    GROUP BY "scenario_id", "matched_user_id"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot migrate FDC owners: one user is matched to multiple stations in the same scenario';
  END IF;
END $$;

CREATE TABLE "fire_station_owners" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "fire_station_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fire_station_owners_pkey" PRIMARY KEY ("id")
);

INSERT INTO "fire_station_owners" ("id", "scenario_id", "fire_station_id", "user_id")
SELECT gen_random_uuid()::text, "scenario_id", "id", "matched_user_id"
FROM "fire_stations"
WHERE "matched_user_id" IS NOT NULL;

CREATE UNIQUE INDEX "fire_station_owners_scenario_id_user_id_key"
ON "fire_station_owners"("scenario_id", "user_id");

CREATE UNIQUE INDEX "fire_station_owners_fire_station_id_user_id_key"
ON "fire_station_owners"("fire_station_id", "user_id");

CREATE INDEX "fire_station_owners_scenario_id_fire_station_id_idx"
ON "fire_station_owners"("scenario_id", "fire_station_id");

CREATE INDEX "fire_station_owners_user_id_idx"
ON "fire_station_owners"("user_id");

ALTER TABLE "fire_station_owners"
ADD CONSTRAINT "fire_station_owners_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fire_station_owners"
ADD CONSTRAINT "fire_station_owners_fire_station_id_fkey"
FOREIGN KEY ("fire_station_id") REFERENCES "fire_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fire_station_owners"
ADD CONSTRAINT "fire_station_owners_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
