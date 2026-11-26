CREATE TABLE "fdc_alert_station_acknowledgements" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "alert_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "fire_station_id" TEXT NOT NULL,
  "acknowledged_revision" INTEGER NOT NULL DEFAULT 1,
  "delivery_mode" TEXT NOT NULL,
  "acknowledged_by_user_id" TEXT NOT NULL,
  "acknowledged_by_fire_station_id" TEXT,
  "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fdc_alert_station_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fdc_alert_station_acknowledgements_source_alert_id_fire_station_id_key"
ON "fdc_alert_station_acknowledgements"("source", "alert_id", "fire_station_id");

CREATE INDEX "fdc_alert_station_acknowledgements_scenario_id_fire_station_id_acknowledged_at_idx"
ON "fdc_alert_station_acknowledgements"("scenario_id", "fire_station_id", "acknowledged_at");

CREATE INDEX "fdc_alert_station_acknowledgements_mission_id_idx"
ON "fdc_alert_station_acknowledgements"("mission_id");

CREATE INDEX "fdc_alert_station_acknowledgements_acknowledged_by_user_id_acknowledged_at_idx"
ON "fdc_alert_station_acknowledgements"("acknowledged_by_user_id", "acknowledged_at");

ALTER TABLE "fdc_alert_station_acknowledgements"
ADD CONSTRAINT "fdc_alert_station_acknowledgements_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_alert_station_acknowledgements"
ADD CONSTRAINT "fdc_alert_station_acknowledgements_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_alert_station_acknowledgements"
ADD CONSTRAINT "fdc_alert_station_acknowledgements_fire_station_id_fkey"
FOREIGN KEY ("fire_station_id") REFERENCES "fire_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_alert_station_acknowledgements"
ADD CONSTRAINT "fdc_alert_station_acknowledgements_acknowledged_by_user_id_fkey"
FOREIGN KEY ("acknowledged_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_alert_station_acknowledgements"
ADD CONSTRAINT "fdc_alert_station_acknowledgements_acknowledged_by_fire_station_id_fkey"
FOREIGN KEY ("acknowledged_by_fire_station_id") REFERENCES "fire_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve acknowledgements already made by an FDC owner. Multiple owners of
-- one station collapse to the most recent acknowledgement for that station.
INSERT INTO "fdc_alert_station_acknowledgements" (
  "id", "source", "alert_id", "mission_id", "scenario_id", "fire_station_id",
  "acknowledged_revision", "delivery_mode", "acknowledged_by_user_id",
  "acknowledged_by_fire_station_id", "acknowledged_at", "created_at", "updated_at"
)
SELECT DISTINCT ON (ack."mission_id", owner."fire_station_id")
  gen_random_uuid()::text,
  'CFF',
  'cff:' || ack."mission_id",
  ack."mission_id",
  mission."scenario_id",
  owner."fire_station_id",
  1,
  CASE WHEN owner."fire_station_id" = mission."destination_fire_station_id" THEN 'ACTION' ELSE 'WATCH' END,
  ack."user_id",
  owner."fire_station_id",
  ack."acknowledged_at",
  ack."acknowledged_at",
  ack."acknowledged_at"
FROM "cff_alert_acknowledgements" ack
JOIN "fire_missions" mission ON mission."id" = ack."mission_id"
JOIN "fire_station_owners" owner
  ON owner."scenario_id" = mission."scenario_id" AND owner."user_id" = ack."user_id"
WHERE mission."destination_fire_station_id" IS NOT NULL
ORDER BY ack."mission_id", owner."fire_station_id", ack."acknowledged_at" DESC;

INSERT INTO "fdc_alert_station_acknowledgements" (
  "id", "source", "alert_id", "mission_id", "scenario_id", "fire_station_id",
  "acknowledged_revision", "delivery_mode", "acknowledged_by_user_id",
  "acknowledged_by_fire_station_id", "acknowledged_at", "created_at", "updated_at"
)
SELECT DISTINCT ON (ack."alert_id", owner."fire_station_id")
  gen_random_uuid()::text,
  'OBSERVER_EVENT',
  ack."alert_id",
  alert."mission_id",
  alert."scenario_id",
  owner."fire_station_id",
  1,
  CASE WHEN owner."fire_station_id" = alert."fire_station_id" THEN 'ACTION' ELSE 'WATCH' END,
  ack."user_id",
  owner."fire_station_id",
  ack."acknowledged_at",
  ack."acknowledged_at",
  ack."acknowledged_at"
FROM "observer_mission_alert_acknowledgements" ack
JOIN "observer_mission_alerts" alert ON alert."id" = ack."alert_id"
JOIN "fire_station_owners" owner
  ON owner."scenario_id" = alert."scenario_id" AND owner."user_id" = ack."user_id"
WHERE alert."fire_station_id" IS NOT NULL
ORDER BY ack."alert_id", owner."fire_station_id", ack."acknowledged_at" DESC;

INSERT INTO "fdc_alert_station_acknowledgements" (
  "id", "source", "alert_id", "mission_id", "scenario_id", "fire_station_id",
  "acknowledged_revision", "delivery_mode", "acknowledged_by_user_id",
  "acknowledged_by_fire_station_id", "acknowledged_at", "created_at", "updated_at"
)
SELECT DISTINCT ON (ack."alert_id", owner."fire_station_id")
  gen_random_uuid()::text,
  'OPERATIONAL',
  ack."alert_id",
  alert."mission_id",
  alert."scenario_id",
  owner."fire_station_id",
  ack."acknowledged_revision",
  CASE WHEN owner."fire_station_id" = mission."destination_fire_station_id" THEN 'ACTION' ELSE 'WATCH' END,
  ack."user_id",
  owner."fire_station_id",
  ack."acknowledged_at",
  ack."acknowledged_at",
  ack."acknowledged_at"
FROM "operational_alert_acknowledgements" ack
JOIN "operational_alerts" alert ON alert."id" = ack."alert_id"
JOIN "fire_missions" mission ON mission."id" = alert."mission_id"
JOIN "fire_station_owners" owner
  ON owner."scenario_id" = alert."scenario_id" AND owner."user_id" = ack."user_id"
WHERE alert."audience" = 'STAFF' AND mission."destination_fire_station_id" IS NOT NULL
ORDER BY ack."alert_id", owner."fire_station_id", ack."acknowledged_at" DESC;
