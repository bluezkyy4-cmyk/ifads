-- Retain only the most recently active session per user before enforcing the
-- single-login invariant. Revoked sessions remain available for audit.
WITH ranked_active_sessions AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "user_id"
      ORDER BY "last_seen_at" DESC, "created_at" DESC, "id" DESC
    ) AS "active_rank"
  FROM "auth_sessions"
  WHERE "revoked_at" IS NULL
)
UPDATE "auth_sessions" AS session
SET "revoked_at" = CURRENT_TIMESTAMP
FROM ranked_active_sessions AS ranked
WHERE session."id" = ranked."id"
  AND ranked."active_rank" > 1;

CREATE UNIQUE INDEX "auth_sessions_one_active_per_user_idx"
ON "auth_sessions"("user_id")
WHERE "revoked_at" IS NULL;

CREATE TABLE "fdo_workspace_states" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "fdo_user_id" TEXT NOT NULL,
  "source_session_id" TEXT,
  "source_mode" TEXT NOT NULL,
  "source_side" TEXT,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "state" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fdo_workspace_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fdo_workspace_states_scenario_id_fdo_user_id_key"
ON "fdo_workspace_states"("scenario_id", "fdo_user_id");

CREATE INDEX "fdo_workspace_states_scenario_id_updated_at_idx"
ON "fdo_workspace_states"("scenario_id", "updated_at");

CREATE INDEX "fdo_workspace_states_fdo_user_id_idx"
ON "fdo_workspace_states"("fdo_user_id");

ALTER TABLE "fdo_workspace_states"
ADD CONSTRAINT "fdo_workspace_states_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdo_workspace_states"
ADD CONSTRAINT "fdo_workspace_states_fdo_user_id_fkey"
FOREIGN KEY ("fdo_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
