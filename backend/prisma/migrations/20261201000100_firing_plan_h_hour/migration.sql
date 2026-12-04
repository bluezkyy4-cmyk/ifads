ALTER TABLE "firing_plans"
ADD COLUMN "h_hour_at" TIMESTAMP(3);

UPDATE "firing_plans"
SET
  "rate_per_minute" = 3,
  "h_hour_at" = "starts_at" + (("duration_minutes" / 2.0) * INTERVAL '1 minute');

ALTER TABLE "firing_plans"
ALTER COLUMN "h_hour_at" SET NOT NULL;

ALTER TABLE "firing_plans"
DROP CONSTRAINT IF EXISTS "firing_plans_rate_check";

ALTER TABLE "firing_plans"
ADD CONSTRAINT "firing_plans_rate_check" CHECK ("rate_per_minute" = 3),
ADD CONSTRAINT "firing_plans_h_hour_check" CHECK (
  "h_hour_at" >= "starts_at" AND "h_hour_at" <= "ends_at"
);
