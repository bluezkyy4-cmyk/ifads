ALTER TABLE "registration_corrections"
DROP CONSTRAINT IF EXISTS "registration_corrections_source_mission_id_fkey";

ALTER TABLE "registration_corrections"
ALTER COLUMN "source_mission_id" DROP NOT NULL,
ADD COLUMN "source_snapshot" JSONB;

ALTER TABLE "registration_corrections"
ADD CONSTRAINT "registration_corrections_source_mission_id_fkey"
FOREIGN KEY ("source_mission_id") REFERENCES "fire_missions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
