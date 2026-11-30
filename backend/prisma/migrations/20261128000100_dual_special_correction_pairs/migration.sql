ALTER TABLE "tb_spc_correction_batches"
  ADD COLUMN "dual_pair_id" TEXT,
  ADD COLUMN "dual_workspace_side" TEXT;

CREATE UNIQUE INDEX "tb_spc_correction_batches_dual_pair_id_dual_workspace_side_key"
  ON "tb_spc_correction_batches"("dual_pair_id", "dual_workspace_side");

CREATE INDEX "tb_spc_correction_batches_mission_id_dual_pair_id_idx"
  ON "tb_spc_correction_batches"("mission_id", "dual_pair_id");
