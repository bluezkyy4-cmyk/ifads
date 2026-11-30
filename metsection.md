# metsection.md - Met Section Standing Rule

## Purpose

เอกสารนี้เป็น root standing rule สำหรับงานที่เกี่ยวกับ `Met Section` หรือปุ่ม `Met Correction` ของโปรแกรม FDC รวมถึงการรับ/ตรวจ `Met Message`, การคำนวณ `Concurrent Met`, `Subsequent Met`, `Met + VE`, `Eight-Direction Met`, DA Form 4200, `MetCorrectionRecord`, dropdown ตัวแก้, worksheet, และ evidence ที่เกี่ยวข้อง

เมื่อแก้ UI, schema, API, computation, worksheet, record naming, cleanup, หรือ workflow ที่เกี่ยวกับ Met Section ให้อ่านไฟล์นี้ก่อน แล้วอ่านร่วมกับ:

- `TC/wiki/TC-3-09.81/ch11-meteorological-techniques.md`
- `TC/wiki/TC-3-09.81/ch07-firing-tables.md`
- `TC/wiki/TC-3-09.81/ch10-registration.md`
- `TC/wiki/TC-3-09.81/ch10-ucaret-label.md`
- `TC/wiki/TC-3-09.81/ch18-special-correction.md` ถ้างานแตะ Special Correction
- `DTG.md` ถ้างานแตะวันที่/เวลาของ record หรือ dropdown
- `CorrectionChoice.md` ถ้างานแตะช่องเลือก L/R, H/T, D/I, หรือ signs ใน DA Form 4200
- `FireMissionProcessing.md` ถ้างานแตะ cleanup, CFF lifecycle, Hub/Classic state, หรือ Primary Computation
- `ROUNDING_RULE.md` เมื่อมีการปัดค่าทาง FDC

ทุกการประเมินต้องยึด Five Requirements for Accurate Predicted Fire โดยเฉพาะข้อ 4 **Accurate meteorological information** และข้อ 5 **Accurate computational procedures**.

## Doctrine References

- `TC/wiki/TC-3-09.81/ch01-gunnery-problem.md` - Met Correction เป็นขั้นที่ 4 ของ gunnery problem และเป็น requirement ที่ 4
- `TC/wiki/TC-3-09.81/ch07-firing-tables.md` - standard conditions, Table A/B/C/D/E/F/H/I/J roles
- `TC/wiki/TC-3-09.81/ch10-registration.md` - SHD/DHD, total corrections, registration decision, transfer limits, eight-direction met context
- `TC/wiki/TC-3-09.81/ch10-ucaret-label.md` - UCARET naming, Concurrent worksheet display name, `correctionIdentity`
- `TC/wiki/TC-3-09.81/ch11-meteorological-techniques.md` - primary source for met message, concurrent met, subsequent met, Met+VE
- `TC/wiki/TC-3-09.81/ch17-digital-fire-control.md` - digital met flow from met section to FDC systems
- `TC/wiki/TC-3-09.81/ch18-special-correction.md` - saved Concurrent record as common POS source for Special Correction
- `TC/wiki/FM 6-40/ch03-preparation-of-fire.md` - historical weather correction and VE-transfer context

## Session Recording Rule

สำหรับงาน Met Section session นี้ ให้บันทึก decision, rule, หรือ constraint ใหม่ลง `metsection.md` เสมอ แล้ว sync สรุปไป `TC/wiki/Agentic/metsection.md` และ prepend entry ใน `TC/wiki/log.md`. ถ้าข้อความเป็น doctrine ต้อง cite chapter/source ตามรายการข้างบน.

## Trigger Scope

อ่านไฟล์นี้ก่อนเมื่อ task แตะเรื่องต่อไปนี้:

- ปุ่ม `Met Correction`, `Met Section`, Met card/panel, DA Form 4200, หรือ worksheet cell mapping
- `MetMessage` input, parsing, validation, checking, source provenance, age/validity warning
- `Concurrent Met`, `Subsequent Met`, `Met to Target`, `Met + VE`, `Eight-Direction Met`
- `MetCorrectionRecord` create/update/delete, saved record list, dropdown label, restore, stale state
- `POS DF CORR`, `POS VE`, `POS FUZE CORR`, `MET RG CORR`, `MET DF CORR`, `MET FUZE CORR`, `TOTAL CORR`
- wind component signs, L/R choices, H/T range wind, D/I variations, density/temperature signs
- integration with Registration, Fire Mission Processing, Primary Computation, Special Correction, or Firing Sheet

