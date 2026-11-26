-- Promote Fire Station ownership to a role-neutral FDC user match while
-- preserving every existing FDO assignment.
ALTER TABLE "fire_stations"
RENAME COLUMN "owner_user_id" TO "matched_user_id";

ALTER INDEX "fire_stations_owner_user_id_idx"
RENAME TO "fire_stations_matched_user_id_idx";

ALTER TABLE "fire_stations"
RENAME CONSTRAINT "fire_stations_owner_user_id_fkey" TO "fire_stations_matched_user_id_fkey";

-- Generalize persisted workspaces so a Computer working in HUB/CLASSIC can be
-- mirrored by an authorized FDO/ADMIN in DUAL.
ALTER TABLE "fdo_workspace_states"
RENAME TO "fdc_workspace_states";

ALTER TABLE "fdc_workspace_states"
RENAME COLUMN "fdo_user_id" TO "user_id";

ALTER INDEX "fdo_workspace_states_scenario_id_fdo_user_id_key"
RENAME TO "fdc_workspace_states_scenario_id_user_id_key";

ALTER INDEX "fdo_workspace_states_scenario_id_updated_at_idx"
RENAME TO "fdc_workspace_states_scenario_id_updated_at_idx";

ALTER INDEX "fdo_workspace_states_fdo_user_id_idx"
RENAME TO "fdc_workspace_states_user_id_idx";

ALTER TABLE "fdc_workspace_states"
RENAME CONSTRAINT "fdo_workspace_states_scenario_id_fkey" TO "fdc_workspace_states_scenario_id_fkey";

ALTER TABLE "fdc_workspace_states"
RENAME CONSTRAINT "fdo_workspace_states_fdo_user_id_fkey" TO "fdc_workspace_states_user_id_fkey";

CREATE TABLE "fdc_hierarchy_edges" (
  "id" TEXT NOT NULL,
  "scenario_id" TEXT NOT NULL,
  "parent_user_id" TEXT NOT NULL,
  "child_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fdc_hierarchy_edges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fdc_hierarchy_edges_scenario_id_child_user_id_key"
ON "fdc_hierarchy_edges"("scenario_id", "child_user_id");

CREATE INDEX "fdc_hierarchy_edges_scenario_id_parent_user_id_idx"
ON "fdc_hierarchy_edges"("scenario_id", "parent_user_id");

CREATE INDEX "fdc_hierarchy_edges_parent_user_id_idx"
ON "fdc_hierarchy_edges"("parent_user_id");

CREATE INDEX "fdc_hierarchy_edges_child_user_id_idx"
ON "fdc_hierarchy_edges"("child_user_id");

ALTER TABLE "fdc_hierarchy_edges"
ADD CONSTRAINT "fdc_hierarchy_edges_scenario_id_fkey"
FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_hierarchy_edges"
ADD CONSTRAINT "fdc_hierarchy_edges_parent_user_id_fkey"
FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fdc_hierarchy_edges"
ADD CONSTRAINT "fdc_hierarchy_edges_child_user_id_fkey"
FOREIGN KEY ("child_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
