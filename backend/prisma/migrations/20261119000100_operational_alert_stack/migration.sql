CREATE TABLE "operational_alerts" (
    "id" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "mission_id" TEXT,
    "firing_unit_id" TEXT,
    "firing_point_id" TEXT,
    "gun_number" INTEGER,
    "audience" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operational_alerts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "operational_alert_acknowledgements" (
    "id" TEXT NOT NULL,
    "alert_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "acknowledged_revision" INTEGER NOT NULL DEFAULT 1,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operational_alert_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "operational_alerts_source_key_key" ON "operational_alerts"("source_key");
CREATE INDEX "operational_alerts_scenario_id_audience_occurred_at_idx" ON "operational_alerts"("scenario_id", "audience", "occurred_at");
CREATE INDEX "operational_alerts_firing_unit_id_occurred_at_idx" ON "operational_alerts"("firing_unit_id", "occurred_at");
CREATE INDEX "operational_alerts_mission_id_occurred_at_idx" ON "operational_alerts"("mission_id", "occurred_at");
CREATE UNIQUE INDEX "operational_alert_acknowledgements_alert_id_user_id_key" ON "operational_alert_acknowledgements"("alert_id", "user_id");
CREATE INDEX "operational_alert_acknowledgements_user_id_acknowledged_at_idx" ON "operational_alert_acknowledgements"("user_id", "acknowledged_at");

ALTER TABLE "operational_alerts" ADD CONSTRAINT "operational_alerts_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "operational_alerts" ADD CONSTRAINT "operational_alerts_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "operational_alerts" ADD CONSTRAINT "operational_alerts_firing_unit_id_fkey" FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "operational_alerts" ADD CONSTRAINT "operational_alerts_firing_point_id_fkey" FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "operational_alert_acknowledgements" ADD CONSTRAINT "operational_alert_acknowledgements_alert_id_fkey" FOREIGN KEY ("alert_id") REFERENCES "operational_alerts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "operational_alert_acknowledgements" ADD CONSTRAINT "operational_alert_acknowledgements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