## Core Doctrine Synthesis

### Standard vs Actual Conditions

TFT firing data assumes standard conditions: 100% air temperature, 100% air density, no wind, no earth rotation, gun/target/MDP at same altitude, standard weapon/projectile/fuze, propellant temperature 70°F, firing table muzzle velocity, level trunnions, precision settings, and no drift. Met Section computes corrections from these standard assumptions to actual conditions.

### Met Corrections and Position Constants

Met corrections are measurable nonstandard effects:

- Weather: wind, air temperature, air density
- Material/state: MVV, propellant temperature, projectile square weight
- Computational/environmental: earth rotation, vertical interval/CAS, drift

Position constants are small or hard-to-measure residuals isolated from registration:

- `POS DF CORR`
- `POS VE`
- `POS FUZE CORR`

Primary relationship from TC 3-09.81 Ch.11:

```text
TOTAL CORR = MET CORR + POS CONSTANTS
POS CONSTANTS = TOTAL CORR - MET CORR
NEW TOTAL CORR = NEW MET CORR + POS CONSTANTS
```

Concurrent Met isolates position constants from a registration. Subsequent Met keeps those constants and recomputes total corrections from the latest met data.

## Met Message Rules

### Computer Met Message

Use the computer met message as the FDC source. Ballistic met message is no longer the field artillery default; when ballistic values are required, derive them from the computer met message per TC 3-09.81 Ch.11.

Introduction data includes identification, octant/location, date, GMT time, duration, station height, and MDP pressure. Body zone lines use two eight-character groups:

```text
ZZdddFFF TTTTPPPP
```

Field meaning:

| Field | Meaning |
|---|---|
| `ZZ` | zone number |
| `ddd` | wind direction in tens of mils true azimuth |
| `FFF` | wind speed in knots |
| `TTTT` | air temperature in 0.1 Kelvin |
| `PPPP` | air pressure in millibars |

### Checking Procedures

Met input must support line-to-line checking:

- Wind direction change over 1,000 mils is suspect, especially with wind speed <= 10 knots
- Wind speed change over 10 knots is suspect
- Temperature change over 20 K is suspect
- Pressure should decrease with altitude; pressure increase is an error indicator

Met validity must be surfaced when conditions change:

- First occupation of firing position
- Movement over 4 km in the same target area
- Direction of fire changes over 800 mils from the prior target
- Significant weather change, storm front, or temperature swing
- Dawn/dusk transition periods
- General refresh target: every 2-4 hours; battalion FDC may provide updates every 30 minutes

Raw `MetMessage` records are source data and must not be deleted by CFF delete, Fire Order cancel, or derived correction cleanup.

Saved `MetCorrectionRecord` delete must guard references before hard delete. If a Fire Order snapshot, mission computed data, `MissionFiringPointSetup`, Firing Sheet, or another Met record still references the record id, the API must return `409 MET_RECORD_IN_USE` with `referencedBy`; v1 has no force delete.

## Computation Flow

### Line Number and Ballistic Conversion

Met Section must derive the correct line number before extracting met values:

- Table A: adjusted QE to ballistic met line for Concurrent Met; preferred where applicable
- Table B: chart range plus VI for complementary range and line number, especially Subsequent Met
- MET+VE: derive the line number from `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE`. Table K lookup uses the selected worksheet curve and linear interpolation by `CHT RG`; Table B lookup uses ceiling, meaning choose the first row where `HEIGHT_TRAJECTORY_BASE_M >= Table K height`. New MET+VE computation must not silently use hidden default line `03`; missing Table B/K, out-of-range CHT RG, or missing Table B ceiling row must stop compute with a clear error.

Computer met to ballistic values:

```text
Air Temp % of Std = (CM Air Temp / Std Air Temp @ ballistic line) * 100

Air Density % of Std =
  ((CM Air Pressure * 0.34836764) / CM Air Temp)
  / Std Air Density @ ballistic line * 100

Weighted AD % = Air Density % * Density Weighting Factor
```

The conversion factor `0.34836764`, standard temperature/density by ballistic line, and density weighting factors come from TC 3-09.81 Ch.11.

### DA Form 4200 Computation Path

Met Section computation must preserve the DA Form 4200 evidence path:

