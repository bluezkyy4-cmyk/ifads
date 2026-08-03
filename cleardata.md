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
| `MissionRound` | canonical Record of Fire row | Deleting a round removes the canonical row only |
| `FiringSheet.cellValues` | worksheet snapshot | Can retain deleted firing results until sheet is rebuilt or deleted |
| `MissionFiringPointSetup` | owner pair `missionId + firingPointId` | Active-FP workflow and cleanup must key from this pair |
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
- Fire Order cancel may delete `MissionRound` rows only when the cancelled Fire Order is the last issued Fire Order for that mission; if another FP Fire Order remains, skip round deletion and warn because `MissionRound` has no per-FP owner field.
- Do not treat round delete as worksheet cleanup. If a record row must disappear from saved worksheet, rebuild or delete the affected `FiringSheet` explicitly.
- Do not delete `MetMessage` or `RegistrationCorrection` as part of CFF/Fire Order cleanup.
- Do not auto-delete ownerless/shared Met/Special records without surfacing warnings; unclear ownership is a data-quality issue first.
- Any future automated cleanup must return counts and skipped ids for `FiringSheet`, `MissionRound`, `MissionFiringPointSetup`, `MetCorrectionRecord`, and protected records.

## Runtime Binding Rules

- Existing action buttons are the binding surface; do not add duplicate cleanup buttons for v1.
- `DELETE /missions/rounds/:roundId` returns `worksheetSyncRequired: true`; frontend must reload mission/sheets and trigger normal worksheet rebuild from the existing worksheet builder.
- Round delete rebuilds normal Fire Order worksheet snapshots only; Special/M17 snapshot sheets must not be silently overwritten unless their own workflow asks for it.
- `DELETE /missions/:id/fire-order` returns deleted ids/counts, `deletedRoundIds`, skipped ids, orphan candidates, warnings, and `worksheetSyncRequired` when round cleanup also occurred.
- Fire Order cancel deletes `MissionRound` rows only when no issued Fire Order remains for the mission; if another FP still owns an issued Fire Order, it keeps rounds and reports the skip in `warnings`.
- `DELETE /missions/:id` returns deleted ids/counts, skipped ids, orphan candidates, and warnings for full CFF cleanup.
- `DELETE /scenarios/:scenarioId/met-records/:recordId` must guard references before hard delete; if a saved setup, Fire Order, Firing Sheet, or other Met record still references it, return `409 MET_RECORD_IN_USE` with `referencedBy`.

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
