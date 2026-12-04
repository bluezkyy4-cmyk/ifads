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
| `MissionRound` | canonical Record of Fire | observation delete ลบหนึ่งผล; Normal Adjust correction delete ย้อน scoped suffix และสั่ง worksheet rebuild |
| `FiringSheet.cellValues` | worksheet snapshot | ค้างได้จนกว่าจะ rebuild/delete sheet |
| `MissionFiringPointSetup` | owner triple `missionId + firingUnitId + firingPointId` | Workflow/cleanup ต้อง key จาก exact execution context นี้ |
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
- การลบ CFF-derived row ใน HUB `TGT LIST` ต้องใช้ Fire Order cancel ของคู่ `missionId + Active firingPointId` เท่านั้น ห้ามเรียก full CFF delete; CFF ใน `CFF LIST` และ Fire Order ของ FP อื่นต้องคงอยู่
- Fire Order cancel ลบ `MissionRound` ได้เฉพาะเมื่อ Fire Order ที่ยกเลิกเป็น Fire Order สุดท้ายของ mission; ถ้ายังมี Fire Order ของ FP อื่นอยู่ ต้อง skip และส่ง warning เพราะ `MissionRound` ยังไม่มี per-FP owner
- Exact-context Fire Order cancel ต้องลบ `MissionFireEvent` ของ `missionId + firingUnitId + firingPointId` ที่ยกเลิก; Gunline RESET ไม่ใช่ cleanup และห้ามลบ event นี้
- Normal Adjust Fire correction delete ทำได้เฉพาะ `ADMIN/FDO`; หา `shotSpan.start` ใน exact Mission+Unit+FP แล้วลบ correction/observation suffix พร้อม FireEvent/dispatch/Gun evidence/status ตั้งแต่นัดนั้นเป็นต้นไปเฉพาะ pair เดียวกัน. Observation-only delete ลบเฉพาะผลตรวจและไม่ rewind.
- EOM cancel ทำได้เฉพาะ `ADMIN/FDO` และลบเฉพาะ canonical EOM row ของ exact Mission+Unit+FP; ไม่ rewind suffix และไม่ลบ Fire Order, setup, correction/observation, FireEvent, Gun dispatch/evidence/status หรือ artifact อื่น. Missing/concurrent row ตอบ `409 EOM_NOT_FOUND`.
- ห้ามถือว่า round delete คือ worksheet cleanup; ถ้าต้องให้ record หายจากแผ่นที่ save แล้ว ต้อง rebuild หรือ delete `FiringSheet`
- ห้ามลบ `MetMessage` หรือ `RegistrationCorrection` เป็นผลข้างเคียงของ CFF/Fire Order cleanup
- automated cleanup ในอนาคตต้อง return counts + skipped ids ของ `FiringSheet`, `MissionRound`, `MissionFiringPointSetup`, `MetCorrectionRecord`, และ protected records

## Runtime Binding