1. Known data from registration or target: charge, chart range, battery/target altitudes, direction of fire, total corrections, projectile weight, MVV, propellant temperature
2. Met line number from Table A/B
3. Computer met conversion to AT% and AD%
4. `delta h = BTRY ALT - MDP ALT`
5. Chart direction of wind:

```text
CHART DIR OF WIND = DIR OF WIND - DIR OF FIRE
if negative, add 6400
```

6. Table B complementary range and entry range
7. Table C wind components; multiply per-knot components by wind speed
8. Table D correction to AT% and AD% for `delta h`
9. Table E propellant temperature change to MV
10. Table F range, drift, crosswind, MV, range-wind, AT, AD, and projectile-weight unit corrections
11. Table H/I earth rotation corrections
12. Table J fuze correction when time fuze computation applies

For DA4200 `MET FUZE CORRECTION`, Table J CSV header order is authoritative and value columns must not be swapped. Columns 6-7 are Air Density decrease/increase, and columns 8-9 are Air Temperature decrease/increase. Stored fields resolve as:

- `AIR DENSITY` Decrease/Increase unit correction from columns 6-7
- `AIR TEMP` Decrease/Increase unit correction from columns 8-9

For DA4200 Cell 245 Table J entry, keep the visible `ADJ TI` as one decimal, but use a floor-only integer entry for the fuze correction table. Example: `FS@ADJ EL(363) = 25.8(25)`. This is a local Table J entry rule: `25.9 -> 25`, `26.1 -> 26`, and `26.5 -> 26`; do not apply normal FDC rounding or interpolation from the decimal value. MET FUZE CORRECTION product cells display three decimal places.

For DA4200 Cell 89 `ENTRY RG`, display the raw worksheet range and the table entry together, for example `6870(6900)`. The raw value remains `Cell 85 + Cell 87` for evidence, while the value in parentheses is `roundHalfToEvenStep(raw, 100)` and is the only range used for downstream Table F and Table I lookup from Entry RG.

### Direction and Sign Discipline

- Crosswind, drift, rotation, and met deflection must keep L/R direction separate from numeric value.
- Range wind must keep H/T direction separate from numeric value.
- Variations from standard must keep D/I direction separate from numeric value.
- If rendered in a worksheet, follow `CorrectionChoice.md`: label-only cells such as `DRIFT CORR`, `CROSS WIND CORR`, `MET DEFL CORR`, and `ROTATION CORR` carry no filled value; value appears in the adjacent choice cell.

## Workflow Rules

Saved MET worksheet records in the MET workspace are displayed newest first, but their `#1`, `#2`, `#3` sequence remains creation order within each mode. Every worksheet record row must show `CHG` beside source/provenance text for CONC, MET+VE, and SUB. Saved worksheet records open through the same Correction Detail modal layout and `MetCorrectionDetail` renderer used by the Correction detail button. MET Correction Detail / DA4200 sheet headers expose a `CELL NO` toggle; default is hidden/off, and the toggle controls only cell-number badge visibility without changing calculation, cell mapping, save payload, or source evidence. A successful `Compute`/save from the MET modal must immediately open the worksheet detail of the record just created. Closing the sheet modal returns to the current MET record list/filter; do not replace the right-side record browser with an inline sheet view or a separate MET-styled sheet wrapper.

MET workspace presentation should stay compact: no `MET INDEX` header in the left mode index, no per-mode record-list headers such as `CONCURRENT MET` or `RECORDS n`, and no duplicate record header inside the Correction Detail sheet. Row hover effects in MET workspace must be bright enough to make the hovered record obvious against the dark grid. The selected mode is shown by an underline toggle with the existing mode color and a small rightward active transition. CONC uses the lime mode color and SUB/SUBS uses the sky mode color, including the `CONC MET / SUBS MET` detail toggle. MET sheet modal titles include the mode and DTG, for example `CORRECTION DETAIL — MET TO TARGET : SUBS MET 1018090669`.

MET MESSAGE index records render as single-line rows, newest first. The MET MESSAGE workspace must not show a duplicate header block such as `MET MESSAGE INDEX` or `DA FORM 3677` above the split panels. The workspace splits the main area 70/30: the left 70% is the single-line record list with comment/edit/delete controls, and the right 30% is the selected `COMPUTER MET MESSAGE` detail. In the Computer Met Message detail, avoid duplicate explanations under group labels; show only the group label and packed value with contrasting colors.

### Concurrent Met

