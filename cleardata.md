# cleardata.md - Clear Data / DB Bloat Audit Rule

## Purpose

เอกสารนี้เป็น root standing rule สำหรับงาน `Delete Record`, cleanup, DB bloat audit, stale worksheet, และข้อมูล Firing Sheet ที่ยังค้างหลังลบ Record of Fire

อ่านไฟล์นี้ก่อนเมื่อแก้หรือวิเคราะห์:

- การลบ CFF / Fire Order / Record of Fire / Firing Sheet
- cleanup ของ `MissionRound`, `FiringSheet`, `MissionFiringPointSetup`, `MetCorrectionRecord`, หรือ Special Correction
- อาการ DB บวมจาก worksheet snapshot, met record payload, หรือ derived artifacts
- กรณีผู้ใช้ลบ record แล้วแผ่นบันทึกการยิงยังแสดงผลการยิงเดิม

ใช้ร่วมกับ:

- `FireMissionProcessing.md` - canonical lifecycle และ cleanup rules
- `firingsheet.md` - worksheet/Firing Sheet snapshot rules
- `metsection.md` - Met record size, source preservation, and derived record rules
- `m17adjustfiringmode.md` - M17 saved/draft row persistence boundary
- `TC/wiki/Agentic/shared/issue-snapshot.md` - issue snapshot source-of-truth

## Canonical Owner Map

| Data | Owner / role | Cleanup rule |
|---|---|---|
| `FireMission` | CFF root record | CFF delete route is the primary cleanup path |
| `MissionRound` | canonical Record of Fire row | Observation delete removes one result; Normal Adjust correction delete rewinds the scoped suffix |
| `FiringSheet.cellValues` | worksheet snapshot | Can retain deleted firing results until sheet is rebuilt or deleted |
| `MissionFiringPointSetup` | owner triple `missionId + firingUnitId + firingPointId` | Workflow and cleanup must key from this exact execution context |
| `MetCorrectionRecord` | derived met/correction artifact | New records need owner metadata; shared/unclear owners must be skipped |
| Special Correction records/sheets | derived per-CFF/FP/gun artifacts | Need `missionId`, `firingPointId`, batch/gun metadata |
| `MetMessage` | raw source data | Protected source; never deleted by CFF/Fire Order cleanup |
| `RegistrationCorrection` | Precision Registration source correction | Protected source; CFF delete blocks if CFF is its source |

## Risk Matrix

| Risk | Current danger | Analyst signal |
|---|---|---|
| Round delete leaves stale worksheet | `DELETE /missions/rounds/:roundId` deletes `MissionRound` only; saved `FiringSheet.cellValues` can still contain the old row | Mission has fewer rounds than worksheet row evidence; sheet `updated_at` older than latest round action |
| M17 worksheet overlay is snapshot-only | Panel 3 export persists DF/QE evidence into `FiringSheet.cellValues`; draft rows are not saved as `MissionRound` | Sheet has record-row evidence with no matching mission round |
| Setup unlink is not full workflow cleanup | `DELETE /missions/:id/firing-point-setups/:firingPointId` deletes only setup/link and maybe clears legacy computed FP | Mission still has worksheet/met/special artifacts for that FP |
| Direct met-record delete bypasses reference guard | Any path that deletes `MetCorrectionRecord` without `MET_RECORD_IN_USE` guard can leave stale JSON ids | setup/fireOrder/compute JSON still references missing met record id |
| Ownerless/shared derived records accumulate | cleanup intentionally skips unclear/shared Met/Special records | `computeMeta.cleanupOwner` missing or Special record lacks `specialCorrection.firingPointId` |
| Duplicate/legacy firing sheets | no DB unique key for `(missionId, firingPointId)`; matching is by `fireOrder` JSON / sheet name | same mission has multiple sheets for same FP or same name |
| Large met payloads | `MetCorrectionRecord.computeResult` + `computeMeta` can embed Lazy Z SVG and duplicate totals | high byte size in `compute_result` / `compute_meta`, especially `subsequent` and `metVE` |

## Audit Queries

Use these as read-only analyst checks. Do not run destructive cleanup until a separate implementation plan exists.

### Duplicate Firing Sheet Names

```sql
select
  mission_id,
  name,
  count(*) as sheet_count,
  array_agg(id order by updated_at desc) as sheet_ids
from firing_sheets
group by mission_id, name
having count(*) > 1
order by sheet_count desc, mission_id, name;
```

### Missions Without Fire Order But With Firing Sheets

