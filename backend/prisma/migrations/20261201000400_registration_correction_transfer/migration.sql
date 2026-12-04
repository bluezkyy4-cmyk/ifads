ALTER TABLE "registration_corrections"
ADD COLUMN "transferred_from_correction_id" TEXT;

CREATE INDEX "registration_corrections_transferred_from_correction_id_idx"
ON "registration_corrections"("transferred_from_correction_id");

CREATE UNIQUE INDEX "registration_corrections_transferred_from_correction_id_firing_unit_id_key"
ON "registration_corrections"("transferred_from_correction_id", "firing_unit_id");

ALTER TABLE "registration_corrections"
ADD CONSTRAINT "registration_corrections_transferred_from_correction_id_fkey"
FOREIGN KEY ("transferred_from_correction_id")
REFERENCES "registration_corrections"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
