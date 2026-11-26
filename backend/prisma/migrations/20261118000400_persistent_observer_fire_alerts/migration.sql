CREATE TABLE "observer_fire_alerts" (
    "id" TEXT NOT NULL,
    "fire_event_id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "mission_id" TEXT NOT NULL,
    "observer_id" TEXT NOT NULL,
    "shot_number" INTEGER NOT NULL,
    "target_label" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fired_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "observer_fire_alerts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "observer_fire_alert_acknowledgements" (
    "id" TEXT NOT NULL,
    "alert_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "observer_fire_alert_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "observer_fire_alerts_fire_event_id_key"
ON "observer_fire_alerts"("fire_event_id");

CREATE INDEX "observer_fire_alerts_scenario_id_observer_id_fired_at_idx"
ON "observer_fire_alerts"("scenario_id", "observer_id", "fired_at");

CREATE INDEX "observer_fire_alerts_mission_id_fired_at_idx"
ON "observer_fire_alerts"("mission_id", "fired_at");

CREATE UNIQUE INDEX "observer_fire_alert_acknowledgements_alert_id_user_id_key"
ON "observer_fire_alert_acknowledgements"("alert_id", "user_id");

CREATE INDEX "observer_fire_alert_acknowledgements_user_id_acknowledged_at_idx"
ON "observer_fire_alert_acknowledgements"("user_id", "acknowledged_at");

ALTER TABLE "observer_fire_alerts"
ADD CONSTRAINT "observer_fire_alerts_fire_event_id_fkey"
FOREIGN KEY ("fire_event_id") REFERENCES "mission_fire_events"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_fire_alerts"
ADD CONSTRAINT "observer_fire_alerts_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_fire_alerts"
ADD CONSTRAINT "observer_fire_alerts_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_fire_alerts"
ADD CONSTRAINT "observer_fire_alerts_observer_id_fkey"
FOREIGN KEY ("observer_id") REFERENCES "observers"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_fire_alert_acknowledgements"
ADD CONSTRAINT "observer_fire_alert_acknowledgements_alert_id_fkey"
FOREIGN KEY ("alert_id") REFERENCES "observer_fire_alerts"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observer_fire_alert_acknowledgements"
ADD CONSTRAINT "observer_fire_alert_acknowledgements_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