```sql
select
  fm.id as mission_id,
  fm.target_number,
  fm.status,
  count(fs.id) as sheet_count,
  max(fs.updated_at) as latest_sheet_update
from fire_missions fm
join firing_sheets fs on fs.mission_id = fm.id
where fm.fire_order is null
group by fm.id, fm.target_number, fm.status
order by latest_sheet_update desc;
```

### Firing Sheets Whose FP Owner No Longer Exists

```sql
select
  fs.id as sheet_id,
  fs.mission_id,
  fs.name,
  coalesce(
    fs.fire_order #>> '{computationSnapshot,controls,firingPointId}',
    fs.fire_order #>> '{computationSetup,firingPointId}',
    fs.fire_order #>> '{controls,firingPointId}',
    fs.fire_order #>> '{firingPointId}',
    fs.fire_order #>> '{specialCorrection,firingPointId}'
  ) as sheet_firing_point_id,
  fs.updated_at
from firing_sheets fs
left join mission_firing_point_setups mfps
  on mfps.mission_id = fs.mission_id
  and mfps.firing_point_id = coalesce(
    fs.fire_order #>> '{computationSnapshot,controls,firingPointId}',
    fs.fire_order #>> '{computationSetup,firingPointId}',
    fs.fire_order #>> '{controls,firingPointId}',
    fs.fire_order #>> '{firingPointId}',
    fs.fire_order #>> '{specialCorrection,firingPointId}'
  )
where coalesce(
    fs.fire_order #>> '{computationSnapshot,controls,firingPointId}',
    fs.fire_order #>> '{computationSetup,firingPointId}',
    fs.fire_order #>> '{controls,firingPointId}',
    fs.fire_order #>> '{firingPointId}',
    fs.fire_order #>> '{specialCorrection,firingPointId}'
  ) is not null
  and mfps.id is null
order by fs.updated_at desc;
```

### Met/Special Records Missing Cleanup Owner

```sql
select
  id,
  scenario_id,
  mode,
  reg_label,
  saved_at,
  compute_meta #>> '{cleanupOwner,missionId}' as cleanup_mission_id,
  compute_meta #>> '{cleanupOwner,firingPointId}' as cleanup_firing_point_id,
  compute_meta #>> '{specialCorrection,missionId}' as special_mission_id,
  compute_meta #>> '{specialCorrection,firingPointId}' as special_firing_point_id
from met_correction_records
where (
    mode in ('concurrent', 'subsequent', 'metVE')
    and (
      compute_meta #>> '{cleanupOwner,missionId}' is null
      or compute_meta #>> '{cleanupOwner,firingPointId}' is null
    )
  )
  or (
    mode like 'special-%'
    and (
      compute_meta #>> '{specialCorrection,missionId}' is null
      or compute_meta #>> '{specialCorrection,firingPointId}' is null
    )
  )
order by saved_at desc;
```

### Candidate Unreferenced Derived Met Records

This is a candidate scan only. JSON text matching can miss renamed fields and can overmatch short ids; review each row before deletion.

```sql
select
  mcr.id,
  mcr.scenario_id,
  mcr.mode,
  mcr.reg_label,
  mcr.saved_at,
  octet_length(coalesce(mcr.compute_result::text, '')) as compute_result_bytes,
  octet_length(coalesce(mcr.compute_meta::text, '')) as compute_meta_bytes
from met_correction_records mcr
where not exists (
    select 1 from fire_missions fm
    where fm.scenario_id = mcr.scenario_id
      and (
        coalesce(fm.fire_order::text, '') like '%' || mcr.id || '%'
        or coalesce(fm.computed_data::text, '') like '%' || mcr.id || '%'
      )
  )
  and not exists (
    select 1 from mission_firing_point_setups mfps
    where mfps.scenario_id = mcr.scenario_id
      and (
        coalesce(mfps.computed_data::text, '') like '%' || mcr.id || '%'
        or coalesce(mfps.computation_snapshot::text, '') like '%' || mcr.id || '%'
        or coalesce(mfps.controls::text, '') like '%' || mcr.id || '%'
      )
  )
  and not exists (
    select 1 from met_correction_records other
    where other.scenario_id = mcr.scenario_id
      and other.id <> mcr.id
      and (
        coalesce(other.compute_meta::text, '') like '%' || mcr.id || '%'
        or coalesce(other.compute_result::text, '') like '%' || mcr.id || '%'
      )
  )
order by mcr.saved_at desc;
```

### Missions Where Worksheet May Lag Round Updates

This is a stale-sheet heuristic. It finds missions where a saved round was fired after the latest sheet update.

