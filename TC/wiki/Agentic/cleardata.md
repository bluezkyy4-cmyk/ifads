---
tags: [agentic, mirror, cleardata, cleanup]
source: program
---

# Clear Data / DB Bloat Audit Rule (Mirror)

> **Root source-of-truth:** `cleardata.md` — page นี้ mirror + cross-link; แก้กฎจริงที่ root file แล้ว sync ที่นี่

Standing rule สำหรับงาน `Delete Record`, cleanup, DB bloat audit, stale worksheet, และข้อมูล Firing Sheet ที่ยังค้างหลังลบ Record of Fire ใช้ร่วมกับ [[fire-mission-processing|Fire Mission Processing Rule]], [[firing-sheet|Firing Sheet Rule]], [[metsection|Met Section Rule]], [[m17adjustfiringmode|M17 Adjust Firing Mode Rule]], และ [[shared/issue-snapshot|Issue Snapshot]]

## Owner Map

| Data | Role | Cleanup rule |
|---|---|---|
| `FireMission` | CFF root | ใช้ CFF delete route เป็น cleanup path หลัก |
| `MissionRound` | canonical Record of Fire | ลบ round แล้วไม่ลบ worksheet snapshot อัตโนมัติ |
| `FiringSheet.cellValues` | worksheet snapshot | ค้างได้จนกว่าจะ rebuild/delete sheet |
| `MissionFiringPointSetup` | owner pair `missionId + firingPointId` | Active-FP cleanup ต้อง key จาก pair นี้ |
| `MetCorrectionRecord` / Special Correction | derived artifact | ต้องมี owner metadata; shared/unclear owner ต้อง skip |
| `MetMessage` / `RegistrationCorrection` | protected source data | ห้ามลบจาก CFF/Fire Order cleanup |

## Risk Points

- `DELETE /missions/rounds/:roundId` ลบเฉพาะ `MissionRound`; saved `FiringSheet.cellValues` อาจยังมีผลการยิงเดิม
- M17 Panel 3 export persist DF/QE evidence ลง worksheet snapshot ได้ แม้ draft row ไม่ใช่ `MissionRound`
- `DELETE /missions/:id/firing-point-setups/:firingPointId` ลบ setup/link แต่ไม่ลบ worksheet/met/special artifacts
- direct Met delete path ที่ bypass `MET_RECORD_IN_USE` guard จะทำให้ setup/fireOrder JSON อาจชี้ id ที่หายไป
- ownerless/shared Met/Special records ถูก cleanup skip ตาม safety rule จึงสะสมเป็น DB bloat ได้
- Firing Sheet ไม่มี unique key `(missionId, firingPointId)` และ matching อิง `fireOrder` JSON / name ทำให้ duplicate legacy sheets เกิดได้
- saved `MetCorrectionRecord` payload ใหญ่จาก `computeResult`, `computeMeta`, และ Lazy Z `diagramSvg`; ดูรายละเอียดใน [[metsection|Met Section Rule]]

## Audit Checklist

- duplicate firing sheet names per mission
- mission ที่ `fire_order IS NULL` แต่ยังมี firing sheets
- firing sheets whose FP owner no longer exists in `mission_firing_point_setups`
- met/special records missing `cleanupOwner` or `specialCorrection.firingPointId`
- candidate unreferenced derived met records using JSON text reference scan
- missions where latest `MissionRound.fired_at` is newer than latest `FiringSheet.updated_at`
- largest `MetCorrectionRecord` payloads by `compute_result + compute_meta` byte size

## Cleanup Discipline

- ใช้ CFF delete (`DELETE /missions/:id`) สำหรับ full CFF cleanup เพราะ route นี้ตรวจ Precision Registration source และ shared Met/Special ownership
- ใช้ Fire Order cancel (`DELETE /missions/:id/fire-order?firingPointId=...`) สำหรับ cleanup เฉพาะ Active FP
- Fire Order cancel ลบ `MissionRound` ได้เฉพาะเมื่อ Fire Order ที่ยกเลิกเป็น Fire Order สุดท้ายของ mission; ถ้ายังมี Fire Order ของ FP อื่นอยู่ ต้อง skip และส่ง warning เพราะ `MissionRound` ยังไม่มี per-FP owner
- ห้ามถือว่า round delete คือ worksheet cleanup; ถ้าต้องให้ record หายจากแผ่นที่ save แล้ว ต้อง rebuild หรือ delete `FiringSheet`
- ห้ามลบ `MetMessage` หรือ `RegistrationCorrection` เป็นผลข้างเคียงของ CFF/Fire Order cleanup
- automated cleanup ในอนาคตต้อง return counts + skipped ids ของ `FiringSheet`, `MissionRound`, `MissionFiringPointSetup`, `MetCorrectionRecord`, และ protected records

## Runtime Binding

- ใช้ปุ่ม action เดิมเป็น binding surface; v1 ไม่เพิ่มปุ่ม cleanup ใหม่
- `DELETE /missions/rounds/:roundId` ส่ง `worksheetSyncRequired: true`; frontend reload mission/sheets แล้วให้ worksheet builder เดิม rebuild normal Firing Sheet
- round delete ไม่ overwrite Special/M17 snapshot sheets อัตโนมัติ
- Fire Order cancel ส่ง `deletedCounts`, `deletedRoundIds`, deleted/skipped ids, orphan candidates, warnings, และ `worksheetSyncRequired` เมื่อ cleanup round เกิดขึ้น
- Fire Order cancel ลบ `MissionRound` เฉพาะเมื่อ mission ไม่เหลือ issued Fire Order อื่น; ถ้ายังมี FP อื่นอยู่ให้คง rounds แล้วรายงาน warning
- CFF delete ส่ง `deletedCounts`, deleted ids, skipped ids, orphan candidates, และ warnings กลับไปให้ UI แสดงผล
- direct Met delete ต้อง guard references ก่อน hard delete; ถ้ายังถูกใช้ให้ return `409 MET_RECORD_IN_USE` พร้อม `referencedBy`

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[firing-sheet|Firing Sheet Rule]]
- [[metsection|Met Section Rule]]
- [[m17adjustfiringmode|M17 Adjust Firing Mode Rule]]
- [[shared/issue-snapshot|Issue Snapshot]]
