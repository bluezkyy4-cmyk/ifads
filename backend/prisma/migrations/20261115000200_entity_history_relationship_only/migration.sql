UPDATE "entity_history_events"
SET "event_type" = CASE
  WHEN jsonb_typeof("metadata" -> 'toFp') = 'object' THEN 'UNIT_FP_ENTERED'
  ELSE 'UNIT_FP_LEFT'
END
WHERE "event_type" = 'UNIT_ACTIVE_FP_CHANGED';

DELETE FROM "entity_history_events"
WHERE "event_type" IN (
  'UNIT_CREATED',
  'FP_CREATED',
  'OBSERVER_CREATED',
  'TARGET_CREATED',
  'MANUAL_TARGET_CREATED'
);
