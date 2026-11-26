CREATE TABLE "observer_positions" (
  "id" TEXT NOT NULL,
  "observer_id" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "easting" DOUBLE PRECISION NOT NULL,
  "northing" DOUBLE PRECISION NOT NULL,
  "altitude" DOUBLE PRECISION,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "observer_positions_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "observers"
  ADD COLUMN "active_position_id" TEXT;

INSERT INTO "observer_positions" (
  "id",
  "observer_id",
  "label",
  "easting",
  "northing",
  "altitude",
  "updated_at"
)
SELECT
  'legacy-' || "id",
  "id",
  'ตำแหน่งเดิม',
  "easting",
  "northing",
  "altitude",
  CURRENT_TIMESTAMP
FROM "observers"
WHERE "easting" IS NOT NULL
  AND "northing" IS NOT NULL;

UPDATE "observers"
SET "active_position_id" = 'legacy-' || "id"
WHERE "easting" IS NOT NULL
  AND "northing" IS NOT NULL;

CREATE UNIQUE INDEX "observers_active_position_id_key"
  ON "observers"("active_position_id");

CREATE INDEX "observers_active_position_id_idx"
  ON "observers"("active_position_id");

CREATE INDEX "observer_positions_observer_id_idx"
  ON "observer_positions"("observer_id");

ALTER TABLE "observer_positions"
  ADD CONSTRAINT "observer_positions_observer_id_fkey"
  FOREIGN KEY ("observer_id") REFERENCES "observers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observers"
  ADD CONSTRAINT "observers_active_position_id_fkey"
  FOREIGN KEY ("active_position_id") REFERENCES "observer_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