```sql
select
  fm.id as mission_id,
  fm.target_number,
  count(distinct mr.id) as round_count,
  max(mr.fired_at) as latest_round_fired_at,
  count(distinct fs.id) as sheet_count,
  max(fs.updated_at) as latest_sheet_updated_at
from fire_missions fm
join mission_rounds mr on mr.mission_id = fm.id
left join firing_sheets fs on fs.mission_id = fm.id
group by fm.id, fm.target_number
having count(distinct fs.id) > 0
   and max(mr.fired_at) > max(fs.updated_at)
order by latest_round_fired_at desc;
```

### Large Met Payloads

```sql
select
  id,
  scenario_id,
  mode,
  reg_label,
  saved_at,
  octet_length(coalesce(compute_result::text, '')) as compute_result_bytes,
  octet_length(coalesce(compute_meta::text, '')) as compute_meta_bytes,
  octet_length(coalesce(compute_result::text, '')) + octet_length(coalesce(compute_meta::text, '')) as total_bytes
from met_correction_records
order by total_bytes desc
limit 50;
```

## Cleanup Discipline

- Prefer CFF delete (`DELETE /missions/:id`) for full CFF cleanup because it can block Precision Registration source missions and evaluate shared Met/Special ownership.
- Prefer Fire Order cancel (`DELETE /missions/:id/fire-order?firingPointId=...`) for active-FP workflow cleanup.
- A CFF-derived HUB `TGT LIST` delete is a Fire Order cancel for the row's `missionId + Active firingPointId`; it must never call full CFF delete. Keep the source CFF in `CFF LIST` and preserve all other FP pairs.
- Fire Order cancel may delete `MissionRound` rows only when the cancelled Fire Order is the last issued Fire Order for that mission; if another FP Fire Order remains, skip round deletion and warn because `MissionRound` has no per-FP owner field.
- Exact-context Fire Order cancel deletes `MissionFireEvent` rows for the cancelled `missionId + firingUnitId + firingPointId`; Gunline RESET is not cleanup and must preserve these events.
- Normal Adjust Fire correction delete ทำได้เฉพาะ `ADMIN/FDO` และต้องหา `shotSpan.start` ใน exact `missionId + firingPointId + firingUnitId` ก่อนลบ. ให้ลบ correction/observation suffix และ invalidate `MissionFireEvent`, `MissionRoundGunDispatch`, `gunEvidenceRows`, `recordRows`, `shotStatuses` ตั้งแต่นัดนั้นเป็นต้นไปใน pair เดียวกัน; pair อื่นต้องคงเดิม. Observation-only delete ลบเฉพาะผลตรวจและไม่ rewind FIRE/correction.
- EOM cancel (`DELETE /missions/:id/end-of-mission`) ทำได้เฉพาะ `ADMIN/FDO` และลบเฉพาะ canonical EOM `MissionRound` ของ exact `missionId + firingPointId + firingUnitId`; ห้ามใช้ suffix rewind และห้ามลบ Fire Order, setup, correction/observation, FireEvent, Gun dispatch/evidence/status หรือ derived artifacts อื่น. หากไม่พบ row เพราะถูกแก้พร้อมกันให้ตอบ `409 EOM_NOT_FOUND` แล้ว client reload.
- Do not treat round delete as worksheet cleanup. If a record row must disappear from saved worksheet, rebuild or delete the affected `FiringSheet` explicitly.
- Do not delete `MetMessage` or `RegistrationCorrection` as part of CFF/Fire Order cleanup.
- Do not auto-delete ownerless/shared Met/Special records without surfacing warnings; unclear ownership is a data-quality issue first.
- Any future automated cleanup must return counts and skipped ids for `FiringSheet`, `MissionRound`, `MissionFiringPointSetup`, `MetCorrectionRecord`, and protected records.

## Runtime Binding Rules

