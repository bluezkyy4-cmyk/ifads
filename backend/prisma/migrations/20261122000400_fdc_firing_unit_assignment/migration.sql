-- A Firing Unit has one direct controlling FDC. Higher-level FDCs inherit
-- operational access through the existing station hierarchy.
ALTER TABLE "firing_units"
ADD COLUMN "fire_station_id" TEXT;

CREATE INDEX "firing_units_fire_station_id_idx"
ON "firing_units"("fire_station_id");

ALTER TABLE "firing_units"
ADD CONSTRAINT "firing_units_fire_station_id_fkey"
FOREIGN KEY ("fire_station_id") REFERENCES "fire_stations"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
