ALTER TABLE "mission_rounds"
ADD COLUMN "gun_dispatch_required" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "mission_rounds"
ALTER COLUMN "gun_dispatch_required" SET DEFAULT true;

CREATE TABLE "mission_round_gun_dispatches" (
    "id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "mission_id" TEXT NOT NULL,
    "round_id" TEXT NOT NULL,
    "firing_sheet_id" TEXT,
    "firing_unit_id" TEXT NOT NULL,
    "firing_point_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "source_signature" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "sent_by_id" TEXT,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mission_round_gun_dispatches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mission_round_gun_dispatches_round_id_firing_point_id_source_signature_key"
ON "mission_round_gun_dispatches"("round_id", "firing_point_id", "source_signature");
CREATE INDEX "mission_round_gun_dispatches_mission_id_firing_point_id_sent_at_idx"
ON "mission_round_gun_dispatches"("mission_id", "firing_point_id", "sent_at");
CREATE INDEX "mission_round_gun_dispatches_firing_sheet_id_idx"
ON "mission_round_gun_dispatches"("firing_sheet_id");
CREATE INDEX "mission_round_gun_dispatches_scenario_id_idx"
ON "mission_round_gun_dispatches"("scenario_id");

ALTER TABLE "mission_round_gun_dispatches"
ADD CONSTRAINT "mission_round_gun_dispatches_round_id_fkey"
FOREIGN KEY ("round_id") REFERENCES "mission_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mission_round_gun_dispatches"
ADD CONSTRAINT "mission_round_gun_dispatches_firing_sheet_id_fkey"
FOREIGN KEY ("firing_sheet_id") REFERENCES "firing_sheets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "mission_round_gun_dispatches"
ADD CONSTRAINT "mission_round_gun_dispatches_sent_by_id_fkey"
FOREIGN KEY ("sent_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
