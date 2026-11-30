# M17 Adjust Firing Mode Rule

## Trigger

Read this file first when work touches:
- HUB switch panel `M17 Adjust`
- `FIRING CHART PREVIEW` header controls that switch Chart/M17 views
- Modal `บันทึกผลการยิง` draft rows, saved adjustment rows, `ยิงซ้ำ`, or `จบภารกิจ`
- OT direction, OT range, OT Factor, M17 impact preview, or adjustment record lifecycle
- Backend APIs/services that project `MissionRound` correction data onto an M17 board

## Doctrine References

- M17 plotting setup, azimuth index, grid, plotting pin, and 5-meter square procedure: `TC/wiki/M17 Plotting Board/ch02-operation.md`
- Observer correction to gun deflection / AOL relationship for sheaf correction context: `TC/wiki/M17 Plotting Board/ch-sheaf-aol.md`
- Subsequent corrections and observed-fire adjustment lifecycle: `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md`
- Fire mission messages and EOM status discipline: `TC/wiki/TC-3-09.81/ch05-fire-mission-messages.md`
- Rounding: `ROUNDING_RULE.md` / `TC/wiki/Agentic/rounding-rule.md`

## Operating Rule

- M17 Adjust Firing Mode is separate from Special Correction. Do not reuse Special Correction state, sheets, ownership, labels, or toggle semantics for M17 Adjust.
- XO route exposes a read-only M17 board for the selected CFF mission, whether or not that CFF already has a Gunline command. It must render `GET /api/missions/:id/m17-adjust-firing` projection directly; XO Gun-number selection is display context only and must not recompute projection, create draft rows, mutate `MissionRound`, or change mission state.
- XO target selection chooses the CFF mission whose backend projection is displayed. The charge selected in the XO footer must not override M17 `CHG` or any backend-owned firing evidence.
- M17 Adjust reads doctrine from the M17 plotting board pages above, not from Special Correction behavior.
- Backend owns M17 Adjust calculation and normalization. Frontend renders the backend projection and sends draft rows for preview only.
- Backend owns OTL/GTL frame projection and center-distance checks. Frontend may switch frames and zoom the board, but must not recompute tactical projection.
- Backend owns the M17 adjustment firing solution table. `adjustmentTableRows[]` must use each row's center-based corrected FP-to-adjusted-target chart data for CH RG/QE, while DF is accumulated from initial `CHT DF` plus signed `Cell 003`.
- Backend owns Panel 3 `ตัวแก้ทิศ` / Cell 003. Compute it per row with `(fixed 100/CHT RG * Cell 002) / 100`, where `fixed 100/CHT RG` is exactly the initial evidence header value and `Cell 002` is the row's center-to-current GTL direction correction magnitude. Round with Round Half to Even to whole mils, display as `ซ้าย N` or `ขวา N`, and keep `signedValueMils` for DF accumulation (`ซ้าย/Left = +`, `ขวา/Right = -`).
- Backend owns Panel 3 initial firing evidence header. Return `CHG`, `CHT DF`, `100/CHT RG`, `CHT RG`, `ELEV`, `SI`, and `QE` in `firingSolutionContext.initialEvidence`; frontend must render these values without recomputing.
- Repository grid coordinates represent 10-meter grid units for range math. OT/GTL range must use coordinate delta × 10 meters.
- M17 Adjust board grid scale is fixed at `1 SQ = 20m`. Do not render `5m/10m/20m` toggle controls.
- M17 Adjust board must not render the bottom in-board `1 SQ = ... M` label.
- M17 Adjust zoom is display-only and independent from square scale. Use wheel/scroll zoom directly on the board; do not render separate `+`, `-`, or reset zoom controls.
- M17 Adjust board must draw both OTL and GTL rails from the disk edge down to the `100m` mark, using OTL green and GTL red. Rails must be plain line segments with no arrowheads and no endpoint dots/markers. The rail that is not the active mode must stay dimmed as reference only; the active mode rail stays bright. The active mode still controls plotted adjustment point color: OTL green, GTL red. This is a frontend rendering cue only and must not alter backend projection, coordinates, or persistence.
- M17 record modal Header Strip of all three panels must stay single-line and vertically aligned on the same fixed header row. Panel 2 Header Strip renders active-frame details only: `<TGT NUMBER> | OT RG | OT DIR` in OTL mode, and `<TGT NUMBER> | CHT DF | CHT RG` in GTL mode. Panel 2/3 Header Strips use FDC Evidence Strip styling: hard neon yellow lead block left-aligned (`<TGT NUMBER>` / `DF/QE`), remaining metrics centered in the available strip space, muted labels, single-line label-value pairs, transparent value text with active-color underline rails, and muted `|` separators. Do not render those values as an in-board/body meta strip, stacked label-over-value rows, or pale filled value chips.
- M17 record modal frame buttons must sit as a bottom 50/50 toggle spanning the full width of Panel 2: `OTL` on the left in the OTL green palette, `GTL` on the right in the GTL red palette. `OTL` remains the default; disabled `GTL` must keep the backend warning affordance.
- M17 record modal active-frame emphasis is panel-based and must include each active panel's Header Strip: `OTL` mode clearly highlights Panel 1 and Panel 2 in green; `GTL` mode clearly highlights Panel 2 and Panel 3 in red. The highlight must be panel glow/background emphasis, not nested cards.
- Panel 1 and Panel 3 table header cells and grid lines must follow the active-frame glow color so table borders contrast with the selected OTL/GTL behavior.
- Use Round Half to Even for OT Factor and correction values that are FDC rounding outputs.
- Saved rounds plus draft rows may be shown in preview, but persistence must go through `MissionRound`; do not add an M17-specific table. Shared Record ownership uses `MissionRound.firingPointId + firingUnitId`.
- `ยิงซ้ำ` and `จบภารกิจ` are lifecycle rows, not impact points. They may appear in the adjustment record and mission status, but they must not plot as burst/impact points on M17.
- M17 OTL plot offsets must follow the correction command exactly as a row delta: `ซ้าย` plots left of OTL, `ขวา` plots right of OTL, `เพิ่ม` plots forward along OTL, and `ลด` plots back along OTL.
- M17 adjustment points are center-based. Every plottable row plots its OTL correction directly from the target center; later rows do not inherit or accumulate offset from previous plotted points. `ยิงซ้ำ`, `จบภารกิจ`, and other non-plottable rows do not create a point.
- Every plottable point must carry transition metadata as `CENTER -> current`. This metadata is for M17 hover comments and must skip lifecycle/non-plottable rows.
- Missing observer, target, active firing point/setup, or correction data must produce warnings in the projection response. Never silently guess tactical values.
- The M17 Adjust record modal is separate from the CFF Summary `บันทึกผลการยิง` modal. Do not reuse `registrationMission` as the M17 modal owner.
- M17 Adjust record modal layout is three panels on one continuous single surface with widths `30% / 30% / 40%`: Panel 1 correction-only input/list, Panel 2 M17 board/projection, and Panel 3 firing solution table. Panel 1 must not show ammo, observed result, CFF summary, or the legacy full record table.
- Panel 1 and Panel 3 must render numbered-cell tables as a single surface with the panel border/header serving as the table outer border. Do not add a separate table frame.
- Panel 1 and Panel 3 rows are compact tactical rows; keep row/cell height about 30% shorter than the original numbered table density while preserving readable cell numbers and controls.
- Panel 1 edit/add behavior must use fixed-position inline editors. Direction correction is a two-state floating text toggle `ซ้าย/ขวา`; range correction is a two-state floating text toggle `เพิ่ม/ลด`; both sit in the same cell position as their numeric input. Do not use select/dropdown controls or boxed side buttons for these cells, and reserve action-button slots so entering edit mode never shifts row height, columns, or button positions.
- In Panel 1 add/edit rows, a selected direction/range side with an empty numeric value means `0`. Frontend preview/save and backend projection must normalize side-only corrections to `ซ้าย 0`, `ขวา 0`, `เพิ่ม 0`, or `ลด 0` instead of treating them as missing data or falling back to an old saved value.
- After a Panel 1 row is saved, numeric correction inputs must visually disappear into text-only value slots while preserving the same cell geometry. Panel 1 and Panel 3 body rows must share the same fixed row height so saved/edit/draft transitions do not change table rhythm.
- Hovering any record row in Panel 1 or Panel 3 must highlight the same record in both panels at the same time. Each highlighted row keeps that panel's color language: Panel 1 uses OTL green, Panel 3 uses GTL red. Hover must not add nested cards or change row height.
- Panel 3 DF/QE numbered table must stop at Column 007 (`ELEV(QE)`). Do not render Column 008 / `WARN`; row warnings may remain available as row hover/title metadata without adding a visible warning column.
- Panel 3 `DF` and `ELEV(QE)` are the firing evidence cells. Apply evidence glow semantically to the `DF` and vertical evidence header/data cells; do not key this behavior to hard-coded visible cell-counter numbers because column count may change.
- Panel 1, Panel 2, and Panel 3 headers must not show `PANEL 1` / `PANEL 2` / `PANEL 3` text labels. Keep only the operational labels such as `ผลการแก้`, `M17`, and `DF / QE`.
- Panel 3 header and initial firing evidence must render as one single-line surface separated by `|`; do not add a nested evidence card/container inside the header. Evidence labels and values must float directly on the opaque header surface; values use neon yellow underline rails instead of filled backing.
- Panel 3 initial evidence Header Strip display is `[DF/QE] | CHG [value] | CHT DF [value] | 100/RG [value] | CHT RG [value] | ELEV [value] | SI [value] | QE [value]`; do not show the long `หลักฐานยิงเริ่มแรก` text in the strip.
- Panel 3 Header Strip includes a right-side `ELEV / QE` toggle. Default is `ELEV`. The toggle selects which vertical value is exported into Firing Sheet Cell `ย`; it must not change backend projection math, M17 plot state, or `MissionRound`.
- Panel 3 visible Cell 007 displays `ELEV(QE)` as a comparison cell, but data cells are numeric-only in the form `<ELEV> (<QE>)` such as `722.6 (742.6)`. The selected toggle value must be visually stronger than the comparison value using contrast/rail/glow, not a nested chip/card.
- M17 record modal headers must use opaque solid surfaces. Do not let the modal grid background show through the header or initial evidence surface.
- M17 record modal typography must be contrast-only. Do not use text glow/text-shadow on the modal title, headers, table cells, cell numbers, buttons, board labels, hover comments, or evidence values. Panel/background/border glow may remain as structural emphasis, but font readability must come from color contrast and weight only.
- Saved/linked/draft M17 rows must not display `LINK`, `LINKED`, `EDIT`, or `DRAFT` inside the M17 record modal.
- Panel 1 first column label is `นัด` only. Saved and draft rows display the shot number as a circled number (`①`–`㊿`) with a fixed-position `ยิงหาผล` toggle in the same cell; do not show `ที่มา`, `LINK`, or `DRAFT`.
- Panel 1 `ยิงหาผล` toggle writes `fireType = "ยิงหาผล"`; toggling off writes `fireType = "ปรับการยิง"`. Saved rows may change this only while the row is in edit mode; draft rows may change it immediately. A `ยิงหาผล` row remains a plottable M17 correction row when it has correction data.
- Panel 1 footer owns the M17 `จบภารกิจ` action. It must save a canonical `MissionRound` with `corrections.fireType = "จบภารกิจ"` and `ammo.count = 0`, set mission status `END_OF_MISSION`, guard duplicates, and never create an M17 plot point.
- Panel 1 correction records stay in the original OTL correction-command frame for input/display. Panel 3 must show the center → current plotted point correction in GTL (`ซ้าย`/`ขวา`, `เพิ่ม`/`ลด`) because GTL is the firing line. Direction labels come from the GTL projection of that center-based correction, not by blindly copying Panel 1 labels.

