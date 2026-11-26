ALTER TABLE "scenarios"
ADD COLUMN "cff_counter" INTEGER NOT NULL DEFAULT 0;

-- Keep every existing CFF number unchanged. The counter starts after the
-- highest number already committed in each Scenario and is never decremented.
UPDATE "scenarios" AS scenario
SET "cff_counter" = COALESCE((
    SELECT MAX(mission."cff_number")
    FROM "fire_missions" AS mission
    WHERE mission."scenario_id" = scenario."id"
), 0);

-- CFF identity is unique within a Scenario. TGT numbers intentionally do not
-- receive this constraint because suppression missions may reference an
-- already-issued target number.
CREATE UNIQUE INDEX "fire_missions_scenario_id_cff_number_key"
ON "fire_missions"("scenario_id", "cff_number");
