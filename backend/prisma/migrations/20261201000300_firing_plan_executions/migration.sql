CREATE TABLE "firing_plan_executions" (
  "id" TEXT NOT NULL,
  "firing_plan_id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "firing_unit_id" TEXT NOT NULL,
  "firing_point_id" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "activated_by_id" TEXT NOT NULL,
  "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "display_starts_at" TIMESTAMP(3) NOT NULL,
  "execution_starts_at" TIMESTAMP(3) NOT NULL,
  "execution_ends_at" TIMESTAMP(3) NOT NULL,
  "schedule_snapshot" JSONB NOT NULL,
  "cancelled_by_id" TEXT,
  "cancelled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "firing_plan_executions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "firing_plan_execution_acknowledgements" (
  "id" TEXT NOT NULL,
  "execution_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "firing_plan_execution_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "firing_plan_executions_firing_plan_id_revision_key"
  ON "firing_plan_executions"("firing_plan_id", "revision");
CREATE INDEX "firing_plan_executions_scenario_id_execution_ends_at_idx"
  ON "firing_plan_executions"("scenario_id", "execution_ends_at");
CREATE INDEX "firing_plan_executions_firing_plan_id_execution_ends_at_idx"
  ON "firing_plan_executions"("firing_plan_id", "execution_ends_at");
CREATE UNIQUE INDEX "firing_plan_execution_acknowledgements_execution_id_user_id_key"
  ON "firing_plan_execution_acknowledgements"("execution_id", "user_id");
CREATE INDEX "firing_plan_execution_acknowledgements_user_id_acknowledged_at_idx"
  ON "firing_plan_execution_acknowledgements"("user_id", "acknowledged_at");

ALTER TABLE "firing_plan_executions"
  ADD CONSTRAINT "firing_plan_executions_firing_plan_id_fkey"
  FOREIGN KEY ("firing_plan_id") REFERENCES "firing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_executions"
  ADD CONSTRAINT "firing_plan_executions_scenario_id_fkey"
  FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_executions"
  ADD CONSTRAINT "firing_plan_executions_activated_by_id_fkey"
  FOREIGN KEY ("activated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firing_plan_executions"
  ADD CONSTRAINT "firing_plan_executions_cancelled_by_id_fkey"
  FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "firing_plan_execution_acknowledgements"
  ADD CONSTRAINT "firing_plan_execution_acknowledgements_execution_id_fkey"
  FOREIGN KEY ("execution_id") REFERENCES "firing_plan_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "firing_plan_execution_acknowledgements"
  ADD CONSTRAINT "firing_plan_execution_acknowledgements_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
