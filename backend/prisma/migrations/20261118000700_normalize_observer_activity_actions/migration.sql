WITH closest_alert AS (
  SELECT DISTINCT ON (event."id")
    event."id" AS "event_id",
    event."action_label" AS "old_label",
    alert."event_type"
  FROM "unit_activity_log_events" AS event
  JOIN "observer_mission_alerts" AS alert
    ON alert."mission_id" = event."mission_id"
   AND alert."source_user_id" = event."actor_user_id"
   AND alert."occurred_at" BETWEEN event."occurred_at" - INTERVAL '2 seconds'
                                 AND event."occurred_at" + INTERVAL '2 seconds'
  WHERE event."action_code" = 'OBSERVER_RECORD_SAVED'
    AND COALESCE(event."context"->>'path', '') LIKE '%/observer-records/%'
  ORDER BY event."id", ABS(EXTRACT(EPOCH FROM (alert."occurred_at" - event."occurred_at")))
), normalized AS (
  SELECT
    "event_id",
    "old_label",
    CASE "event_type"
      WHEN 'REPEAT_FIRE' THEN 'REPEAT_FIRE_RECORDED'
      WHEN 'FIRE_FOR_EFFECT' THEN 'FFE_RECORDED'
      WHEN 'RECORD_EVIDENCE' THEN 'RECORD_EVIDENCE_SAVED'
      WHEN 'END_OF_MISSION' THEN 'EOM_ISSUED'
      WHEN 'NO_FIRE' THEN 'NO_FIRE_RECORDED'
      ELSE 'CORRECTION_SAVED'
    END AS "action_code",
    CASE "event_type"
      WHEN 'REPEAT_FIRE' THEN 'บันทึกยิงซ้ำ'
      WHEN 'FIRE_FOR_EFFECT' THEN 'บันทึกยิงหาผล'
      WHEN 'RECORD_EVIDENCE' THEN 'บันทึกหลักฐานกะกำหนด'
      WHEN 'END_OF_MISSION' THEN 'จบภารกิจ'
      WHEN 'NO_FIRE' THEN 'บันทึกไม่ยิง'
      ELSE 'บันทึกผลการแก้'
    END AS "action_label"
  FROM closest_alert
)
UPDATE "unit_activity_log_events" AS event
SET
  "action_code" = normalized."action_code",
  "action_label" = normalized."action_label",
  "search_text" = replace(event."search_text", normalized."old_label", normalized."action_label")
FROM normalized
WHERE event."id" = normalized."event_id";
