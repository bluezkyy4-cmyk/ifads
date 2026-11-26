CREATE TABLE "entity_history_events" (
    "id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "subject_type" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_key" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "entity_history_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "entity_history_events_source_key_key" ON "entity_history_events"("source_key");
CREATE INDEX "entity_history_events_scenario_id_subject_type_subject_id_occurred_at_idx"
  ON "entity_history_events"("scenario_id", "subject_type", "subject_id", "occurred_at");
CREATE INDEX "entity_history_events_scenario_id_occurred_at_idx"
  ON "entity_history_events"("scenario_id", "occurred_at");
ALTER TABLE "entity_history_events" ADD CONSTRAINT "entity_history_events_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, "scenario_id", 'UNIT', "id", 'UNIT_CREATED', "created_at", 'backfill:unit:' || "id" || ':created',
       jsonb_build_object('unit', jsonb_build_object('id', "id", 'label', COALESCE("short_name", "unit_name", "call_sign")), 'backfilled', true)
FROM "firing_units";

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, "scenario_id", 'FP', "id", 'FP_CREATED', "created_at", 'backfill:fp:' || "id" || ':created',
       jsonb_build_object('fp', jsonb_build_object('id', "id", 'label', "name"), 'backfilled', true)
FROM "firing_points";

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, "scenario_id", 'OBSERVER', "id", 'OBSERVER_CREATED', "created_at", 'backfill:observer:' || "id" || ':created',
       jsonb_build_object('observer', jsonb_build_object('id', "id", 'label', COALESCE("short_name", "name", "call_sign")), 'backfilled', true)
FROM "observers";

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, "scenario_id", 'TGT', "id", 'TARGET_CREATED', "created_at", 'backfill:mission:' || "id" || ':created',
       jsonb_build_object('target', jsonb_build_object('id', "id", 'label', COALESCE("target_number", 'CFF #' || "cff_number"::text)), 'backfilled', true)
FROM "fire_missions";

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, "scenario_id", 'TGT', "id", 'MANUAL_TARGET_CREATED', COALESCE("created_at", CURRENT_TIMESTAMP),
       'backfill:position:' || "id" || ':created',
       jsonb_build_object('target', jsonb_build_object('id', "id", 'label', COALESCE("target_number", NULLIF("label", ''), "id")), 'manual', true, 'backfilled', true)
FROM "positions"
WHERE UPPER("type") = 'TARGET';

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, m."scenario_id", 'OBSERVER', COALESCE(m."cff" #>> '{observer,id}', m."cff" ->> 'observerId'),
       'OBSERVER_CFF_SENT', m."created_at", 'backfill:mission:' || m."id" || ':observer-sent',
       jsonb_build_object('target', jsonb_build_object('id', m."id", 'label', COALESCE(m."target_number", 'CFF #' || m."cff_number"::text)), 'backfilled', true)
FROM "fire_missions" m
WHERE COALESCE(m."cff" #>> '{observer,id}', m."cff" ->> 'observerId') IS NOT NULL;

INSERT INTO "entity_history_events" ("id", "scenario_id", "subject_type", "subject_id", "event_type", "occurred_at", "source_key", "metadata")
SELECT gen_random_uuid()::text, s."scenario_id", 'TGT', s."mission_id", 'TARGET_FIRE_ORDER_ISSUED',
       CASE
         WHEN COALESCE(s."controls" #>> '{issuedFireOrder,issuedAt}', '') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}'
           THEN (s."controls" #>> '{issuedFireOrder,issuedAt}')::timestamptz
         ELSE s."updated_at"
       END,
       'backfill:mission:' || s."mission_id" || ':fp:' || s."firing_point_id" || ':issued',
       jsonb_build_object(
         'unit', jsonb_build_object('id', u."id", 'label', COALESCE(u."short_name", u."unit_name", u."call_sign")),
         'fp', jsonb_build_object('id', fp."id", 'label', fp."name"),
         'backfilled', true,
         'timestampSource', CASE
           WHEN COALESCE(s."controls" #>> '{issuedFireOrder,issuedAt}', '') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}' THEN 'issuedAt'
           ELSE 'setup.updatedAt'
         END
       )
FROM "mission_firing_point_setups" s
LEFT JOIN "firing_units" u ON u."id" = s."firing_unit_id"
LEFT JOIN "firing_points" fp ON fp."id" = s."firing_point_id"
WHERE s."controls" -> 'issuedFireOrder' IS NOT NULL
  AND jsonb_typeof(s."controls" -> 'issuedFireOrder') = 'object';