## Backend Contract

- Add a backend service such as `backend/src/services/m17AdjustFiring.js` to own:
  - mission, observer, target, firing unit, and active firing point/setup resolution
  - OT direction, OT range, and OT Factor
  - GTL direction/range from active firing point to target when active FP grid exists
  - `MissionRound.corrections` and `MissionRound.ammo` normalization
  - deflection/range/burst correction display
  - signed center-based plot offsets for M17 rendering in OTL and GTL frames
  - per-point center-distance checks for OTL and GTL hover inspection
  - `adjustmentTableRows[]` with correction-only source/status, GTL correction display, adjusted chart range, DF, QE, and row warnings
  - `firingSolutionContext.initialChartRange` with the fixed initial CHT RG displayed beside Panel 3 `DF / QE`
  - `firingSolutionContext.initialEvidence` as `{ chargeDisplay, chartDeflectionMils, chartDeflectionDisplay, hundredOverChtRgMils, hundredOverChtRgDisplay, chartRangeMeters, chartRangeDisplay, elevationMils, elevationDisplay, siteMils, siteDisplay, qeMils, qeDisplay, warnings }` for the Panel 3 initial firing evidence header
  - `adjustmentTableRows[].correction.gtl.directionFactor` as `{ valueMils, magnitudeMils, signedValueMils, display, side, semantic, code, formula, initialChartRangeMeters, chartRangeMeters, cell002Meters, cell002Side, baseValueMilsPer100m, roundingStepMils }` for Panel 3 `ตัวแก้ทิศ`
  - transition metadata on plottable rows/points with `CENTER -> current` labels for M17 hover comments
  - warnings when required data is incomplete