- ใช้ปุ่ม action เดิมเป็น binding surface; v1 ไม่เพิ่มปุ่ม cleanup ใหม่
- Entity Detail `CLEAR NODE` เป็นข้อยกเว้นแบบ projection-only สำหรับ node `ORPHAN` ที่เลือก: บันทึก preference ตาม `userId + scenarioId + nodeKey`, ซ่อนเฉพาะ node และเส้น visual ที่แตะ node นั้น และห้ามลบ/แก้ canonical Unit, FP, TGT/CFF, Observer, setup, Fire Order หรือ history
- ใช้ได้กับ `ADMIN/FDO/COMPUTER/COMMANDER`, sync แบบ realtime เฉพาะ session ของ user เดียวกัน และมี `UNDO` 5 วินาที; preference มีผลเฉพาะตอน node ยังเป็น `ORPHAN` ดังนั้นเมื่อซ่อม reference แล้ว node ปกติต้องกลับมาเอง
- `DELETE /stations/:id/firing-units/:firingUnitId` เป็นการถอด assignment ไม่ใช่การลบ entity: ล้างเฉพาะ `fireStationId` ของ Firing Unit ที่เลือก หลังตรวจสิทธิ์ exact station และ optimistic `expectedFiringUnitIds`. ห้ามลบ canonical Firing Unit หรือ mission/worksheet/history; ห้ามทำให้ leaf FDC ว่าง เว้นแต่ Lower Level ยังส่ง effective Firing Unit ขึ้นมาได้
- `DELETE /missions/rounds/:roundId` ส่ง `worksheetSyncRequired: true`; frontend reload mission/sheets แล้วให้ worksheet builder เดิม rebuild normal Firing Sheet
- Response ของ round delete ส่ง `rewoundFromShot` กับ deleted round/observation/event/dispatch ids และ updated command ids; correction ใหม่เริ่มต่อจากนัดสุดท้ายที่ยังเหลือ.
- round delete ไม่ overwrite Special/M17 snapshot sheets อัตโนมัติ
- Fire Order cancel ส่ง `deletedCounts`, `deletedRoundIds`, deleted/skipped ids, orphan candidates, warnings, และ `worksheetSyncRequired` เมื่อ cleanup round เกิดขึ้น
- Runtime binding: `TGT LIST` CFF-derived delete = pair cancel พร้อมข้อความยืนยันว่า CFF ยังคงอยู่; `CFF LIST`/Firing Chart CFF delete = full cleanup เดิม; manual target delete = Position endpoint เดิม
- Fire Order cancel ลบ `MissionRound` เฉพาะเมื่อ mission ไม่เหลือ issued Fire Order อื่น; ถ้ายังมี FP อื่นอยู่ให้คง rounds แล้วรายงาน warning
- CFF delete ส่ง `deletedCounts`, deleted ids, skipped ids, orphan candidates, และ warnings กลับไปให้ UI แสดงผล
- direct Met delete ต้อง guard references ก่อน hard delete; ถ้ายังถูกใช้ให้ return `409 MET_RECORD_IN_USE` พร้อม `referencedBy`
- EOM cancel ส่ง deleted round ids, remaining EOM contexts, restored status และ `worksheetSyncRequired: true`; worksheet ใช้ sync path เดิม.

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[firing-sheet|Firing Sheet Rule]]
- [[metsection|Met Section Rule]]
- [[m17adjustfiringmode|M17 Adjust Firing Mode Rule]]
- [[shared/issue-snapshot|Issue Snapshot]]
# Entity history retention (2026-11-15)

`EntityHistoryEvent` retains compact snapshots without foreign keys to operational entities, so deleting Unit/FP/Observer/TGT/CFF does not erase provenance. Only Scenario deletion cascades to history. Creation events are removed as non-operational history; hidden exit, reassignment, and cancellation events remain retained. Subject/time indexes and 20-row cursor paging control read cost.

## Gun Evidence Dispatch Cleanup

- `MissionRoundGunDispatch` เป็น versioned snapshot ต่อ `MissionRound + Unit + FP`; round/CFF delete cascade dispatch.
- Exact-context Fire Order cancel ลบ dispatch เฉพาะ mission+Unit+FP และรายงาน deleted ids/count แม้คง context อื่น.
- Direct Firing Sheet delete ใช้ SetNull กับ snapshot เพื่อไม่ลบหลักฐานที่ Gun ได้รับแล้วโดยเงียบ.

## Exact-context Lifecycle Cleanup (2026-11-26)