- Existing action buttons are the binding surface; do not add duplicate cleanup buttons for v1.
- Entity Detail `CLEAR NODE` is a projection-only exception for a selected `ORPHAN` node. It writes one `userId + scenarioId + nodeKey` dismissal preference, removes only that node and its incident visual relationships, and must never delete or mutate Unit, FP, TGT/CFF, Observer, setup, Fire Order, or history data.
- Entity dismissal is available to Entity roles `ADMIN/FDO/COMPUTER/COMMANDER`, syncs to the same user's live sessions, and offers a five-second `UNDO` toast. A dismissed key applies only while the projection remains `ORPHAN`; once its canonical reference is repaired, the healthy node must reappear automatically.
- `DELETE /stations/:id/firing-units/:firingUnitId` is assignment detach, not entity cleanup: clear only the selected Firing Unit's `fireStationId` binding after exact station authority and optimistic `expectedFiringUnitIds` checks. Never delete the canonical Firing Unit or mission/worksheet/history artifacts; refuse an empty leaf FDC unless a Lower Level station still supplies an effective Firing Unit.
- Route HUB `TGT LIST` CFF-derived delete to pair-level Fire Order cancel with an explicit confirmation that the current FP order is removed while the CFF remains. Keep HUB `CFF LIST` and Firing Chart CFF delete bound to full CFF cleanup; keep manual target delete bound to the Position endpoint.
- `DELETE /missions/rounds/:roundId` returns `worksheetSyncRequired: true`; frontend must reload mission/sheets and trigger normal worksheet rebuild from the existing worksheet builder.
- Round-delete response ส่ง `rewoundFromShot`, deleted round/observation/event/dispatch ids และ updated command ids; Gun suffix ที่ถูกย้อนหายจาก command และ correction ใหม่ต้องเริ่มที่ `rewoundFromShot`.
- Round delete rebuilds normal Fire Order worksheet snapshots only; Special/M17 snapshot sheets must not be silently overwritten unless their own workflow asks for it.
- `DELETE /missions/:id/fire-order` returns deleted ids/counts, `deletedRoundIds`, skipped ids, orphan candidates, warnings, and `worksheetSyncRequired` when round cleanup also occurred.
- Fire Order cancel deletes `MissionRound` rows only when no issued Fire Order remains for the mission; if another FP still owns an issued Fire Order, it keeps rounds and reports the skip in `warnings`.
- `DELETE /missions/:id` returns deleted ids/counts, skipped ids, orphan candidates, and warnings for full CFF cleanup.
- `DELETE /scenarios/:scenarioId/met-records/:recordId` must guard references before hard delete; if a saved setup, Fire Order, Firing Sheet, or other Met record still references it, return `409 MET_RECORD_IN_USE` with `referencedBy`.
- EOM cancel response ต้องส่ง `deletedRoundIds`, remaining EOM contexts, status ที่คืน และ `worksheetSyncRequired: true`; worksheet ใช้ sync/rebuild path เดิมโดยไม่ลบ sheet.

## Analyst Checklist

- Identify delete path used: round delete, Fire Order cancel, setup unlink, CFF delete, or direct met delete.
- Compare canonical rows (`MissionRound`) against snapshots (`FiringSheet.cellValues`).
- Check FP owner from `MissionFiringPointSetup` before judging a sheet stale.
- Verify whether stale worksheet evidence came from M17 overlay or Special Correction snapshot.
- Check met/special owner metadata before deletion.
- Treat large Met payload as storage pressure, not automatically stale data.

## Change Discipline

- Every cleanup behavior change must update this file and `TC/wiki/Agentic/cleardata.md`.
- If behavior touches mission lifecycle, also update `FireMissionProcessing.md` and its mirror.
- If behavior touches worksheet rebuild/delete, also update `firingsheet.md` and its mirror.
- If behavior touches Met/Special artifacts, also update `metsection.md` and its mirror.
# Entity history retention (2026-11-15)

`EntityHistoryEvent` intentionally has no foreign key to Unit, FP, Observer, Position, or FireMission. Deleting those records must not erase operational provenance. Compact label/id snapshots remain readable and the events are deleted only by the owning Scenario cascade. Creation events are excluded and removed as non-operational history; exit, reassignment, and cancellation remain retained even when hidden by ENTITY. Indexed subject queries and cursor paging (20 rows per UI request) bound read cost.

## Gun Evidence Dispatch Cleanup

- `MissionRoundGunDispatch` เป็น versioned snapshot ของ `MissionRound + firingUnitId + firingPointId`; ลบ MissionRound/CFF แล้ว cascade dispatch ผ่าน round owner.
- Exact-context Fire Order cancel ต้องลบ dispatch เฉพาะ `missionId + firingUnitId + firingPointId` แม้ mission ยังเก็บ rounds ไว้ให้ context อื่น และต้องคืน ids/count ใน cleanup response.
- การลบ Firing Sheet อย่างเดียวใช้ `ON DELETE SET NULL` เพื่อคง operational dispatch snapshot; ห้ามทำให้หลักฐานที่ Gun ได้รับแล้วหายโดยไม่มีการยกเลิก Fire Order.

## Exact-context Lifecycle Cleanup (2026-11-26)

