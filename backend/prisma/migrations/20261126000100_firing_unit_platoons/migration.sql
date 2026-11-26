ALTER TABLE "firing_units"
ADD COLUMN "parent_firing_unit_id" TEXT,
ADD COLUMN "platoon_key" TEXT;

ALTER TABLE "firing_units"
ADD CONSTRAINT "firing_units_parent_firing_unit_id_fkey"
FOREIGN KEY ("parent_firing_unit_id") REFERENCES "firing_units"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "firing_units"
ADD CONSTRAINT "firing_units_platoon_shape_check"
CHECK (
  ("parent_firing_unit_id" IS NULL AND "platoon_key" IS NULL)
  OR
  ("parent_firing_unit_id" IS NOT NULL AND "platoon_key" IN ('1ST_PLT', '2ND_PLT'))
);

CREATE INDEX "firing_units_parent_firing_unit_id_idx"
ON "firing_units"("parent_firing_unit_id");

CREATE UNIQUE INDEX "firing_units_parent_firing_unit_id_platoon_key_key"
ON "firing_units"("parent_firing_unit_id", "platoon_key");

-- A mission can now carry commands for both the battery and its platoon units.
-- Include firing-unit identity so equal physical gun numbers do not collide.
UPDATE "gunline_commands"
SET "command_key" = "mission_id" || ':' || COALESCE("firing_point_id", 'default') || ':' || "firing_unit_id" || ':' || "gun_number";