Concurrent Met uses registration DHD/SHD and the current met message to isolate position constants:

```text
POS DF CORR = TOT DF CORR - MET DF CORR
DeltaV RG CORR = TOT RG CORR - MET RG CORR
VE = DeltaV - change to MV for prop temp
POS VE = VE - MVV
POS FUZE CORR = TOT FUZE CORR - MET FUZE CORR
```

Rules:

- `Compute` creates a new standard `MetCorrectionRecord` for each Concurrent run; do not overwrite a prior standard record just because labels match.
- Save `correctionIdentity.displayName` at compute/save time after POS output exists.
- Exported `concurrentMetValues.posFuzeCorr` must come from DA4200 Cell 307 `POS FUZE CORRECTION`; do not export stale backend/result POS fuze values when Cell 307 differs.
- Concurrent UCARET `RG/EL/TI` must come from the source registration DHD, not from corrected entry range/elevation produced inside the met computation.
- Registration/Lazy Z corrections must carry `siteData.cas` with the saved correction. Concurrent and downstream DA4200 Cell 85 use this carried CAS as the Registration source before falling back to mission `computedData`.
- MET+VE/Subsequent worksheets compute live CAS from `VI`, worksheet range, and Table G `CSF+/CSF-` when the selected CFF/target does not carry `siteData.cas`; precedence is carried CAS, computed live CAS, then Registration fallback.
- Concurrent worksheet short display name uses:

```text
CONC #x [Fire Unit] / CHG [N] [DDTTTTMMYY]
```

Date/time uses the record `savedAt` time per `DTG.md`; no `DTG` prefix in UI.

### Subsequent Met

Subsequent Met recomputes total corrections using a new met message and existing position constants:

```text
NEW TOTAL CORR = NEW MET CORR + POS CONSTANTS
```

Rules:

- POS constants remain the source of truth from the selected saved Concurrent record or equivalent source.
- Subsequent calculations must preserve source provenance: source met message, source concurrent/position constants, firing unit, charge, and saved time.
- Subsequent Met selector row must expose `CONCURRENT MET`, `PROP TEMP`, `GAUGE POINT CFF`, `FP`, and `MET MESSAGE` together. `PROP TEMP` sits directly to the right of the Concurrent Met dropdown and drives the Table E propellant temperature input. Calculation output stays hidden until source Concurrent record, Gauge Point CFF, and FP are selected. Gauge Point range must be computed from selected `FP -> Gauge Point`; saved CHT RG is fallback only when geometry is unavailable.
- In DA4200 `COMPUTATION OF VE (SUBSEQUENT MET)`, Cell 230 `TOTAL RG CORR` uses `abs(Cell 226) x abs(Cell 228)` and takes the sign from Cell 228 filled value.
- Synthetic correction selections such as `Met To Target` and `Met + VE` must persist across pending/compute/reload state.

### Met to Target

Met to Target uses the actual target range and direction as the basis instead of registration range. Use it to reduce interpolation error for a specific target when position constants are available.

In the Hub `CORRECTION` panel, `Met To Target` uses an existing saved Concurrent Met record as `POS CORR`, then applies a newly selected raw `Met Message` for the Subsequent calculation. The pending workflow must show `POS CORR` and `Met Message` only; it must not compute a fresh Concurrent Met from a `CONC MET` message inside the Correction panel. `POS CORR` and `Met Message` selectors must use comment-aware DDL rows: main value on the left, comment box value on the far right in light gray. `POS CORR` uses `computeMeta.comment`; `Met Message` uses `metData.comment`. The `POS CORR` main value displays saved Concurrent records as `CONC#x`, `DF`, `VE`, and `FZ`; numeric parts must use a contrasting color:

```text
CONC#1 | DF R 8.9 | VE -33.2 | FZ +0.1
```

Deleting a selected `Met To Target` record from the `CORRECTION` panel deletes only the Subsequent/Met-to-target record. The saved `POS CORR` source remains because it may be reused.

### Met + VE

Met + VE integrates measured velocity error from radar, chronograph, registration, or trusted MV source:

```text
DeltaV total = VE + change to MV for prop temp
POS VE = VE - MVV
TOTAL RG CORR = MET RG CORR + DeltaV RG CORR
```

When a new VE is selected, recompute dependent total range, fuze, deflection, elevation, and QE outputs from the selected met and firing condition.

