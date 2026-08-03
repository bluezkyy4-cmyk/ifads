ALTER TABLE "fire_missions"
  ADD COLUMN "is_special_correction" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "tb_spc_correction_batches" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "firing_point_id" TEXT,
  "firing_unit_id" TEXT,
  "special_mode" TEXT NOT NULL,
  "source_mode" TEXT NOT NULL,
  "source_key" TEXT NOT NULL,
  "geometry_key" TEXT NOT NULL,
  "firing_conditions" JSONB,
  "linear_inputs" JSONB,
  "special_sheaf_inputs" JSONB,
  "special_sheaf_bursts_by_gun" JSONB,
  "metadata" JSONB,
  "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tb_spc_correction_batches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tb_spc_correction_gun_results" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "gun_number" INTEGER NOT NULL,
  "gun_position" JSONB,
  "adjust" JSONB,
  "total_corrections" JSONB,
  "final_data" JSONB NOT NULL,
  "worksheet_cells" JSONB,
  "firing_sheet_id" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tb_spc_correction_gun_results_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tb_spc_corr_with_no_corr" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "source_snapshot" JSONB,

  CONSTRAINT "tb_spc_corr_with_no_corr_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tb_spc_corr_with_reg_corr" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "registration_correction_id" TEXT,
  "factors" JSONB,
  "source_identity" JSONB,
  "source_snapshot" JSONB,

  CONSTRAINT "tb_spc_corr_with_reg_corr_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tb_spc_corr_with_met_ve_corr" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "met_message_id" TEXT,
  "met_message_snapshot" JSONB,
  "source_identity" JSONB,

  CONSTRAINT "tb_spc_corr_with_met_ve_corr_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tb_spc_corr_with_subs_met_corr" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "concurrent_record_id" TEXT,
  "met_message_id" TEXT,
  "pos_constants" JSONB,
  "source_identity" JSONB,
  "source_snapshot" JSONB,

  CONSTRAINT "tb_spc_corr_with_subs_met_corr_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tb_spc_correction_applications" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT NOT NULL,
  "firing_point_id" TEXT,
  "batch_id" TEXT NOT NULL,
  "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tb_spc_correction_applications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tb_spc_correction_batches_scenario_id_idx"
  ON "tb_spc_correction_batches"("scenario_id");
CREATE INDEX "tb_spc_correction_batches_mission_id_idx"
  ON "tb_spc_correction_batches"("mission_id");
CREATE INDEX "tb_spc_correction_batches_mission_id_firing_point_id_special_mode_source_key_saved_at_idx"
  ON "tb_spc_correction_batches"("mission_id", "firing_point_id", "special_mode", "source_key", "saved_at");

CREATE UNIQUE INDEX "tb_spc_correction_gun_results_batch_id_gun_number_key"
  ON "tb_spc_correction_gun_results"("batch_id", "gun_number");
CREATE INDEX "tb_spc_correction_gun_results_batch_id_idx"
  ON "tb_spc_correction_gun_results"("batch_id");

CREATE UNIQUE INDEX "tb_spc_corr_with_no_corr_batch_id_key"
  ON "tb_spc_corr_with_no_corr"("batch_id");
CREATE UNIQUE INDEX "tb_spc_corr_with_reg_corr_batch_id_key"
  ON "tb_spc_corr_with_reg_corr"("batch_id");
CREATE INDEX "tb_spc_corr_with_reg_corr_registration_correction_id_idx"
  ON "tb_spc_corr_with_reg_corr"("registration_correction_id");
CREATE UNIQUE INDEX "tb_spc_corr_with_met_ve_corr_batch_id_key"
  ON "tb_spc_corr_with_met_ve_corr"("batch_id");
CREATE INDEX "tb_spc_corr_with_met_ve_corr_met_message_id_idx"
  ON "tb_spc_corr_with_met_ve_corr"("met_message_id");
CREATE UNIQUE INDEX "tb_spc_corr_with_subs_met_corr_batch_id_key"
  ON "tb_spc_corr_with_subs_met_corr"("batch_id");
CREATE INDEX "tb_spc_corr_with_subs_met_corr_concurrent_record_id_idx"
  ON "tb_spc_corr_with_subs_met_corr"("concurrent_record_id");
CREATE INDEX "tb_spc_corr_with_subs_met_corr_met_message_id_idx"
  ON "tb_spc_corr_with_subs_met_corr"("met_message_id");

CREATE UNIQUE INDEX "tb_spc_correction_applications_mission_id_firing_point_id_key"
  ON "tb_spc_correction_applications"("mission_id", "firing_point_id");
CREATE INDEX "tb_spc_correction_applications_scenario_id_idx"
  ON "tb_spc_correction_applications"("scenario_id");
CREATE INDEX "tb_spc_correction_applications_batch_id_idx"
  ON "tb_spc_correction_applications"("batch_id");

ALTER TABLE "tb_spc_correction_batches"
  ADD CONSTRAINT "tb_spc_correction_batches_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_correction_batches"
  ADD CONSTRAINT "tb_spc_correction_batches_mission_id_fkey"
  FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_correction_batches"
  ADD CONSTRAINT "tb_spc_correction_batches_firing_point_id_fkey"
  FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tb_spc_correction_batches"
  ADD CONSTRAINT "tb_spc_correction_batches_firing_unit_id_fkey"
  FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tb_spc_correction_gun_results"
  ADD CONSTRAINT "tb_spc_correction_gun_results_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "tb_spc_correction_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tb_spc_corr_with_no_corr"
  ADD CONSTRAINT "tb_spc_corr_with_no_corr_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "tb_spc_correction_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_corr_with_reg_corr"
  ADD CONSTRAINT "tb_spc_corr_with_reg_corr_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "tb_spc_correction_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_corr_with_met_ve_corr"
  ADD CONSTRAINT "tb_spc_corr_with_met_ve_corr_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "tb_spc_correction_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_corr_with_subs_met_corr"
  ADD CONSTRAINT "tb_spc_corr_with_subs_met_corr_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "tb_spc_correction_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tb_spc_correction_applications"
  ADD CONSTRAINT "tb_spc_correction_applications_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_correction_applications"
  ADD CONSTRAINT "tb_spc_correction_applications_mission_id_fkey"
  FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tb_spc_correction_applications"
  ADD CONSTRAINT "tb_spc_correction_applications_firing_point_id_fkey"
  FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tb_spc_correction_applications"
  ADD CONSTRAINT "tb_spc_correction_applications_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "tb_spc_correction_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
