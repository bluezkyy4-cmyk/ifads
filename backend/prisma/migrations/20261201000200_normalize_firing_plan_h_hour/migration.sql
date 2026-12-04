UPDATE "firing_plans"
SET "h_hour_at" = "starts_at" + (FLOOR("duration_minutes" / 2.0) * INTERVAL '1 minute');