- API:
  - `GET /api/missions/:id/m17-adjust-firing` returns the saved canonical projection.
  - `POST /api/missions/:id/m17-adjust-firing/preview` accepts `draftRows` and returns the same projection shape without persistence.
- Use existing socket events only: `round:added`, `round:updated`, `round:deleted`, and `mission:status`.
- Do not add an M17-specific Prisma table. Use existing JSON fields and the shared `MissionRound` lifecycle/context owner.
- CH RG/QE table calculation must use `computedData.weaponType`, `computedData.charge`, `computedData.curve`, center-based adjusted target geometry, active FP grid, and matching Table F/G. If any prerequisite is missing, return `—` plus warnings.
- Panel 3 DF must not be recomputed from adjusted target geometry. Treat initial evidence `CHT DF` as the base CHT DF, then accumulate row by row: `DF_n = normalize(DF_(n-1) + signed Cell 003_n)`. Store `firingSolution.deflectionSource = "M17_ACCUMULATED_CHT_DF_PLUS_CELL003"`.
- Panel 3 GTL correction display must reproject the row's center-based OTL correction into GTL using backend frame math. `ลด` must carry Drop/D semantics in backend metadata. If GTL is unavailable, return `—` values plus row warning; never let the frontend infer GTL correction.
- Panel 3 `ตัวแก้ทิศ`, accumulated DF, and initial evidence header must use backend fields; frontend must not recompute evidence, the formula, fixed `100/CHT RG`, Cell 003 side/sign, or DF accumulation.

