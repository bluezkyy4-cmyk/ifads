CREATE TYPE "FireOrderExecutionStatus" AS ENUM ('ACTIVE', 'END_OF_MISSION', 'CANCELLED');

ALTER TABLE "mission_firing_point_setups"
ADD COLUMN "active_fire_order_execution_id" TEXT,
ADD COLUMN "latest_fire_order_execution_id" TEXT;

ALTER TABLE "firing_sheets" ADD COLUMN "execution_id" TEXT;
ALTER TABLE "mission_rounds" ADD COLUMN "execution_id" TEXT;
ALTER TABLE "mission_fire_events" ADD COLUMN "execution_id" TEXT;
ALTER TABLE "gunline_commands" ADD COLUMN "execution_id" TEXT;

CREATE TABLE "fire_order_executions" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "setup_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "firing_point_id" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "status" "FireOrderExecutionStatus" NOT NULL DEFAULT 'ACTIVE',
  "fire_order" JSONB NOT NULL,
  "issued_by_id" TEXT,
  "idempotency_key" TEXT,
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fire_order_executions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fire_order_executions_mission_id_firing_unit_id_firing_point_id_sequence_key"
ON "fire_order_executions"("mission_id", "firing_unit_id", "firing_point_id", "sequence");
CREATE UNIQUE INDEX "fire_order_executions_idempotency_key_key"
ON "fire_order_executions"("idempotency_key");
CREATE UNIQUE INDEX "fire_order_executions_one_active_context_key"
ON "fire_order_executions"("mission_id", "firing_unit_id", "firing_point_id")
WHERE "status" = 'ACTIVE';
CREATE INDEX "fire_order_executions_scenario_id_issued_at_idx"
ON "fire_order_executions"("scenario_id", "issued_at");
CREATE INDEX "fire_order_executions_setup_id_sequence_idx"
ON "fire_order_executions"("setup_id", "sequence");
CREATE INDEX "fire_order_executions_mission_id_status_idx"
ON "fire_order_executions"("mission_id", "status");

ALTER TABLE "fire_order_executions"
ADD CONSTRAINT "fire_order_executions_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fire_order_executions"
ADD CONSTRAINT "fire_order_executions_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fire_order_executions"
ADD CONSTRAINT "fire_order_executions_setup_id_fkey"
FOREIGN KEY ("setup_id") REFERENCES "mission_firing_point_setups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fire_order_executions"
ADD CONSTRAINT "fire_order_executions_firing_unit_id_fkey"
FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fire_order_executions"
ADD CONSTRAINT "fire_order_executions_firing_point_id_fkey"
FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fire_order_executions"
ADD CONSTRAINT "fire_order_executions_issued_by_id_fkey"
FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing exact Unit + FP Fire Orders become execution #1. The execution is
-- terminal when an EOM row already exists for that exact context.
INSERT INTO "fire_order_executions" (
  "id", "scenario_id", "mission_id", "setup_id", "firing_unit_id", "firing_point_id",
  "sequence", "status", "fire_order", "issued_at", "ended_at", "created_at", "updated_at"
)
SELECT
  gen_random_uuid()::text,
  setup."scenario_id",
  setup."mission_id",
  setup."id",
  setup."firing_unit_id",
  setup."firing_point_id",
  1,
  CASE WHEN EXISTS (
    SELECT 1 FROM "mission_rounds" round
    WHERE round."mission_id" = setup."mission_id"
      AND round."firing_unit_id" = setup."firing_unit_id"
      AND round."firing_point_id" = setup."firing_point_id"
      AND COALESCE(round."corrections" ->> 'fireType', '') = 'จบภารกิจ'
  ) THEN 'END_OF_MISSION'::"FireOrderExecutionStatus"
    ELSE 'ACTIVE'::"FireOrderExecutionStatus"
  END,
  setup."controls" -> 'issuedFireOrder',
  setup."updated_at",
  CASE WHEN EXISTS (
    SELECT 1 FROM "mission_rounds" round
    WHERE round."mission_id" = setup."mission_id"
      AND round."firing_unit_id" = setup."firing_unit_id"
      AND round."firing_point_id" = setup."firing_point_id"
      AND COALESCE(round."corrections" ->> 'fireType', '') = 'จบภารกิจ'
  ) THEN setup."updated_at" ELSE NULL END,
  setup."created_at",
  setup."updated_at"
FROM "mission_firing_point_setups" setup
WHERE setup."firing_unit_id" IS NOT NULL
  AND setup."controls" -> 'issuedFireOrder' IS NOT NULL
  AND jsonb_typeof(setup."controls" -> 'issuedFireOrder') = 'object';

UPDATE "fire_order_executions" execution
SET "fire_order" = jsonb_set(
  jsonb_set(
    jsonb_set(execution."fire_order", '{executionId}', to_jsonb(execution."id"), true),
    '{executionSequence}', to_jsonb(execution."sequence"), true
  ),
  '{executionLabel}', to_jsonb('#' || execution."sequence"::text), true
);

UPDATE "mission_firing_point_setups" setup
SET
  "active_fire_order_execution_id" = CASE WHEN execution."status" = 'ACTIVE' THEN execution."id" ELSE NULL END,
  "latest_fire_order_execution_id" = execution."id",
  "controls" = jsonb_set(setup."controls", '{issuedFireOrder}', execution."fire_order", true)
FROM "fire_order_executions" execution
WHERE execution."setup_id" = setup."id" AND execution."sequence" = 1;

