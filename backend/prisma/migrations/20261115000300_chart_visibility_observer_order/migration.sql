ALTER TABLE "observers"
ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;

WITH ranked_observers AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "scenario_id"
      ORDER BY "created_at" ASC, "id" ASC
    ) - 1 AS next_sort_order
  FROM "observers"
)
UPDATE "observers" AS observer
SET "sort_order" = ranked_observers.next_sort_order
FROM ranked_observers
WHERE observer."id" = ranked_observers."id";

CREATE INDEX "observers_scenario_id_sort_order_idx"
ON "observers"("scenario_id", "sort_order");

CREATE TABLE "chart_visibility_preferences" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "mission_id" TEXT,
  "position_id" TEXT,
  "observer_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chart_visibility_preferences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chart_visibility_preferences_one_entity_check" CHECK (
    (("mission_id" IS NOT NULL)::int + ("position_id" IS NOT NULL)::int + ("observer_id" IS NOT NULL)::int) = 1
  )
);

CREATE UNIQUE INDEX "chart_visibility_preferences_user_id_mission_id_key"
ON "chart_visibility_preferences"("user_id", "mission_id");

CREATE UNIQUE INDEX "chart_visibility_preferences_user_id_position_id_key"
ON "chart_visibility_preferences"("user_id", "position_id");

CREATE UNIQUE INDEX "chart_visibility_preferences_user_id_observer_id_key"
ON "chart_visibility_preferences"("user_id", "observer_id");

CREATE INDEX "chart_visibility_preferences_user_id_scenario_id_idx"
ON "chart_visibility_preferences"("user_id", "scenario_id");

ALTER TABLE "chart_visibility_preferences"
ADD CONSTRAINT "chart_visibility_preferences_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chart_visibility_preferences"
ADD CONSTRAINT "chart_visibility_preferences_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chart_visibility_preferences"
ADD CONSTRAINT "chart_visibility_preferences_mission_id_fkey"
FOREIGN KEY ("mission_id") REFERENCES "fire_missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chart_visibility_preferences"
ADD CONSTRAINT "chart_visibility_preferences_position_id_fkey"
FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chart_visibility_preferences"
ADD CONSTRAINT "chart_visibility_preferences_observer_id_fkey"
FOREIGN KEY ("observer_id") REFERENCES "observers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