## Frontend Contract

- HUB `M17 Adjust` calls backend projection endpoints. It must not calculate OT Factor, correction side, or M17 plot offsets independently.
- CFF Summary `บันทึกผลการยิง` keeps the legacy full modal.
- M17 `FIRING CHART PREVIEW` opens the separate M17 record modal.
- The M17 record modal sends unsaved manual correction rows to the preview endpoint while the user edits; the M17 panel and DF/QE table update from the backend response.
- Saved and draft projections use the same response shape and rendering component.
- The M17 Adjust panel may expose `OTL` and `GTL` frame buttons. `OTL` is the default; `GTL` must be disabled or warned when active FP geometry is incomplete.
- Hovering M17 plotted adjustment points must draw an orthogonal Center → Current line, keep the comment box off the plotted point and the transition line segments, and show a single-line mode-specific transition comment only. Examples: `CENTER -> 3 | OTL: ซ้าย 20 | ลด 100` or `CENTER -> 3 | GTL: ซ้าย 35 | ลด 96`. Hover comments must use only `เพิ่ม`/`ลด`; do not append `A`/`D`.
- Hover comments must display only the active mode (`OTL` or `GTL`). Do not show OTL and GTL values together in the same hover comment.
- M17 Adjust board component must be independent from Special Correction. A shared low-level plotting board is acceptable, but workflow components and state must stay separate.
- Header controls for `FIRING CHART PREVIEW` may switch between Chart and M17 views and open Modal `บันทึกผลการยิง`; switching views must not mutate mission state.
- Panel 3 in the M17 record modal may expose a floating full-width `แผ่นบันทึกการยิง` button. Do not put it inside a bordered/grid footer frame. The button exports every visible Panel 3 row's `DF` and the selected vertical evidence (`ELEV` or `QE`) into the existing Firing Sheet record rows, then opens the existing Firing Sheet modal over the still-mounted M17 record modal. Closing that Firing Sheet must return to the same M17 record modal state. It must not recompute M17 projection, mutate adjustment rows, save draft rows as `MissionRound`, or create a separate M17 sheet.
- M17 Panel 3 Firing Sheet export payload must include per-row `fireType`, `ammo.count`, `shell`, `fuze`, and `roundLabel`. In the M17 overlay only, `fireType = "ยิงหาผล"` counts `ammo.count * unitToFireGunCount` for worksheet `จำหน่ายกระสุน`; other M17 rows use the row `ammo.count` as-is. This M17 export rule must not change legacy CFF normal worksheet count behavior.
- When HUB `PRIMARY COMPUTATION` header DDL selects `M17 Adjust Fire`, that primary firing data path uses CHT values directly: `DEFL ที่ใช้ยิง = CHT DF`, `QE = ELEV @ CHT RG`, with Drift/DFT and SI/SITE marked unused by blank values and black inactive shade. This applies only to the M17 Adjust Fire primary mode and must not affect Special Correction.