- Normal cancel ลบ exact `Mission + Unit + FP` เท่านั้น รวม setup/sheet/commands/dispatch/FIRE/alerts ของ context; FP อย่างเดียวไม่พอเมื่อหลาย Unit ใช้ FP เดียว.
- คง context อื่นและ CFF; last-context cancel จึงคืน mission lifecycle. EOM ปกติเป็น exact pair ส่วน Mass Fire EOM/cancel เป็น group atomic.
- Mass Fire group cancel ต้องมี destructive confirmation แล้วลบ sheet `LEFT/RIGHT/HIGHER`, exact-context Record-of-Fire rounds/FIRE events, Gun dispatch/command และ alerts ของสมาชิกทั้งสองแบบ atomic. Exact Unit+FP ต้องครอบคลุม legacy record round ที่ไม่มี group metadata แต่คง observation-only round, CFF/Target/Unit/FP/source correction/MET/audit และ context อื่น. Response คืน deleted ids/counts + worksheet sync และ emit realtime invalidation หลัง commit.
- Legacy owner ไม่ครบต้อง warning/fail closed ห้าม newest/active fallback. Audit read-only: `cd backend && npm run db:audit-mission-flow -- --scenario=<scenarioId> --strict`.

## ADMIN Scenario Target Clear (2026-11-30)

- `POST /scenarios/:scenarioId/targets/clear` เป็น destructive operation ระดับ Scenario สำหรับ `ADMIN` เท่านั้น และต้องพิมพ์ชื่อ Scenario ตรงกันก่อนเริ่ม transaction. Operation นี้ต่างจาก CFF delete และ Fire Order cancel ปกติ.
- ก่อนลบ CFF/manual targets, `Clear Targets` ต้องลบ `FiringPlan` ของ Scenario ใน serializable transaction เดียวกัน; cascade ลบ engagement/planning special batch และ response/audit summary ต้องมี `firingPlans`. ถ้า transaction fail ต้องคงทั้งแผนและเป้าหมายเดิม.
- การลบ Firing Unit, Firing Point, CFF หรือ manual TARGET รายตัวต้องตอบ `409` เมื่อยังถูก Firing Plan อ้างถึง; ผู้ใช้ต้องลบแผน/engagement ก่อน ห้าม cascade เงียบ.
- ลบเฉพาะ target-owned operational data: `FireMission/CFF`, logical TGT, manual `Position` ชนิด `TARGET/TGT` และ child artifacts ที่ cascade จาก mission เช่น setup, execution, rounds, Firing Sheet, Gunline command/evidence, FIRE/EOM และ operational alert ของ mission นั้น.
- คง `FiringUnit`, `FiringPoint`, `Observer`, `FireStation/FDC`, hierarchy/owner mapping, `MetMessage`, Safety config/execution, Audit Log, Unit/Entity history และ reusable records ที่ไม่ยืนยัน target owner.
- `RegistrationCorrection` ที่อ้าง mission ซึ่งกำลังถูกลบต้อง freeze `sourceSnapshot` ก่อน แล้วเปลี่ยน FK เป็น `NULL`; snapshot ต้องมี mission identity, correction data, computation snapshot/source cells, Firing Sheet cells, exact Unit/FP, setup และ execution. ห้ามลบตัวแก้จาก Precision Registration.
- `MetCorrectionRecord` ลบได้เฉพาะ record ที่ `computeMeta.cleanupOwner.missionId` หรือ `computeMeta.specialCorrection.missionId` ตรงกับ mission ที่เคลีย. Shared/raw/ownerless หรือ ownership ไม่ชัดต้องคงไว้และบันทึก warning ใน Audit Log.
- Persisted FDO workspace ล้างเฉพาะ `missionId` และ `targetPositionId`; ต้องรักษา Unit, active FP, FDC, side mode, hidden panels และ layout state. reset `cffCounter=0` และ `missionCounter=1000` เพื่อให้รายการใหม่เริ่ม CFF#1/Target prefix 1000.
- Transaction ต้อง atomic; failure ต้อง rollback ทั้งหมด. หลัง commit จึง emit `targets:cleared`, per-record `met:record:deleted`, empty `gunline:commands:updated` และ `chart:update` เพื่อป้องกัน stale state ทุก client.
