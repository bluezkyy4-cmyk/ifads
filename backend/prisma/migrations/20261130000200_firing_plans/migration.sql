CREATE TABLE "firing_plans" (
    "id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "firing_unit_id" TEXT NOT NULL,
    "firing_point_id" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "rate_per_minute" INTEGER NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "updated_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "firing_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "firing_plans_rate_check" CHECK ("rate_per_minute" BETWEEN 1 AND 12),
    CONSTRAINT "firing_plans_duration_check" CHECK ("duration_minutes" BETWEEN 1 AND 60),
    CONSTRAINT "firing_plans_window_check" CHECK ("ends_at" > "starts_at")
);

CREATE TABLE "firing_plan_engagements" (
    "id" TEXT NOT NULL,
    "firing_plan_id" TEXT NOT NULL,
    "mission_id" TEXT,
    "position_id" TEXT,
    "start_tick" INTEGER NOT NULL,
    "requested_duration_minutes" INTEGER NOT NULL,
    "computation_controls" JSONB,
    "computation_snapshot" JSONB,
    "source_signature" TEXT,
    "computation_status" TEXT NOT NULL DEFAULT 'REQUIRED',
    "computed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "firing_plan_engagements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "firing_plan_engagement_target_check" CHECK (("mission_id" IS NOT NULL) <> ("position_id" IS NOT NULL)),
    CONSTRAINT "firing_plan_engagement_start_check" CHECK ("start_tick" >= 0),
    CONSTRAINT "firing_plan_engagement_duration_check" CHECK ("requested_duration_minutes" BETWEEN 1 AND 60),
    CONSTRAINT "firing_plan_engagement_status_check" CHECK ("computation_status" IN ('REQUIRED', 'COMPUTING', 'UPDATED', 'READY', 'STALE', 'ERROR'))
);

CREATE TABLE "firing_plan_special_batches" (
    "id" TEXT NOT NULL,
    "engagement_id" TEXT NOT NULL,
    "special_mode" TEXT NOT NULL,
    "source_mode" TEXT NOT NULL,
    "source_reference_id" TEXT,
    "inputs" JSONB,
    "gun_results" JSONB NOT NULL,
    "source_signature" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "firing_plan_special_batches_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "firing_plan_special_mode_check" CHECK ("special_mode" IN ('CONVERGE', 'LINEAR_TARGET', 'SPECIAL_SHEAF')),
    CONSTRAINT "firing_plan_special_source_check" CHECK ("source_mode" IN ('NO_CORR', 'REGISTRATION', 'MET'))
);

CREATE INDEX "firing_plans_scenario_id_starts_at_idx" ON "firing_plans"("scenario_id", "starts_at");
CREATE INDEX "firing_plans_scenario_id_firing_unit_id_starts_at_ends_at_idx" ON "firing_plans"("scenario_id", "firing_unit_id", "starts_at", "ends_at");
CREATE UNIQUE INDEX "firing_plan_engagements_firing_plan_id_start_tick_key" ON "firing_plan_engagements"("firing_plan_id", "start_tick");
CREATE INDEX "firing_plan_engagements_firing_plan_id_start_tick_idx" ON "firing_plan_engagements"("firing_plan_id", "start_tick");
CREATE INDEX "firing_plan_engagements_mission_id_idx" ON "firing_plan_engagements"("mission_id");
CREATE INDEX "firing_plan_engagements_position_id_idx" ON "firing_plan_engagements"("position_id");
CREATE INDEX "firing_plan_special_batches_engagement_id_created_at_idx" ON "firing_plan_special_batches"("engagement_id", "created_at");
CREATE INDEX "firing_plan_special_batches_engagement_id_is_active_idx" ON "firing_plan_special_batches"("engagement_id", "is_active");

ALTER TABLE "firing_plans" ADD CONSTRAINT "firing_plans_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plans" ADD CONSTRAINT "firing_plans_firing_unit_id_fkey" FOREIGN KEY ("firing_unit_id") REFERENCES "firing_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plans" ADD CONSTRAINT "firing_plans_firing_point_id_fkey" FOREIGN KEY ("firing_point_id") REFERENCES "firing_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plans" ADD CONSTRAINT "firing_plans_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plans" ADD CONSTRAINT "firing_plans_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plan_engagements" ADD CONSTRAINT "firing_plan_engagements_firing_plan_id_fkey" FOREIGN KEY ("firing_plan_id") REFERENCES "firing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_engagements" ADD CONSTRAINT "firing_plan_engagements_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plan_engagements" ADD CONSTRAINT "firing_plan_engagements_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plan_special_batches" ADD CONSTRAINT "firing_plan_special_batches_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "firing_plan_engagements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_special_batches" ADD CONSTRAINT "firing_plan_special_batches_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