For new MET + VE worksheets, the selector row must expose `FIRING UNIT`, `FP`, `TGT LIST`, and `MET MESSAGE`. `TGT LIST` is the CFF target list used as the target source. The worksheet range basis is `selected FP -> selected TGT`; this range feeds DA4200 Cell `3`, Cell `87`, and downstream Cell `89 ENTRY RG`. Saved CHT RG may be used only as a fallback for incomplete legacy geometry or old saved records, not as the default path for new computation.

MET+VE line number selection is not `LINE NO 03` by default. Use the worksheet `CHT RG` to open Table K for the selected curve, interpolate `HEIGHT_TRAJECTORY_BASE_M`, then open Table B and take the ceiling `MET_LINE`. Save the evidence in `computeMeta.metLineNumber`, `computeMeta.metLineSource = "tableK-tableB"`, and `computeMeta.metLineLookup`; `metData._metLineNumber` must match the selected line.

Program met extraction must normalize Computer Met air temperature globally before sending `airTempPercent` into DA4200 compute. Stored raw `temperature >= 1000` is Kelvin x10 (for example `2960` = 296.0 K); stored raw `100-999` is Kelvin (for example `296` = 296 K). Therefore `296` is about `103%` of standard, not `10%`. Save the raw value, normalized percent, and normalization source in compute evidence so stale snapshots caused by the old Kelvin/x10 assumption can be detected and marked `NEED COMPUTE`.

Special Correction `MET + VE` may use `/compute/concurrent-met` only to seed DA4200 evidence, but final Fire Data must come from the DA4200 cell path. `TOT RG CORR` is DA4200 Cell `237`, `ENTRY RG = CHT RG + round(Cell 237, nearest 10m)`, `ELEV = Table F @ ENTRY RG`, and `QE = ELEV + SI` rounded to the display rule. `TOT DF CORR` is DA4200 Cell `113`, and `TOT FZ CORR` is Cell `314`. Do not use `/compute/concurrent-met` Step 9/Step 10 as the final firing source for Special Correction MET+VE, and never save `TOTAL RG CORR = 0` as a fallback when Cell `237` is missing.

### Eight-Direction Met

Eight-Direction Met precomputes met corrections for directions 0, 800, 1600, 2400, 3200, 4000, 4800, and 5600 mils. Use it when broad azimuth transfer is required, including registration-to-the-rear or all-around correction coverage. It must be regenerated when a new met message is selected or validity expires.

## Program Rules

### Record Ownership and Cleanup

- `MetMessage` is raw source data and is preserved during Fire Order cancel and CFF delete.
- `MetCorrectionRecord` is derived evidence. Cleanup may remove mission/CFF-owned derived Concurrent/Subsequent/Met+VE/Special Correction records, but must not remove unrelated records or source met messages.
- Saved MET worksheet records may carry an operator memory comment in `computeMeta.comment`; Met Message records may carry the same reminder in `metData.comment`. These inline comments are editable from the MET record browser and must not affect worksheet calculations, source provenance, cleanup, or correction identity. Any Met Message DDL must keep the selected value as the raw message id while showing the `metData.comment` text as light-gray secondary text for each record.
- Saved MET worksheet display sequence is per mode and creation-order based: the oldest saved record in a mode is `#1`, then `#2`, etc. Registration sequence remains source detail only, displayed with a `REG` prefix and without a bare `#` that can be confused with the MET record name.
- All MET selectors, including the Subsequent Met Concurrent-source dropdown, must use the same creation-order sequence as the MET record browser.
- Standard `Concurrent`, `Subsequent`, and `Met + VE` Compute creates new saved records. Special Correction snapshots are no longer upsert-by-label `MetCorrectionRecord` batches; new work must use the dedicated `tb_spc_*` batch/application tables, with legacy special met records kept only for fallback/backfill.
- Records must carry enough ownership metadata to clean up safely: scenario, mission/CFF when applicable, firing point/unit, mode, source met message, source registration/concurrent id, saved time, and correction identity.

### Special Correction Integration

