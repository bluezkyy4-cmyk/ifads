CREATE TABLE "entity_node_dismissals" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "node_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entity_node_dismissals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "entity_node_dismissals_user_id_scenario_id_node_key_key"
    ON "entity_node_dismissals"("user_id", "scenario_id", "node_key");

CREATE INDEX "entity_node_dismissals_user_id_scenario_id_idx"
    ON "entity_node_dismissals"("user_id", "scenario_id");

ALTER TABLE "entity_node_dismissals"
    ADD CONSTRAINT "entity_node_dismissals_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "entity_node_dismissals"
    ADD CONSTRAINT "entity_node_dismissals_scenario_id_fkey"
    FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
