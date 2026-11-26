CREATE TABLE "observer_mission_alerts" (
    "id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "mission_id" TEXT NOT NULL,
    "fire_station_id" TEXT,
    "source_user_id" TEXT,
    "event_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "observer_mission_alerts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "observer_mission_alert_acknowledgements" (
    "id" TEXT NOT NULL,
    "alert_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "observer_mission_alert_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "observer_mission_alerts_scenario_id_occurred_at_idx"
ON "observer_mission_alerts"("scenario_id", "occurred_at");

CREATE INDEX "observer_mission_alerts_mission_id_occurred_at_idx"
ON "observer_mission_alerts"("mission_id", "occurred_at");

CREATE INDEX "observer_mission_alerts_fire_station_id_occurred_at_idx"
ON "observer_mission_alerts"("fire_station_id", "occurred_at");

CREATE INDEX "observer_mission_alert_acknowledgements_user_id_acknowledged_at_idx"
ON "observer_mission_alert_acknowledgements"("user_id", "acknowledged_at");

CREATE UNIQUE INDEX "observer_mission_alert_acknowledgements_alert_id_user_id_key"
ON "observer_mission_alert_acknowledgements"("alert_id", "user_id");

ALTER TABLE "observer_mission_alerts"
ADD CONSTRAINT "observer_mission_alerts_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_mission_alerts"
ADD CONSTRAINT "observer_mission_alerts_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_mission_alerts"
ADD CONSTRAINT "observer_mission_alerts_fire_station_id_fkey"
FOREIGN KEY ("fire_station_id") REFERENCES "fire_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "observer_mission_alerts"
ADD CONSTRAINT "observer_mission_alerts_source_user_id_fkey"
FOREIGN KEY ("source_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "observer_mission_alert_acknowledgements"
ADD CONSTRAINT "observer_mission_alert_acknowledgements_alert_id_fkey"
FOREIGN KEY ("alert_id") REFERENCES "observer_mission_alerts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_mission_alert_acknowledgements"
ADD CONSTRAINT "observer_mission_alert_acknowledgements_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