- Hub Special Correction has a correction-source selector: `NO CORR`, `REG CORR`, and `MET CORR`.
- `NO CORR` applies no Registration/Met range or fuze correction, but it still applies standard Table F drift to deflection. For each gun: `TOT DF CORR = DFT`, `DF TO FIRE = CHT DF + DFT`; final data is built from that gun's chart direction/range, site, Table F, and firing geometry. This follows the standard initial fire-command use of chart deflection plus drift in TC 3-09.81 Ch.12 Table 12-10; `NO CORR` means no REG/MET source, not “omit drift.”
- `REG CORR` applies the selected Precision Registration factors `RK/TK/DK` to each gun's chart data. Range evidence is `ENTRY RG = round(CHT RG x RK, nearest 10m)` and `TOT RG CORR = ENTRY RG - CHT RG`; `ENTRY RG` is the firing range source, while `TOT RG CORR` is only an audit delta and must not be presented as the primary range source in Mission/Setup. The Mission/Setup UI labels the range tile simply `ENTRY RG` and does not show the per-gun formula/audit line. Deflection correction is split as `DK / DRIFT / TOT DF CORR`, uses `L/left/ซ้าย = +` and `R/right/ขวา = -`, and computes `TOT DF CORR = DRIFT + DK`; `DRIFT` comes from Table F at `ENTRY RG`, and `DK` alone is not the firing deflection correction.
- `MET CORR > MET + VE` computes live from the selected raw Met Message per gun. It uses the Primary Computation firing conditions (`weaponType`, `CHG`, and curve) as the table source, then derives each gun's line from `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE`; missing Table F/B/K/G, out-of-range CHT RG, missing Table B ceiling row, or missing met message line must stop compute with a clear per-gun error. It must not use a hidden default met line.
- `MET CORR > SUBS MET` selects a saved `MetCorrectionRecord.mode = "concurrent"` as the common POS source, plus a raw Met Message for per-gun Subsequent Met.
- Selected Concurrent records immediately expose `POS DF CORR`, `POS VE`, `POS FUZE CORR`, and worksheet evidence; Special Correction must not recompute Concurrent Met internally from a raw Met Message.
- Hub `MET CORR > SUBS MET` presents the POS source as a compact single-line flow: `POS CORR`, `Select POS CORR` DDL, and `Met Worksheet` button on one line; `MET MESSAGE`, `Select Met` DDL, and `Met Message` detail button on one line. Selected source summary text is not repeated outside the DDL.
- The `POS CORR` DDL uses the short saved Concurrent label `CONC#x | DF ... | VE ... | FZ ...`; changing the selected source must update visible POS metrics immediately, and the DDL numeric fields must use contrasting colors where the UI supports custom rendering.
- Per-gun Subsequent in Special Correction uses common POS constants plus each gun's CHT range/direction, MVV, and propellant temperature to produce per-gun total corrections and final firing data. Final `QE` for Special Correction `SUBS MET` is `ELEV + SI` rounded to nearest `1 mil` using Round Half to Even before save/restore display.
- Special Correction `Compute` is always compute-plus-save for both Classic and Hub: after successful compute it writes the dedicated Special Correction tables (`tb_spc_correction_batches`, source detail table, `tb_spc_correction_gun_results`) plus firing sheets, reloads saved batches, and displays final `To Fire` evidence only from the saved batch. Legacy `MetCorrectionRecord.mode startsWith("special-")` is fallback/backfill only. Stale evidence must show `NEED COMPUTE` instead of old `RG/DF/QE` values.
- Hub Special Correction `Apply` activates an already saved dedicated batch matching `missionId + firingPointId + specialMode + sourceKey`; source toggles highlight the applied policy, `tb_spc_correction_applications` is the canonical apply record, and Primary Computation displays per-gun `To Fire DF/QE` from the applied batch. Changing back to a source policy that already has a matching saved batch must restore that batch instead of forcing `NEED COMPUTE`.
- Special Correction per-gun `Fire Data` opens one `MISSION / SETUP · #gun` modal with a header toggle `FIRE DATA / MET WORKSHEET`. `MET WORKSHEET` renders that gun's saved DA4200 evidence for `MET + VE` or `SUBS MET`; it is disabled for `NO CORR` and `REG CORR`. The common Concurrent worksheet for `SUBS MET` remains a separate POS-source worksheet.

### UI and Reactivity

