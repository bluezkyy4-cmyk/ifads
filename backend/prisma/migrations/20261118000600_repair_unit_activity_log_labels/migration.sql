-- Observer observation-only writes were initially classified from the route
-- name instead of the canonical response. Correction writes have a persistent
-- ObserverMissionAlert in the same transaction; observation-only writes do not.
UPDATE "unit_activity_log_events" AS event
SET
  "action_code" = 'OBSERVATION_SAVED',
  "action_label" = 'บันทึกผลการตรวจ',
  "search_text" = replace("search_text", 'บันทึกผลการแก้', 'บันทึกผลการตรวจ')
WHERE "action_code" = 'OBSERVER_RECORD_SAVED'
  AND COALESCE(event."context"->>'path', '') LIKE '%/observer-records/%'
  AND NOT EXISTS (
    SELECT 1
    FROM "observer_mission_alerts" AS alert
    WHERE alert."mission_id" = event."mission_id"
      AND alert."source_user_id" = event."actor_user_id"
      AND alert."event_type" <> 'OBSERVATION_SAVED'
      AND alert."occurred_at" BETWEEN event."occurred_at" - INTERVAL '2 seconds'
                                    AND event."occurred_at" + INTERVAL '2 seconds'
  );

-- A successful route ending in /fire is an explicit FIRE confirmation even
-- when the returned command keeps an aggregate status for a multi-shot group.
UPDATE "unit_activity_log_events"
SET
  "action_code" = 'GUN_FIRE_CONFIRMED',
  "action_label" = 'ยิงไปแล้ว',
  "search_text" = replace("search_text", 'อัปเดตสถานะหมู่ปืน', 'ยิงไปแล้ว')
WHERE COALESCE("context"->>'path', '') ~ '/fire$'
  AND "action_code" IN ('GUNLINE_UPDATED', 'GUN_FIRE');