UPDATE "firing_sheets" sheet
SET "execution_id" = execution."id",
    "fire_order" = execution."fire_order",
    "context_key" = sheet."context_key" || ':execution:' || execution."id",
    "name" = regexp_replace(sheet."name", '\s+#\d+$', '') || ' #1'
FROM "fire_order_executions" execution
WHERE sheet."mission_id" = execution."mission_id"
  AND sheet."firing_unit_id" = execution."firing_unit_id"
  AND sheet."firing_point_id" = execution."firing_point_id"
  AND sheet."mass_fire_group_id" IS NULL;

UPDATE "mission_rounds" round
SET "execution_id" = execution."id"
FROM "fire_order_executions" execution
WHERE round."mission_id" = execution."mission_id"
  AND round."firing_unit_id" = execution."firing_unit_id"
  AND round."firing_point_id" = execution."firing_point_id";

UPDATE "mission_fire_events" event
SET "execution_id" = execution."id"
FROM "fire_order_executions" execution
WHERE event."mission_id" = execution."mission_id"
  AND event."firing_unit_id" = execution."firing_unit_id"
  AND event."firing_point_id" = execution."firing_point_id";

UPDATE "gunline_commands" command
SET "execution_id" = execution."id",
    "command_key" = command."mission_id" || ':' || COALESCE(command."firing_point_id", 'default') || ':' || command."firing_unit_id" || ':' || execution."id" || ':' || command."gun_number",
    "command_data" = jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(
            COALESCE(command."command_data", '{}'::jsonb),
            '{executionId}', to_jsonb(execution."id"), true
          ),
          '{executionSequence}', '1'::jsonb, true
        ),
        '{executionLabel}', '"#1"'::jsonb, true
      ),
      '{targetDisplayLabel}',
      to_jsonb(COALESCE(command."target_number", command."command_data" ->> 'targetNumber', 'NO TARGET') || ' #1'),
      true
    )
FROM "fire_order_executions" execution
WHERE command."mission_id" = execution."mission_id"
  AND command."firing_unit_id" = execution."firing_unit_id"
  AND command."firing_point_id" = execution."firing_point_id";

UPDATE "fire_missions" mission
SET "fire_order" = execution."fire_order"
FROM "fire_order_executions" execution
WHERE mission."id" = execution."mission_id"
  AND mission."fire_order" IS NOT NULL
  AND COALESCE(mission."fire_order" #>> '{computationSnapshot,controls,selectedFiringUnitId}', mission."fire_order" ->> 'firingUnitId') = execution."firing_unit_id"
  AND COALESCE(mission."fire_order" #>> '{computationSnapshot,controls,firingPointId}', mission."fire_order" ->> 'firingPointId') = execution."firing_point_id";

CREATE UNIQUE INDEX "mission_firing_point_setups_active_fire_order_execution_id_key"
ON "mission_firing_point_setups"("active_fire_order_execution_id");
CREATE UNIQUE INDEX "mission_firing_point_setups_latest_fire_order_execution_id_key"
ON "mission_firing_point_setups"("latest_fire_order_execution_id");

ALTER TABLE "mission_firing_point_setups"
ADD CONSTRAINT "mission_firing_point_setups_active_fire_order_execution_id_fkey"
FOREIGN KEY ("active_fire_order_execution_id") REFERENCES "fire_order_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "mission_firing_point_setups"
ADD CONSTRAINT "mission_firing_point_setups_latest_fire_order_execution_id_fkey"
FOREIGN KEY ("latest_fire_order_execution_id") REFERENCES "fire_order_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "firing_sheets"
ADD CONSTRAINT "firing_sheets_execution_id_fkey"
FOREIGN KEY ("execution_id") REFERENCES "fire_order_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mission_rounds"
ADD CONSTRAINT "mission_rounds_execution_id_fkey"
FOREIGN KEY ("execution_id") REFERENCES "fire_order_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mission_fire_events"
ADD CONSTRAINT "mission_fire_events_execution_id_fkey"
FOREIGN KEY ("execution_id") REFERENCES "fire_order_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gunline_commands"
ADD CONSTRAINT "gunline_commands_execution_id_fkey"
FOREIGN KEY ("execution_id") REFERENCES "fire_order_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX IF EXISTS "mission_rounds_mission_id_firing_point_id_firing_unit_id_round_seq_key";
DROP INDEX IF EXISTS "mission_fire_events_mission_id_firing_point_id_firing_unit_id_shot_number_key";
CREATE UNIQUE INDEX "mission_rounds_execution_id_round_seq_key"
ON "mission_rounds"("execution_id", "round_seq");
CREATE UNIQUE INDEX "mission_fire_events_execution_id_shot_number_key"
ON "mission_fire_events"("execution_id", "shot_number");
CREATE INDEX "mission_rounds_mission_id_firing_point_id_firing_unit_id_round_seq_idx"
ON "mission_rounds"("mission_id", "firing_point_id", "firing_unit_id", "round_seq");
CREATE INDEX "mission_fire_events_mission_id_firing_point_id_firing_unit_id_shot_number_idx"
ON "mission_fire_events"("mission_id", "firing_point_id", "firing_unit_id", "shot_number");
CREATE INDEX "firing_sheets_execution_id_idx" ON "firing_sheets"("execution_id");
CREATE INDEX "mission_rounds_execution_id_idx" ON "mission_rounds"("execution_id");
CREATE INDEX "gunline_commands_execution_id_gun_number_idx" ON "gunline_commands"("execution_id", "gun_number");
