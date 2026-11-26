ALTER TABLE "firing_points"
ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;

WITH ranked_points AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "scenario_id"
      ORDER BY "created_at" ASC, "id" ASC
    ) - 1 AS next_sort_order
  FROM "firing_points"
)
UPDATE "firing_points" AS point
SET "sort_order" = ranked_points.next_sort_order
FROM ranked_points
WHERE point."id" = ranked_points."id";

CREATE INDEX "firing_points_scenario_id_sort_order_idx"
ON "firing_points"("scenario_id", "sort_order");
