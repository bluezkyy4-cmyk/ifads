-- Keep the relational Gunline scope aligned with the canonical Fire Order snapshot.
-- Older upserts refreshed command_data.firingUnitId but left firing_unit_id stale,
-- causing the correct target to be filtered out of a mapped Gun user's Target List.
UPDATE "gunline_commands" AS command
SET
  "firing_unit_id" = unit_row."id",
  "updated_at" = CURRENT_TIMESTAMP
FROM "firing_units" AS unit_row
WHERE NULLIF(BTRIM(command."command_data" ->> 'firingUnitId'), '') IS NOT NULL
  AND unit_row."id" = command."command_data" ->> 'firingUnitId'
  AND unit_row."scenario_id" = command."scenario_id"
  AND command."firing_unit_id" IS DISTINCT FROM unit_row."id";