- Normal Fire Order cancel ใช้ `missionId + firingUnitId + firingPointId` และลบเฉพาะ setup, sheet, commands, dispatches, FIRE events, operational alerts/acknowledgements และ derived artifacts ของ context นั้น. ห้ามใช้ FP อย่างเดียวเมื่อ FP เดียวมีหลาย Unit.
- ถ้ายังมี issued context อื่น ให้คง CFF, rounds/sheets/commands/events ของ context อื่นและคำนวณ mission status จาก contexts ที่เหลือ. ยกเลิก context สุดท้ายจึงคืน mission lifecycle ตามกฎ cancel เดิม; full CFF delete ยังเป็นคนละ operation.
- EOM cancel ปกติลบเฉพาะ exact Unit+FP EOM row และไม่ rewind evidence/FIRE ก่อนหน้า; Mass Fire EOM/cancel ต้องจัดการ canonical member contexts ทั้งกลุ่มแบบ atomic.
- Mass Fire group cancel เป็น destructive Firing Sheet delete ที่ผู้ใช้ต้องยืนยันก่อน: ลบ sheet ทั้ง 3 role (`LEFT`, `RIGHT`, `HIGHER`) และลบ Record-of-Fire `MissionRound`, `MissionFireEvent`, Gun dispatch/command และ operational alert ที่ match exact Unit+FP ของสมาชิกสองฝั่ง. ต้องเลือกรวม legacy record round ที่ไม่มี `massFireGroupId` ด้วย exact context แต่คง observation-only round กับ CFF ไว้ และห้ามแตะ context อื่น, Target, Unit, FP, correction/MET ต้นทาง หรือ audit log.
- Response ต้องคืน `deletedFiringSheetIds`, `deletedRoundIds`, `deletedFireEventIds`, `deletedCounts` และ `worksheetSyncRequired`; หลัง commit ต้อง emit Firing Sheet/round/group invalidation เพื่อให้ทุก surface ปิดข้อมูลที่ถูกลบและ refresh โดยไม่ค้าง stale record.
- Legacy record ที่ owner/context ไม่ครบต้องรายงาน orphan/warning และ fail closed; ห้าม cleanup ด้วย newest/active UI fallback. ใช้ audit read-only ก่อน repair: `cd backend && npm run db:audit-mission-flow -- --scenario=<scenarioId> --strict`.

## ADMIN Scenario Target Clear (2026-11-30)

- `POST /scenarios/:scenarioId/targets/clear` เป็น destructive operation ระดับ Scenario สำหรับ `ADMIN` เท่านั้น และต้องพิมพ์ชื่อ Scenario ตรงกันก่อนเริ่ม transaction. Operation นี้ต่างจาก CFF delete และ Fire Order cancel ปกติ.
- ลบเฉพาะ target-owned operational data: `FireMission/CFF`, logical TGT, manual `Position` ชนิด `TARGET/TGT` และ child artifacts ที่ cascade จาก mission เช่น setup, execution, rounds, Firing Sheet, Gunline command/evidence, FIRE/EOM และ operational alert ของ mission นั้น.
- คง `FiringUnit`, `FiringPoint`, `Observer`, `FireStation/FDC`, hierarchy/owner mapping, `MetMessage`, Safety config/execution, Audit Log, Unit/Entity history และ reusable records ที่ไม่ยืนยัน target owner.
- `RegistrationCorrection` ที่อ้าง mission ซึ่งกำลังถูกลบต้อง freeze `sourceSnapshot` ก่อน แล้วเปลี่ยน FK เป็น `NULL`; snapshot ต้องมี mission identity, correction data, computation snapshot/source cells, Firing Sheet cells, exact Unit/FP, setup และ execution. ห้ามลบตัวแก้จาก Precision Registration.
- `MetCorrectionRecord` ลบได้เฉพาะ record ที่ `computeMeta.cleanupOwner.missionId` หรือ `computeMeta.specialCorrection.missionId` ตรงกับ mission ที่เคลีย. Shared/raw/ownerless หรือ ownership ไม่ชัดต้องคงไว้และบันทึก warning ใน Audit Log.
- Persisted FDO workspace ล้างเฉพาะ `missionId` และ `targetPositionId`; ต้องรักษา Unit, active FP, FDC, side mode, hidden panels และ layout state. reset `cffCounter=0` และ `missionCounter=1000` เพื่อให้รายการใหม่เริ่ม CFF#1/Target prefix 1000.
- Transaction ต้อง atomic; failure ต้อง rollback ทั้งหมด. หลัง commit จึง emit `targets:cleared`, per-record `met:record:deleted`, empty `gunline:commands:updated` และ `chart:update` เพื่อป้องกัน stale state ทุก client.
