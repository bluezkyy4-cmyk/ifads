ALTER TABLE "firing_points"
  ADD COLUMN "azimuth_of_lay" INTEGER,
  ADD COLUMN "deflection" INTEGER;

UPDATE "firing_points" AS fp
SET
  "azimuth_of_lay" = fu."azimuth_of_lay",
  "deflection" = fu."deflection"
FROM "firing_units" AS fu
WHERE fp."firing_unit_id" = fu."id";
