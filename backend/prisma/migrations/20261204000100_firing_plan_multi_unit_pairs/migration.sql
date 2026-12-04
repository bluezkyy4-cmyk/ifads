CREATE TABLE "firing_plan_pairs" (
  "id" TEXT NOT NULL,
  "firing_plan_id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "firing_point_id" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "firing_plan_pairs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "firing_plan_engagement_pairs" (
  "id" TEXT NOT NULL,
  "engagement_id" TEXT NOT NULL,
  "firing_plan_pair_id" TEXT NOT NULL,
  "computation_controls" JSONB,
  "computation_snapshot" JSONB,
  "source_signature" TEXT,
  "computation_status" TEXT NOT NULL DEFAULT 'REQUIRED',
  "computed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "firing_plan_engagement_pairs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "firing_plan_engagement_pairs_status_check"
    CHECK ("computation_status" IN ('REQUIRED', 'COMPUTING', 'UPDATED', 'READY', 'STALE', 'ERROR'))
);

ALTER TABLE "firing_plan_special_batches"
  ADD COLUMN "engagement_pair_id" TEXT;

-- Preserve every legacy single-unit plan as its first canonical pair.
INSERT INTO "firing_plan_pairs" (
  "id", "firing_plan_id", "scenario_id", "firing_unit_id", "firing_point_id",
  "sort_order", "created_at", "updated_at"
)
SELECT
  "id" || ':pair:1', "id", "scenario_id", "firing_unit_id", "firing_point_id",
  0, "created_at", "updated_at"
FROM "firing_plans";

-- Preserve computation state for every legacy engagement.
INSERT INTO "firing_plan_engagement_pairs" (
  "id", "engagement_id", "firing_plan_pair_id", "computation_controls",
  "computation_snapshot", "source_signature", "computation_status", "computed_at",
  "created_at", "updated_at"
)
SELECT
  engagement."id" || ':pair:1', engagement."id", engagement."firing_plan_id" || ':pair:1',
  engagement."computation_controls", engagement."computation_snapshot",
  engagement."source_signature", engagement."computation_status", engagement."computed_at",
  engagement."created_at", engagement."updated_at"
FROM "firing_plan_engagements" engagement;

UPDATE "firing_plan_special_batches" batch
SET "engagement_pair_id" = batch."engagement_id" || ':pair:1';

CREATE UNIQUE INDEX "firing_plan_pairs_firing_plan_id_firing_unit_id_key"
  ON "firing_plan_pairs"("firing_plan_id", "firing_unit_id");
CREATE UNIQUE INDEX "firing_plan_pairs_firing_plan_id_firing_point_id_key"
  ON "firing_plan_pairs"("firing_plan_id", "firing_point_id");
CREATE INDEX "firing_plan_pairs_scenario_id_firing_unit_id_idx"
  ON "firing_plan_pairs"("scenario_id", "firing_unit_id");
CREATE INDEX "firing_plan_pairs_firing_plan_id_sort_order_idx"
  ON "firing_plan_pairs"("firing_plan_id", "sort_order");
CREATE UNIQUE INDEX "firing_plan_engagement_pairs_engagement_id_firing_plan_pair_id_key"
  ON "firing_plan_engagement_pairs"("engagement_id", "firing_plan_pair_id");
CREATE INDEX "firing_plan_engagement_pairs_firing_plan_pair_id_idx"
  ON "firing_plan_engagement_pairs"("firing_plan_pair_id");
CREATE INDEX "firing_plan_engagement_pairs_engagement_id_computation_status_idx"
  ON "firing_plan_engagement_pairs"("engagement_id", "computation_status");
CREATE INDEX "firing_plan_special_batches_engagement_pair_id_created_at_idx"
  ON "firing_plan_special_batches"("engagement_pair_id", "created_at");
CREATE INDEX "firing_plan_special_batches_engagement_pair_id_is_active_idx"
  ON "firing_plan_special_batches"("engagement_pair_id", "is_active");

ALTER TABLE "firing_plan_pairs"
  ADD CONSTRAINT "firing_plan_pairs_firing_plan_id_fkey"
  FOREIGN KEY ("firing_plan_id") REFERENCES "firing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_pairs"
  ADD CONSTRAINT "firing_plan_pairs_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_pairs"
  ADD CONSTRAINT "firing_plan_pairs_firing_unit_id_fkey"
  FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plan_pairs"
  ADD CONSTRAINT "firing_plan_pairs_firing_point_id_fkey"
  FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plan_engagement_pairs"
  ADD CONSTRAINT "firing_plan_engagement_pairs_engagement_id_fkey"
  FOREIGN KEY ("engagement_id") REFERENCES "firing_plan_engagements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_engagement_pairs"
  ADD CONSTRAINT "firing_plan_engagement_pairs_firing_plan_pair_id_fkey"
  FOREIGN KEY ("firing_plan_pair_id") REFERENCES "firing_plan_pairs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_special_batches"
  ADD CONSTRAINT "firing_plan_special_batches_engagement_pair_id_fkey"
  FOREIGN KEY ("engagement_pair_id") REFERENCES "firing_plan_engagement_pairs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
