-- Change the Chain of Command identity from User -> User to Fire Station ->
-- Fire Station. Match to User remains ownership metadata and is not itself a
-- hierarchy edge.
ALTER TABLE "fdc_hierarchy_edges"
ADD COLUMN "parent_fire_station_id" TEXT,
ADD COLUMN "child_fire_station_id" TEXT;

UPDATE "fdc_hierarchy_edges" AS edge
SET
  "parent_fire_station_id" = parent_owner."fire_station_id",
  "child_fire_station_id" = child_owner."fire_station_id"
FROM "fire_station_owners" AS parent_owner,
     "fire_station_owners" AS child_owner
WHERE parent_owner."scenario_id" = edge."scenario_id"
  AND parent_owner."user_id" = edge."parent_user_id"
  AND child_owner."scenario_id" = edge."scenario_id"
  AND child_owner."user_id" = edge."child_user_id";

-- A relationship between two owners of the same station has no station-level
-- meaning and intentionally disappears from the new graph.
DELETE FROM "fdc_hierarchy_edges"
WHERE "parent_fire_station_id" IS NOT NULL
  AND "parent_fire_station_id" = "child_fire_station_id";

-- Never silently discard a legacy relation whose endpoint is not matched to a
-- station. The operator must resolve that data before deploying this migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "fdc_hierarchy_edges"
    WHERE "parent_fire_station_id" IS NULL
       OR "child_fire_station_id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot migrate FDC hierarchy: a User edge endpoint is not matched to an FDC station';
  END IF;
END $$;

-- Several User edges may collapse onto one child station. They are safe only
-- when they all name the same higher-level station.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "fdc_hierarchy_edges"
    GROUP BY "scenario_id", "child_fire_station_id"
    HAVING COUNT(DISTINCT "parent_fire_station_id") > 1
  ) THEN
    RAISE EXCEPTION 'Cannot migrate FDC hierarchy: a child station maps to multiple higher-level stations';
  END IF;
END $$;

DELETE FROM "fdc_hierarchy_edges" AS edge
USING (
  SELECT "id"
  FROM (
    SELECT
      "id",
      ROW_NUMBER() OVER (
        PARTITION BY "scenario_id", "child_fire_station_id"
        ORDER BY "created_at", "id"
      ) AS duplicate_rank
    FROM "fdc_hierarchy_edges"
  ) AS ranked
  WHERE ranked.duplicate_rank > 1
) AS duplicate
WHERE edge."id" = duplicate."id";

ALTER TABLE "fdc_hierarchy_edges"
DROP CONSTRAINT "fdc_hierarchy_edges_parent_user_id_fkey",
DROP CONSTRAINT "fdc_hierarchy_edges_child_user_id_fkey";

DROP INDEX "fdc_hierarchy_edges_scenario_id_child_user_id_key";
DROP INDEX "fdc_hierarchy_edges_scenario_id_parent_user_id_idx";
DROP INDEX "fdc_hierarchy_edges_parent_user_id_idx";
DROP INDEX "fdc_hierarchy_edges_child_user_id_idx";

ALTER TABLE "fdc_hierarchy_edges"
DROP COLUMN "parent_user_id",
DROP COLUMN "child_user_id",
ALTER COLUMN "parent_fire_station_id" SET NOT NULL,
ALTER COLUMN "child_fire_station_id" SET NOT NULL;

CREATE UNIQUE INDEX "fdc_hierarchy_edges_scenario_id_child_fire_station_id_key"
ON "fdc_hierarchy_edges"("scenario_id", "child_fire_station_id");

CREATE INDEX "fdc_hierarchy_edges_scenario_id_parent_fire_station_id_idx"
ON "fdc_hierarchy_edges"("scenario_id", "parent_fire_station_id");

CREATE INDEX "fdc_hierarchy_edges_parent_fire_station_id_idx"
ON "fdc_hierarchy_edges"("parent_fire_station_id");

CREATE INDEX "fdc_hierarchy_edges_child_fire_station_id_idx"
ON "fdc_hierarchy_edges"("child_fire_station_id");

ALTER TABLE "fdc_hierarchy_edges"
ADD CONSTRAINT "fdc_hierarchy_edges_parent_fire_station_id_fkey"
FOREIGN KEY ("parent_fire_station_id") REFERENCES "fire_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_hierarchy_edges"
ADD CONSTRAINT "fdc_hierarchy_edges_child_fire_station_id_fkey"
FOREIGN KEY ("child_fire_station_id") REFERENCES "fire_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
