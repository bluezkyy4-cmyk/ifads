# AN/TPQ-36 Adjust Fire Mode Rule

## Trigger

Read this file first when work touches:
- `PRIMARY COMPUTATION` DDL `เลือกวิธีปรับการยิง` option `AN/TPQ-36`
- Modal `บันทึกผลการยิง` for radar/observed burst-grid entry
- Backend APIs/services that derive reverse correction from burst grid to target by GTL
- Chart Preview TPQ burst plotting or target-to-burst relation line
- `MissionRound.corrections.adjustSource = "AN_TPQ_36"`

## Doctrine References

- Radar observed burst location / mean burst location: `TC/wiki/TC-3-09.81/ch10-registration.md`
- Fire mission processing and adjustment lifecycle: `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md`
- Fire mission messages and EOM status discipline: `TC/wiki/TC-3-09.81/ch05-fire-mission-messages.md`
- Rounding: `ROUNDING_RULE.md` / `TC/wiki/Agentic/rounding-rule.md`

## Operating Rule

- `AN/TPQ-36` is an Adjust Fire method, not a Primary Correction selector and not Special Correction.
- Selecting `AN/TPQ-36` persists `adjustFireMethod = "an-tpq-36"` through setup/computedData/snapshot like M17 and Precision Registration.
- `AN/TPQ-36` does not show `Lazy Z`.
- Primary firing data stays on the normal Primary Computation path. Do not apply the M17 direct CHT rule to this mode.
- The TPQ record modal input shown to the user is the burst/grid location detected by radar/observer: `E` and `N` only.
- Existing saved `ALT` may remain in JSON/projection for backward compatibility, but the compact TPQ modal does not expose `ALT` for editing.
- TPQ record type control must expose `ปรับการยิง`, `ยิงหาผล`, `ยิงซ้ำ`, and `จบภารกิจ` as direct buttons; `ปรับการยิง` and `ยิงหาผล` are plottable burst-grid rows.
- Correction is reverse-derived from burst grid back to target using GTL:
  - burst left of GTL -> correction `ขวา`
  - burst right of GTL -> correction `ซ้าย`
  - burst beyond/over target along GTL -> correction `ลด`
  - burst short/behind target along GTL -> correction `เพิ่ม`
- Computed correction remains in projection/save payload for downstream chart/round behavior, but the compact TPQ record modal does not render correction columns (`ทางทิศ`, `ทางระยะ`, `สกต.`).
- Repository grid coordinates represent 10-meter grid units for range math. Target/burst delta must be converted by `delta x 10m`.
- Missing target grid, active FP/firing point, or GTL geometry must produce warnings and block save for plottable TPQ rows. Never guess tactical geometry.
- `ยิงซ้ำ` and `จบภารกิจ` are lifecycle rows. They may be saved in `MissionRound`, but must not create TPQ burst points on Chart Preview.
- A saved TPQ correction with `ammo.count=N` stays one `MissionRound`/Firing Sheet row with one shared `shotSpan`; Gun performs separate READY/FIRE for every actual shot while each shot keeps a separate observation-only record.
- Saving a `จบภารกิจ` row from the table or footer must set mission status to `END_OF_MISSION`.

## Backend Contract

- Service owner: `backend/src/services/tpq36AdjustFiring.js`
- API:
  - `GET /api/missions/:id/tpq36-adjust-firing` returns saved TPQ projection.
  - `POST /api/missions/:id/tpq36-adjust-firing/preview` accepts `{ draftRows }` and returns the same projection shape without persistence.
- Use existing `MissionRound`; do not add an AN/TPQ-36-specific table. Shared Record ownership uses `MissionRound.firingPointId + firingUnitId`.
- TPQ projection/save requires the selected exact `firingPointId + firingUnitId`; a new pair starts its own record/FIRE gate sequence and returning to the pair restores its prior rows.
- Saved row payload must persist through existing `/api/missions/:id/rounds`.
- Store TPQ metadata in JSON:
  - `corrections.adjustSource = "AN_TPQ_36"`
  - `corrections.burstGrid = { easting, northing, display }`
  - optional `corrections.burstAltitude`
  - `corrections.gtlDirection`
  - `corrections.tpq36.alongMeters`
  - `corrections.tpq36.rightMeters`
  - `computed.adjustSource = "AN_TPQ_36"`
- Use existing socket events only: `round:added`, `round:deleted`, `mission:status`.
- EOM must save canonical `corrections.fireType = "จบภารกิจ"` and set mission status `END_OF_MISSION`.

## Frontend Contract

- `PRIMARY COMPUTATION` DDL option label is exactly `AN/TPQ-36`.
- Hub `บันทึกผลการยิง` must open TPQ modal when active method is `an-tpq-36`.
- Frontend method recognition must use the shared Adjust Fire resolver and accept canonical `an-tpq-36` plus legacy aliases `AN/TPQ-36`, `AN_TPQ_36`, `AN-TPQ-36`, `antpq`, and `tpq36`.
- Resolver precedence is active pair Fire Order, active pair setup, mission setup list, mission `fireOrder`, mission `computedData`, then `cff.adjustFireMethod`. Text fallback to TPQ is allowed only for `ADJUST FIRE` missions whose text fields clearly contain `AN/TPQ` or `ANTPQ`.
- Legacy Adjust Fire modal and M17 modal remain separate.
- TPQ modal sends unsaved rows to preview endpoint while the user edits.
- TPQ modal should stay compact: do not show the CFF target/FP/GTL/RG summary block in the record surface unless requested. The backend projection target remains the reverse-correction reference.
- TPQ modal record surface shows coordinate input/display as two fields, `E | N`; do not show `ALT` or computed correction columns in this modal.
- Mobile browser TPQ modal uses only two compact blocks: `Block 1 Record` and `Block 2 Input`. `Block 1` is a vertical record list. `Block 2` has an upper line for `ประเภท` and stepper-only `จำนวนนัด`, a lower line for numeric `E | N` coordinate input, an upper footer `แก้ไข / บันทึก / ยกเลิก`, and a full-width footer button `บันทึกผลการยิง`.
- Saved and draft rows render from the backend projection shape.
- Chart Preview plots TPQ burst points using actual burst grid coordinates and draws target-to-burst relation line.
- `AN/TPQ-36` Chart Preview remains in normal Chart mode; do not show the M17 `Chart / M17` toggle for TPQ.
- TPQ UI must show warnings when geometry is incomplete and avoid saving plottable rows without computed correction.

## QA Checklist

- Selecting `AN/TPQ-36` persists `adjustFireMethod = "an-tpq-36"`.
- `Lazy Z` is hidden for TPQ.
- Primary firing data follows normal path, not M17 direct CHT.
- TPQ modal opens from Hub/target record actions.
- AA1023 and other persisted TPQ CFFs resolve to `AN/TPQ-36` from setup/fire-order/computed/CFF data before any text fallback.
- Draft row preview computes direction/range correction without persistence.
- Saved row creates `MissionRound` with `adjustSource = "AN_TPQ_36"`.
- Saved/draft TPQ burst points plot on Chart Preview; lifecycle rows do not.
- `ยิงหาผล` rows with burst grid plot and compute like `ปรับการยิง`.
- `จบภารกิจ` saves canonical EOM and does not create a burst point.
- Frontend build passes.