- Met Section inputs must recompute live when upstream values change; follow `TC/wiki/Agentic/schema.md` Frontend SOP for debounce, cascading, and cell glow when implemented in panels.
- Upstream changes such as target altitude, VI, SI, QE, adjusted QE, met line number, met message, propellant temperature, MVV, charge, projectile weight, or selected source record must cascade to dependent outputs.
- Number inputs remain typed-entry only per global frontend SOP.
- DA Form 4200 cells flash via the established green glow after successful compute when shown in the UI.
- MET workspace uses one modal/state flow for Hub and Classic. The left index is `CONC`, `MET+VE`, `SUB`, and `MET MESSAGE`; worksheet modes show saved records on the right, `MET MESSAGE` shows DA Form 3677 records, and `สร้าง Worksheet` opens the calculator for the selected mode directly without a second mode picker.
- Met Message inline entry uses a red `Met Message` button at the bottom of the mode launcher panel. Clicking it must not open a modal; it shows an inline two-panel workspace with `Record` on the left and DA Form 3677 `Input` on the right.
- `Record` and `Input` panel headers must use matching height/padding. The DA Form 3677 modal path keeps a light red Met Message treatment. Form actions use per-panel footers: `COMPUTER MET MESSAGE` footer owns `Copy`, and `LINE DETAIL` footer owns `ล้าง`, `สุ่มค่า`, `บันทึก`; random line detail values are limited to line no `00`-`06`, while copy output uses packed rows `xxxxxx xxxxxx` for A/B, C/D, then lines `00`-`06`.
- In the MET MESSAGE workspace, footers are panel-scoped: the left record-list panel owns `เพิ่ม Met Message`, and the right `COMPUTER MET MESSAGE` detail panel owns `Copy`. The copy action uses the same packed row format as the DA Form 3677 form.
- MET+VE and Subsequent save must not depend on volatile render-only data. DA4200 total-correction reporting must ignore changing timestamp/svg fields in its change signature and treat a null save response as failure, not success. The MET workspace modal must keep the `Compute`/save footer visible inside the bounded panel, record lists must show newest records first, and a successful save must open the newly created worksheet detail so the saved record is immediately visible.
- MET record save payload size: a saved `MetCorrectionRecord` embeds full `computeResult` + `computeMeta`, and for MET+VE/Subsequent the `computeMeta` carries the Lazy Z `diagramSvg` (currently duplicated in `totalCorrections`, `metVeTotals`, and `lazyZSnapshot`). The POST `/scenarios/:id/met-records` body therefore routinely exceeds 50–100kb (measured: subsequent ~110kb, concurrent ~99kb, metVE ~72kb). The backend must NOT use Express's default 100kb body limit; `backend/src/index.js` sets `express.json({ limit: '10mb' })` and `express.urlencoded({ limit: '10mb' })`. A 100kb body limit returns `413 PayloadTooLargeError` with an HTML (non-`.error`) body, which surfaces in the UI only as the generic `บันทึก Met Record ไม่สำเร็จ` toast — diagnose save failures with the network status code, not the toast text.

### Naming and Display

- Correction dropdown labels use `correctionIdentity.displayName` first, then documented fallbacks from `TC/wiki/TC-3-09.81/ch10-ucaret-label.md`.
- Unit token must use `firingUnit.unitName` for new records, not call sign.
- CHG token strips duplicate `CHG` before display.
- DTG display uses `DDTTTTMMYY` from `DTG.md`, based on record `savedAt` for saved correction records.

## See Also

- `TC/wiki/Agentic/metsection.md` - Agentic mirror
- `TC/wiki/Agentic/schema.md` - repository operating schema and frontend SOP
- `TC/wiki/Agentic/correction-choice.md` - correction choice display rule
- `TC/wiki/Agentic/dtg.md` - DTG mirror
- `TC/wiki/Agentic/fire-mission-processing.md` - mission lifecycle and cleanup
- `TC/wiki/TC-3-09.81/ch11-meteorological-techniques.md` - primary met doctrine

## ADMIN Target Clear MET Ownership (2026-11-30)

- Scenario target clear ห้ามลบ `MetMessage` ต้นทางหรือ `MetCorrectionRecord` ที่ reusable/shared/ownerless.
- ลบ derived Met/Special record ได้เฉพาะเมื่อ `computeMeta.cleanupOwner.missionId` หรือ `computeMeta.specialCorrection.missionId` ระบุ mission ที่ถูกเคลียอย่างชัดเจน.
- Record ที่ ownership ไม่ชัดต้องคงไว้และรายงาน warning ใน Audit Log; ห้าม infer จาก active UI, newest mission, Unit หรือ FP ปัจจุบัน.
- หลัง commit backend emit `met:record:deleted` แยกราย record เพื่อให้ client อื่นล้างเฉพาะ derived record ที่ถูกลบ โดยไม่ reload/reset MET workspace ที่เหลือ.
