CREATE TABLE "unit_activity_log_events" (
    "id" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "actor_name" TEXT,
    "actor_role" TEXT,
    "action_code" TEXT NOT NULL,
    "action_label" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "mission_id" TEXT,
    "firing_point_id" TEXT,
    "firing_point_label" TEXT,
    "target_label" TEXT,
    "observer_id" TEXT,
    "observer_label" TEXT,
    "context" JSONB,
    "search_text" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unit_activity_log_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "unit_activity_log_unit_scopes" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "firing_unit_id" TEXT NOT NULL,
    "unit_label" TEXT NOT NULL,

    CONSTRAINT "unit_activity_log_unit_scopes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "unit_activity_log_events_source_key_key" ON "unit_activity_log_events"("source_key");
CREATE INDEX "unit_activity_log_events_scenario_id_occurred_at_idx" ON "unit_activity_log_events"("scenario_id", "occurred_at");
CREATE INDEX "unit_activity_log_events_scenario_id_action_code_occurred_at_idx" ON "unit_activity_log_events"("scenario_id", "action_code", "occurred_at");
CREATE INDEX "unit_activity_log_events_mission_id_occurred_at_idx" ON "unit_activity_log_events"("mission_id", "occurred_at");
CREATE INDEX "unit_activity_log_events_observer_id_occurred_at_idx" ON "unit_activity_log_events"("observer_id", "occurred_at");
CREATE UNIQUE INDEX "unit_activity_log_unit_scopes_event_id_firing_unit_id_key" ON "unit_activity_log_unit_scopes"("event_id", "firing_unit_id");
CREATE INDEX "unit_activity_log_unit_scopes_firing_unit_id_event_id_idx" ON "unit_activity_log_unit_scopes"("firing_unit_id", "event_id");

ALTER TABLE "unit_activity_log_events" ADD CONSTRAINT "unit_activity_log_events_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "unit_activity_log_events" ADD CONSTRAINT "unit_activity_log_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "unit_activity_log_unit_scopes" ADD CONSTRAINT "unit_activity_log_unit_scopes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "unit_activity_log_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
