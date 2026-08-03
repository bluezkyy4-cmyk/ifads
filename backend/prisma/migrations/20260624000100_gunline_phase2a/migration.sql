ALTER TYPE "Role" ADD VALUE 'GUN';

CREATE TABLE "gunline_device_mappings" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "gun_number" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "gunline_device_mappings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "gunline_commands" (
  "id" TEXT NOT NULL,
  "command_key" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "firing_point_id" TEXT,
  "gun_number" INTEGER NOT NULL,
  "target_number" TEXT,
  "status" TEXT NOT NULL DEFAULT 'NOT_READY',
  "command_data" JSONB NOT NULL,
  "df" DOUBLE PRECISION,
  "qe" DOUBLE PRECISION,
  "received_at" TIMESTAMP(3),
  "ready_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "gunline_commands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "gunline_device_mappings_user_id_key"
  ON "gunline_device_mappings"("user_id");

CREATE UNIQUE INDEX "gunline_device_mappings_scenario_id_firing_unit_id_gun_number_key"
  ON "gunline_device_mappings"("scenario_id", "firing_unit_id", "gun_number");

CREATE INDEX "gunline_device_mappings_scenario_id_idx"
  ON "gunline_device_mappings"("scenario_id");

CREATE INDEX "gunline_device_mappings_firing_unit_id_idx"
  ON "gunline_device_mappings"("firing_unit_id");

CREATE UNIQUE INDEX "gunline_commands_command_key_key"
  ON "gunline_commands"("command_key");

CREATE INDEX "gunline_commands_scenario_id_firing_unit_id_gun_number_idx"
  ON "gunline_commands"("scenario_id", "firing_unit_id", "gun_number");

CREATE INDEX "gunline_commands_mission_id_idx"
  ON "gunline_commands"("mission_id");

ALTER TABLE "gunline_device_mappings"
  ADD CONSTRAINT "gunline_device_mappings_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gunline_device_mappings"
  ADD CONSTRAINT "gunline_device_mappings_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gunline_device_mappings"
  ADD CONSTRAINT "gunline_device_mappings_firing_unit_id_fkey"
  FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gunline_commands"
  ADD CONSTRAINT "gunline_commands_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gunline_commands"
  ADD CONSTRAINT "gunline_commands_mission_id_fkey"
  FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gunline_commands"
  ADD CONSTRAINT "gunline_commands_firing_unit_id_fkey"
  FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gunline_commands"
  ADD CONSTRAINT "gunline_commands_firing_point_id_fkey"
  FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;
