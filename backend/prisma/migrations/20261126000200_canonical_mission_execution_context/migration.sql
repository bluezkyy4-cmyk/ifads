-- Canonical execution identity is Mission + Firing Unit + Firing Point.
-- Keep ambiguous legacy rows readable, but only canonical rows receive a
-- relational context key and can participate in new operational writes.

DROP INDEX IF EXISTS "fire_station_owners_scenario_id_user_id_key";

DROP INDEX IF EXISTS "mission_firing_point_setups_mission_id_firing_point_id_key";

UPDATE "mission_firing_point_setups" setup
SET "firing_unit_id" = NULL
WHERE "firing_unit_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "firing_units" unit
    WHERE unit."id" = setup."firing_unit_id"
  );

ALTER TABLE "mission_firing_point_setups"
ADD CONSTRAINT "mission_firing_point_setups_firing_unit_id_fkey"
FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "mission_firing_point_setups_mission_id_firing_point_id_firing_unit_id_key"
ON "mission_firing_point_setups"("mission_id", "firing_point_id", "firing_unit_id");

ALTER TABLE "firing_sheets"
ADD COLUMN "firing_unit_id" TEXT,
ADD COLUMN "firing_point_id" TEXT,
ADD COLUMN "context_key" TEXT,
ADD COLUMN "sheet_kind" TEXT NOT NULL DEFAULT 'LEGACY',
ADD COLUMN "mass_fire_group_id" TEXT;