## Persistence Rule

- M17 projection and save requests require the selected `firingPointId + firingUnitId`; only rows owned by that exact pair participate in the board, record numbering, and FIRE gate. A new pair starts at record 1; returning to the same pair restores its saved rows.
- Draft preview is read-only against the database.
- Saving an adjustment row still creates or updates `MissionRound`.
- A saved M17 correction with `ammo.count=N` stays one `MissionRound`/Firing Sheet row with one shared `shotSpan`; Gun performs separate READY/FIRE for every actual shot while each shot keeps a separate observation-only record.
- Saved CFF Summary rows are linked canonical M17 rows; manual M17 rows remain draft until saved through `MissionRound`.
- Exporting Panel 3 to Firing Sheet persists only a `FiringSheet.cellValues` snapshot. Saved and draft Panel 3 rows can both be exported as worksheet evidence, but draft rows remain drafts until explicitly saved through `MissionRound`.
- EOM still sets mission status to `END_OF_MISSION` and records canonical `corrections.fireType = "จบภารกิจ"`.
- Reloading the mission must reconstruct M17 Adjust from saved `MissionRound` data and scenario geometry.

## QA Checklist

- Saved adjustment round appears in `GET /m17-adjust-firing`.
- Draft row appears in `POST /m17-adjust-firing/preview` without database mutation.
- OT range and GTL range follow coordinate delta × 10 meters.
- `board.frames.otl` and `board.frames.gtl` return backend-projected offsets and center checks when geometry is available.
- M17 grid scale is fixed at `20m` and zoom uses wheel/scroll on the board; both affect only board rendering, not projection or persistence.
- Board rail QA: OTL and GTL rails both render from disk edge to `100m` as plain line segments with no arrowheads or endpoint dots; the inactive-mode rail is dim, the active-mode rail is bright, and active plotted points stay green in OTL mode and red in GTL mode.
- Hover transition QA: every plotted point draws an orthogonal `CENTER -> point` line; lifecycle rows do not appear in the transition chain; tooltip avoids the current point, nearby plotted points, and the transition line segments.
- M17 record modal opens as a three-panel modal from the M17 preview header; CFF Summary still opens the legacy full modal.
- Panel 3 `DF` and `ELEV(QE)` columns glow as firing evidence cells, independent of the current visible cell-counter numbering.
- Panel 3 footer `แผ่นบันทึกการยิง` opens the existing Firing Sheet modal over the still-mounted M17 record modal and overlays all visible Panel 3 `DF` plus the selected `ELEV`/`QE` rows into worksheet record-row firing evidence cells without changing M17 draft/saved row state; closing Firing Sheet returns to the same M17 modal state.
- Editing Panel 1 updates Panel 2 and Panel 3 via the preview endpoint.
- Center-based smoke: row 1 `ซ้าย 100` plots left 100 from center; row 2 `ขวา 40` plots right 40 from center, not cumulative left 60.
- `adjustmentTableRows[]` returns center-to-current GTL correction display, side-displayed Cell003 based on fixed initial `100/CHT RG` and Cell 002, accumulated DF, and CH RG/QE when active FP + computed setup + Table F/G exist; missing initial evidence/Cell 002/GTL/table data returns warnings and `—`.
- AA1008 smoke: fixed `100/CHT RG = 10.4`; row `นัด 2` and row `นัด 3` must each plot from `CENTER -> row` and derive `Cell002`/`Cell003` from that row's center-based GTL correction, not from row 2 → row 3.
- `ยิงซ้ำ` and `จบภารกิจ` do not create plot points.
- Special Correction remains a separate workflow.
- Frontend build passes.
