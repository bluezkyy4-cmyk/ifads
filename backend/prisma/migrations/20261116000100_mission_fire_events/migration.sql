CREATE TABLE "mission_fire_events" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "firing_point_id" TEXT NOT NULL,
  "shot_number" INTEGER NOT NULL,
  "source" TEXT NOT NULL,
  "confirmed_by_id" TEXT,
  "fired_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mission_fire_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mission_fire_events_mission_id_firing_point_id_shot_number_key"
ON "mission_fire_events"("mission_id", "firing_point_id", "shot_number");

CREATE INDEX "mission_fire_events_scenario_id_mission_id_idx"
ON "mission_fire_events"("scenario_id", "mission_id");

CREATE INDEX "mission_fire_events_firing_unit_id_firing_point_id_idx"
ON "mission_fire_events"("firing_unit_id", "firing_point_id");

ALTER TABLE "mission_fire_events"
ADD CONSTRAINT "mission_fire_events_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mission_fire_events"
ADD CONSTRAINT "mission_fire_events_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mission_fire_events"
ADD CONSTRAINT "mission_fire_events_firing_unit_id_fkey"
FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mission_fire_events"
ADD CONSTRAINT "mission_fire_events_firing_point_id_fkey"
FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mission_fire_events"
ADD CONSTRAINT "mission_fire_events_confirmed_by_id_fkey"
FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

WITH fired_candidates AS (
  SELECT DISTINCT ON (command."mission_id", command."firing_point_id", shot."shot_number")
    command."scenario_id",
    command."mission_id",
    command."firing_unit_id",
    command."firing_point_id",
    shot."shot_number",
    shot."fired_at"
  FROM "gunline_commands" command
  CROSS JOIN LATERAL (
    SELECT
      entry.key::INTEGER AS "shot_number",
      COALESCE(NULLIF(entry.value->>'firedAt', '')::TIMESTAMP(3), command."updated_at") AS "fired_at"
    FROM jsonb_each(
      CASE
        WHEN jsonb_typeof(command."command_data"->'shotStatuses') = 'object'
          THEN command."command_data"->'shotStatuses'
        ELSE '{}'::jsonb
      END
    ) entry
    WHERE UPPER(COALESCE(entry.value->>'status', '')) = 'FIRED'
    UNION ALL
    SELECT 1, command."updated_at"
    WHERE command."status" = 'FIRED'
      AND (
        CASE
          WHEN jsonb_typeof(command."command_data"->'shotStatuses') = 'object'
            THEN command."command_data"->'shotStatuses'
          ELSE '{}'::jsonb
        END
      ) = '{}'::jsonb
  ) shot
  WHERE command."firing_point_id" IS NOT NULL
  ORDER BY command."mission_id", command."firing_point_id", shot."shot_number", shot."fired_at" DESC
)
INSERT INTO "mission_fire_events" (
  "id", "scenario_id", "mission_id", "firing_unit_id", "firing_point_id",
  "shot_number", "source", "fired_at"
)
SELECT
  gen_random_uuid()::TEXT,
  "scenario_id",
  "mission_id",
  "firing_unit_id",
  "firing_point_id",
  "shot_number",
  'GUNLINE_BACKFILL',
  "fired_at"
FROM fired_candidates;