UPDATE "firing_sheets"
SET
  "firing_point_id" = CASE
    WHEN UPPER(COALESCE("fire_order" #>> '{massFire,role}', '')) = 'MEMBER' THEN (
        SELECT NULLIF(member ->> 'firingPointId', '')
        FROM jsonb_array_elements(COALESCE("fire_order" #> '{massFire,members}', '[]'::jsonb)) member
        WHERE member ->> 'firingUnitId' = "fire_order" #>> '{massFire,viewFiringUnitId}'
        LIMIT 1
      )
    ELSE COALESCE(
      NULLIF("fire_order" #>> '{computationSnapshot,controls,firingPointId}', ''),
      NULLIF("fire_order" #>> '{computationSetup,firingPointId}', ''),
      NULLIF("fire_order" #>> '{controls,firingPointId}', ''),
      NULLIF("fire_order" #>> '{firingPointId}', '')
    )
  END,
  "firing_unit_id" = CASE
    WHEN UPPER(COALESCE("fire_order" #>> '{massFire,role}', '')) = 'MEMBER'
      THEN (
        SELECT NULLIF(member ->> 'firingUnitId', '')
        FROM jsonb_array_elements(COALESCE("fire_order" #> '{massFire,members}', '[]'::jsonb)) member
        WHERE member ->> 'firingUnitId' = "fire_order" #>> '{massFire,viewFiringUnitId}'
        LIMIT 1
      )
    ELSE COALESCE(
      NULLIF("fire_order" #>> '{computationSnapshot,controls,selectedFiringUnitId}', ''),
      NULLIF("fire_order" #>> '{computationSetup,selectedFiringUnitId}', ''),
      NULLIF("fire_order" #>> '{firingUnitId}', '')
    )
  END,
  "mass_fire_group_id" = NULLIF("fire_order" #>> '{massFire,groupId}', ''),
  "sheet_kind" = CASE
    WHEN UPPER(COALESCE("fire_order" #>> '{massFire,role}', '')) = 'HIGHER' THEN 'MASS_HIGHER'
    WHEN UPPER(COALESCE("fire_order" #>> '{massFire,role}', '')) = 'MEMBER' THEN 'MASS_MEMBER'
    WHEN "fire_order" #> '{specialCorrection}' IS NOT NULL THEN 'SPECIAL'
    ELSE 'NORMAL'
  END;

UPDATE "firing_sheets" sheet
SET "firing_unit_id" = NULL
WHERE "firing_unit_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "firing_units" unit WHERE unit."id" = sheet."firing_unit_id");

UPDATE "firing_sheets" sheet
SET "firing_point_id" = NULL
WHERE "firing_point_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "firing_points" point WHERE point."id" = sheet."firing_point_id");

-- The Higher worksheet is a summary of multiple execution contexts, so it
-- must never masquerade as one member's Unit + FP context.
UPDATE "firing_sheets"
SET "firing_unit_id" = NULL, "firing_point_id" = NULL
WHERE "sheet_kind" = 'MASS_HIGHER';

WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY
        "mission_id",
        "sheet_kind",
        COALESCE("mass_fire_group_id", ''),
        COALESCE("firing_unit_id", ''),
        COALESCE("firing_point_id", '')
      ORDER BY "updated_at" DESC, "created_at" DESC, "id" DESC
    ) AS row_number
  FROM "firing_sheets"
), canonical AS (
  SELECT sheet."id", CASE
    WHEN sheet."sheet_kind" = 'MASS_HIGHER' AND sheet."mass_fire_group_id" IS NOT NULL
      THEN 'mass-higher:' || sheet."mass_fire_group_id"
    WHEN sheet."sheet_kind" = 'MASS_MEMBER'
      AND sheet."mass_fire_group_id" IS NOT NULL
      AND sheet."firing_unit_id" IS NOT NULL
      AND sheet."firing_point_id" IS NOT NULL
      THEN 'mass-member:' || sheet."mass_fire_group_id" || ':' || sheet."firing_unit_id" || ':' || sheet."firing_point_id"
    WHEN sheet."sheet_kind" = 'NORMAL'
      AND sheet."firing_unit_id" IS NOT NULL
      AND sheet."firing_point_id" IS NOT NULL
      THEN 'normal:' || sheet."firing_unit_id" || ':' || sheet."firing_point_id"
    ELSE NULL
  END AS context_key
  FROM "firing_sheets" sheet
  JOIN ranked ON ranked."id" = sheet."id" AND ranked.row_number = 1
)
UPDATE "firing_sheets" sheet
SET "context_key" = canonical.context_key
FROM canonical
WHERE canonical."id" = sheet."id";

ALTER TABLE "firing_sheets"
ADD CONSTRAINT "firing_sheets_firing_unit_id_fkey"
FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "firing_sheets"
ADD CONSTRAINT "firing_sheets_firing_point_id_fkey"
FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "firing_sheets_mission_id_context_key_key"
ON "firing_sheets"("mission_id", "context_key");

CREATE INDEX "firing_sheets_mission_id_firing_unit_id_firing_point_id_idx"
ON "firing_sheets"("mission_id", "firing_unit_id", "firing_point_id");

CREATE INDEX "firing_sheets_mass_fire_group_id_idx"
ON "firing_sheets"("mass_fire_group_id");

-- Special Correction application ownership is the same exact execution
-- identity. A legacy application is backfilled only when the historical
-- Mission + FP has exactly one canonical Unit; ambiguous rows remain
-- intentionally unattached and cannot drive an operational computation.
DROP INDEX IF EXISTS "tb_spc_correction_applications_mission_id_firing_point_id_key";

ALTER TABLE "tb_spc_correction_applications"
ADD COLUMN "firing_unit_id" TEXT;

WITH unambiguous AS (
  SELECT
    application."id" AS application_id,
    MIN(setup."firing_unit_id") AS firing_unit_id
  FROM "tb_spc_correction_applications" application
  JOIN "mission_firing_point_setups" setup
    ON setup."mission_id" = application."mission_id"
   AND setup."firing_point_id" = application."firing_point_id"
  WHERE setup."firing_unit_id" IS NOT NULL
  GROUP BY application."id"
  HAVING COUNT(DISTINCT setup."firing_unit_id") = 1
)
UPDATE "tb_spc_correction_applications" application
SET "firing_unit_id" = unambiguous.firing_unit_id
FROM unambiguous
WHERE application."id" = unambiguous.application_id;

ALTER TABLE "tb_spc_correction_applications"
ADD CONSTRAINT "tb_spc_correction_applications_firing_unit_id_fkey"
FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "tb_spc_correction_applications_mission_id_firing_point_id_firing_unit_id_key"
ON "tb_spc_correction_applications"("mission_id", "firing_point_id", "firing_unit_id");

CREATE INDEX "tb_spc_correction_applications_firing_unit_id_firing_point_id_idx"
ON "tb_spc_correction_applications"("firing_unit_id", "firing_point_id");
