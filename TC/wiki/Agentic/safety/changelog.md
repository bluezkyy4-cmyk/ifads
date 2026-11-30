---
tags: [agentic, safety, changelog]
---

# Safety Rule — Change Log

> Migrated from root `SafetyRule.md` (2026-05-28). Append-only; newest entries at top.
> Rule sections live at [[safety-rule|Safety Rule (mirror)]] / root `SafetyRule.md`.

## 2026-11-30 | waiting-surface-green-presentation | remove yellow Safety-T placeholder
- Changed the shared Safety-T missing-Firing-Point placeholder from yellow-family fill to the tactical green waiting surface used by HUB/DUAL empty states.
- Made the placeholder stretch across its panel body while preserving text wrapping, Day/Night contrast and responsive ownership.
- Kept Safety formulas, verdicts, corridor geometry, execution signatures, snapshots, canonical `scenario.safetyConfig`, APIs and persisted state unchanged.

## 2026-11-30 | yellow-family-semantic-presentation | tonal Safety UI
- Migrated Safety and Safety-T yellow text, values, borders, focus cues, selected surfaces and controlled glows to the shared `#FFD400` tonal family.
- Preserved success green, unsafe red and all non-color text/shape cues so Safety state never depends on yellow alone.
- Kept Safety formulas, corridor geometry, diagram coordinates, execution signatures, snapshots, canonical `scenario.safetyConfig`, APIs and persisted state unchanged.

## 2026-11-23 | dual-mass-fire-gate | two-unit atomic issue
- Added explicit Common Survey / Common Azimuth confirmation before two-unit Mass Fire and server validation for each FP grid, altitude, AOL and CHG snapshot.
- Kept Safety-T, danger-close, ammunition compatibility, corridor geometry and canonical `scenario.safetyConfig` unchanged; confirmation is an additional issue gate, not a replacement safety computation.
- Made cancellation group-atomic and blocked it after any member has Record of Fire evidence.

## 2026-11-22 | dual-compact-six-row-stack | Gunline and Log density
- Reallocated each wide DUAL side to `Context 10% / FP-Observer 15% / CFF-TGT 15% / Primary 25% / Gunline 15% / Log-Safety 20%` and added exact-context Gunline Status before the final display toggle.
- Kept CONTROL Gunline operations under existing ADMIN/FDO permissions and made MIRROR status read-only; no Safety formula, snapshot, signature, corridor geometry, API, or persisted Safety shape changed.
- Moved embedded Log search/refresh into the final card header while hidden Safety-T auto-execution and canonical persistence continue unchanged.

## 2026-11-18 | dual-log-safety-toggle | side-scoped operational log
- Added independent `LOG`/`SAFETY-T` display toggles to the LEFT and RIGHT final cards, defaulting each side to Log without persisting that UI mode.
- Scoped each embedded Log to its side's selected Firing Unit, with four compact fields in-card and all seven fields in the same expanded panel instance.
- Kept Safety-T auto-execution, snapshot/signature refresh, verdict context, and canonical persistence active while Log is visible.

## 2026-11-12 | hub-dual-safety-panel-expansion | display-only expanded surface
- Added the shared rightmost expand/minimize interaction to normal HUB and DUAL Safety-T panels using the same mounted panel instance.
- Kept Safety computation, corridor geometry, execution signatures, canonical scenario configuration, snapshots, polling, and DUAL side context unchanged.

## 2026-11-10 | safety-four-digit-grid-input | shared corner input rule
- Applied the shared four-digit, right-padded military-grid input rule to manual Safety corner and pre-occupation coordinates.
- Kept generated corridor geometry and computed decimal coordinate paths unchanged.

## 2026-11-10 | hub-unit-selector-safety-context | explicit Unit + shared FP
- Made the normal HUB Firing Unit DDL authoritative for Safety activation and execution.
- Shared Firing Points can be activated by any Unit in the same scenario; legacy FP ownership no longer switches the HUB Unit or supplies a mismatched current snapshot.

## 2026-11-09 | dual-safety-simultaneous-reactivity | independent side auto-execute
- Added side-local auto-execute outside Detail for both DUAL Safety-T cards, keyed by each side's Unit, shared FP, CHG, RK/signature context.
- Allowed both current side verdicts to pulse simultaneously; Chart focus no longer gates Safety refresh.
- Kept each returned execution as a Unit/FP/CHG-scoped local override for immediate rendering without changing Safety formulas, geometry, API, or database schema.

## 2026-11-06 | safety-dual-side-local-fp-header | full-width and independent ACTIVE
- DUAL Safety-T now uses side-local FP selection rather than the normal HUB active badge, with full-width placeholder and uniform 31px/44px header.
- Header metadata remains one scrollable line at 11px or larger while the title and Detail stay fixed.
- DUAL Chart excludes global FU details/active emphasis while retaining all FP markers; the FP card exposes shared records before unit selection.

## 2026-11-06 | safety-dual-review-fixes | preserve actions and fit metadata
- Kept Initial Data and Firing Sheet reachable in the compact DUAL Primary Computation footer.
- DUAL Safety-T metadata now fits its header before using a scrollable fallback, and Safety-T uses the approved 11px micro token before whole-diagram scaling.

## 2026-11-06 | safety-dual-value-first-layout | compact DUAL Safety-T
- Put Safety-T point/grid/Alt/CHG/AOL metadata on one line and sized blocks from displayed values without ellipses.
- Kept center-to-center DF block placement and scaled the whole diagram to fit while preserving the footer; no computation or snapshot changes.

## 2026-11-05 | safety-dual-layout-refinement | compact side Safety-T
- DUAL Safety-T moves firing-point metadata into the panel header and keeps the diagram, verdict, and `LEFT LIMIT / RIGHT LIMIT` footer visible without internal scrolling.
- Recorded DUAL card order, compact/no-scroll Primary Computation, selected-side chart marker colors, and DUAL-only status-footer suppression; geometry and snapshot source remain unchanged.

## 2026-11-05 | hub-dual-safety-context | side-scoped Safety-T in shared Hub view
- Defined independent left/right firing-unit, mission, computation, and Safety-T contexts with a shared chart and Safety Area.
- Bound each side's Safety-T to the existing Safety Block snapshot for its active `Firing Point + CHG`; chart interactions follow chart focus.
- Clarified that DUAL adds no persisted schema fields or new snapshot shape.

## 2026-07-29 | safety-xo-target-charge | transient XO Hip Shoot charge context
- เพิ่มส่วนบรรจุที่ XO เลือกจาก footer เป็น transient prerequisite/context สำหรับ canonical Hip Shoot/Safety execution ของ mapped active FP
- ยืนยันว่า selection นี้ไม่เขียนทับ Fire Order, Gunline command, mission หรือค่า `CHG`/หลักฐานยิงของ M17

## 2026-07-29 | safety-xo-hip-shoot | mapped active-FP safety authority
- เพิ่ม XO Hip Shoot ให้ reuse canonical active-FP action: บันทึก FP, ตั้ง active, force `DF 4400`, persist Safety diagram และ auto-execute Safety Block เมื่อ prerequisites ครบ
- จำกัด XO writes ตาม mapped Scenario + Firing Unit/Firing Point และให้แก้ Scenario ได้เฉพาะ `safetyConfig` จาก flow นี้

## 2026-07-11 | safety-manual-gtl-verdict | manual AOL axis and explicit Safety Box verdict
- Added per-firing-point `AUTO` / `MANUAL` AOL/GTL source fields: `gtlModeByPoint` and `manualGtlAolByPoint`.
- Defined Manual AOL as the real GTL axis that regenerates Safety Box geometry and stales Safety Block/Safety-T.
- Required explicit Safety-T verdict states, with `VERIFYING` during stale/recompute and no green/red glow until the current snapshot proves safe or unsafe.

## 2026-06-18 | safety-gtl-fan-box-envelope-v2 | top-wide fan cells
- Changed GTL Fan-Box Envelope generation to use angular side boundaries (`d = K * r`) so far/top range edges widen naturally with range.
- Kept connected-chain area maximization at 3 boxes with 2/1 fallback, while preserving Chart/Diagram/Range Line flow from the same near/far fan-box geometry.
- Bumped Safety Block signature to `safety-block-v13` and diagram layout to `gtl-fan-box-envelope-v2` so v1 snapshots recalculate.

## 2026-06-17 | safety-gtl-fan-box-envelope | replace rectangular unfold model
- Replaced the rectangular connected-strip corridor with the GTL Fan-Box Envelope: boxes now carry near/far left/right edges and render as quadrilaterals.
- Required Chart, right-panel Diagram, Corridor Range Lines, Safety Block, and Safety-T to derive from the same fan-box boundary geometry.
- Bumped Safety Block signature to `safety-block-v12` so rectangular-envelope snapshots recalculate.

## 2026-06-17 | safety-flow-chart-diagram-t-source | chart to diagram to safety-t
- Restored the right-panel Safety Diagram to unfold raw Chart corridor geometry from `r0/r1/leftD/rightD` instead of scaling box width from displayed `L/R` mil offsets.
- Added Diagram range spans as the Safety-T coverage source so `MAX QE`, `MIN QE`, and `MIN TI` follow the boundaries visible in the Diagram.
- Bumped Safety Block signature to `safety-block-v11` so v10 snapshots recalculate.

## 2026-06-17 | safety-t-final-df-coverage | max qe segment restore
- Changed Safety-T block coverage to use Corridor Range Line endpoint final DF intervals.
- Kept Safety-T DF cells limited to visible Diagram DF points plus AOF center while restoring `MAX QE` over small final-DF segments.
- Bumped Safety Block signature to `safety-block-v10` so v9 snapshots recalculate.

## 2026-06-17 | safety-t-visible-df-row-restore | endpoints only for coverage
- Restored Safety-T DF row construction to visible Diagram DF points plus the AOF center DF point only.
- Kept Corridor Range Line endpoints as coverage data for `MAX QE`, `MIN QE`, and `MIN TI`, not DF cell sources.
- Bumped Safety Block signature to `safety-block-v9` so endpoint-union snapshots rebuild.

## 2026-06-17 | safety-t-endpoint-control-points | restore exposed MAX QE
- Changed Safety-T DF control cells to use the union of diagram side-stack points and Corridor Range Line endpoints.
- Restored `MAX QE` blocks for exposed shoulder `MAX RG` segments whose endpoints are not side labels.
- Bumped Safety Block signature to `safety-block-v8` so saved snapshots rebuild Safety-T endpoint control points.

## 2026-06-17 | safety-az-df-chart-true-source | remove nearest DF mapping
- Added a shared chart-true direction model for Safety AZ/DF endpoint values.
- Corridor Range Lines now carry endpoint offsets and base DF values from the actual exposed boundary points.
- Safety Block and Safety-T no longer map AZ back to the nearest Diagram DF point.

## 2026-06-17 | safety-aol-source-clarification | no AOL zero fallback
- Clarified that Safety AOL/GTL direction is only FP/gun to Safety Center rounded to 100.
- Projection defines only the GTL endpoint and must not reset AOL to `0`.
- Invalid rounded AOL must clear/skip corridor generation instead of falling back to persisted AOL or `0`.

## 2026-06-16 | safety-gtl-projected-aim-point | visual and compute axis unified
- Changed Safety GTL to use one Rounded GTL Ray for both visible chart line and corridor computation.
- Safety Center is now the polygon centroid of sorted safety corners, with average center as fallback.
- Visible GTL ends at the projected GTL Aim Point on the rounded ray, not at the Safety Center itself.

## 2026-06-16 | safety-t-segment-envelope | MAX/MIN QE by DF segment coverage
- Changed Safety-T envelope construction to assign `MAX QE`, `MIN QE`, and `MIN TI` per adjacent DF segment from executed range-line rows that actually cover that segment.
- Removed bounded-gap fill as a source of truth; neighboring blocks cannot fill a segment unless their row covers it.
- Required controlling segment values: lower `MAX QE`, higher `MIN QE`, and `MIN TI` from that same controlling `MIN RG` row.

## 2026-06-16 | safety-diagram-lr-visual-scale | right-panel width follows L/R
- Changed right-panel Safety Diagram horizontal box scale to use displayed signed L/R mil offsets (`leftDiff/rightDiff`) instead of raw `leftD/rightD`.
- Kept Chart overlay and saved corridor geometry on raw GTL coordinates.
- Ensures a box labeled `L 0116` renders narrower than one labeled `L 0124` on the same side.

## 2026-06-16 | safety-t-bounded-gap-fill | continuous QE/TI envelope
- Filled bounded internal holes in Safety-T `MAX QE`, `MIN QE`, and `MIN TI` rows using adjacent controlling blocks.
- Prevented the `MAX QE` row from rendering disconnected gaps between valid DF intervals.

## 2026-06-16 | safety-t-diagram-df-row-restore | DF row from diagram side stacks
- Restored Safety-T DF row construction to use Safety diagram final DF (`= ####`) side-stack points, not every Corridor Range Line endpoint.
- Kept center-to-center span placement for `MAX QE`, `MIN QE`, and `MIN TI`, using Corridor Range Line coverage to choose the covered DF cell centers.
- This prevents chart-true boundary endpoints from exploding the DF row into too many cells.

## 2026-06-16 | safety-chart-true-direction-scale | GTL atan direction labels
- Replaced fixed `leftD/rightD * 10` direction labels with signed chart-true `atan2(d, r) * 6400 / (2π)` conversion, rounded to 1 mil.
- Kept corridor/SVG/chart geometry on raw `r0/r1/leftD/rightD`; only AZ/DF/L/R, Corridor Range Lines, Safety Block DF intervals, and Safety-T DF source change.
- Bumped Safety Block signature to `safety-block-v6` so saved snapshots using the old fixed-scale direction model become stale.

## 2026-06-16 | safety-shape-offset-x10 | L/R display scale
- Changed Safety shape-based direction labels to convert `leftD/rightD` chart-coordinate offsets into mil offsets with `offset * 10`, rounded to 1 mil.
- Kept corridor and SVG box geometry on raw `leftD/rightD`; only AZ/DF/L/R, Corridor Range Lines, Safety Block DF intervals, and Safety-T DF source use the scaled offsets.
- Bumped Safety Block signature to `safety-block-v5` so saved snapshots using the old x1 offset model become stale.

## 2026-06-14 | safety-visible-dft-envelope | ignore hidden drift
- Fixed Safety diagram/Safety-T DF envelope derivation to use only visible Safety Block `DFT` rows.
- Prevented rows with Cell 12 `DFT = —` from contributing hidden `rawDrift` values that narrow or shift the safe envelope.

## 2026-06-14 | safety-gtl-visual-centroid | exact chart line
- Changed the visible Safety chart GTL line to connect selected firing point/gun directly to the exact safety-area centroid.
- Kept corridor/AOL generation on the centroid bearing rounded to the nearest 100 mils, so visual pointing and rounded computation are explicitly separate.

## 2026-06-14 | safety-modal-header-formation-line | metadata in header
- Moved the Safety formation line (`Location / Grid / Alt / CHG / AOL`) into the Hub Safety detail modal header beside `▶ SAFETY`.
- Suppressed the duplicate formation line inside the embedded SafetyPanel body when opened from Hub.

## 2026-06-14 | safety-aol-remove-manual | centroid-only AOL
- Removed Safety manual AOL mode from the UI and runtime.
- Safety GTL/corridor now always uses selected firing point/gun to safety-area centroid, rounded to 100 mils.
- Stale `aolModeByPoint` and `manualAolByPoint` config fields are ignored and stripped on subsequent Safety saves.

## 2026-06-14 | safety-aol-auto-manual | per-point AOL mode
- Added per-firing-point Safety AOL mode: `AUTO` uses FP to Safety Area centroid rounded to 100 mils, `MANUAL` uses operator-entered AOL rounded to 100 mils.
- Required Hub and Classic Safety FP activation to respect manual AOL and stop centroid overwrite until the point returns to `AUTO`.
- Required AOL mode/input changes to redraw diagram labels and recalculate Safety Block/Safety-T immediately through a local AOL override before scenario reload completes.
- Required `MANUAL` AOL to drive the visible GTL line and corridor box orientation; manual GTL no longer points to centroid unless the entered AOL matches it.
- Required `AUTO` mode to recompute GTL/corridor from the current safety-area centroid, not reuse a stale persisted AOL or manual diagram.

## 2026-06-14 | safety-block-vi-sign | selected safety alt minus firing unit
- Changed Safety Block Cell 7 `VI` to use selected safety altitude minus firing unit altitude, matching Primary Computation `targetAltitude - gunAltitude`.
- Bumped the Safety Block signature to `safety-block-v4` so old VI/QE snapshots become stale and auto-execute with the corrected sign.

## 2026-06-12 | safety-t-unsafe-red-pulse | outside envelope verdict
- Added red Safety-T unsafe verdict for `DEFL OUT`, `QE LOW`, and `QE HIGH`.
- Unsafe red pulse is box-only and shows a short non-glowing reason strip.

## 2026-06-12 | safety-t-live-chg-box-only-glow | Primary CHG drives preview
- Made Hub Safety-T prefer Primary Computation CHG for live preview and auto-execute, with saved per-FP charge as fallback.
- Required Safety-T fire-value highlight to run only when Primary CHG matches the active execution snapshot.
- Changed Safety-T highlight to glow boxes only; text no longer uses glow/shadow.

## 2026-06-11 | safety-t-fire-value-highlight | QE/DEFL safe envelope pulse
- Added live Safety-T highlight from Primary Computation `DEFL ที่ใช้ยิง` and `QE`.
- Green pulse marks the active DF interval plus controlling `MAX QE` and `MIN QE` when the current fire value is inside the safe envelope.

## 2026-06-11 | safety-t-live-rk-auto-execute | preview refreshes on RK change
- Made Hub Safety-T preview auto-execute the active Safety Block when the Primary Computation RK context changes the current signature.
- Required the preview to update through the same persisted `safety_block_executions` snapshot path as Classic Safety.

## 2026-06-11 | safety-rk-primary-computation-source | RK follows mission correction
- Changed Safety Block RK source from latest matching registration correction to the RK currently selected/shown in Primary Computation.
- Required Safety Block to default RK to `1.0000` when Primary Computation has no correction RK.
- Required Hub Safety, Safety detail modal, and Safety-T runtime to share the same Primary Computation RK context.

## 2026-06-11 | safety-block-post-occupation-rk | cell 4 uses registration RK
- Changed Safety Block Cell 4 `x K` from fixed `1.0000` to the latest registration `RK` matching active firing unit, selected CHG, and curve `0`.
- Required missing RK to fallback to `1.0000` with a visible cell source/comment warning.
- Included RK source in Safety Block signature so saved snapshots become stale when RK changes.

## 2026-06-03 | hub-preview-fullscreen-frame | same pan zoom as preview
- Required Hub `FIRING CHART PREVIEW` `Full Screen` to use the same locked `safetyPreviewMode` frame, pan/zoom, plot entities, and overlay behavior as the panel preview.
- Suppressed the old LLHC out-of-origin warning in locked Hub preview/fullscreen frames because the operator can pan the frame.

## 2026-06-03 | hub-safety-t-action-cleanup | move conduct action
- Moved Hub `Conduct Safety Area` from `FIRING CHART PREVIEW` into the `Safety - T` header beside `Detail`.
- Removed the Hub `Safety - T` manual `Execute` action; Classic Safety manual Execute and shared auto-execute remain canonical.

## 2026-06-01 | hip-shoot-preview-activation | emergency FP mode
- Added Hip Shoot FP preview constraints: render Safety Area, the two reference points, back-direction rays, and solved FP only.
- Suppressed existing FPs, firing units, CFF targets, mission GTL/OT lines, corridor boxes, `BOX`, and `GTL CORRIDOR` in the Hip Shoot modal preview.
- Shared active-FP Safety side effects so Hip Shoot save and Hub FP row activation both force `DF 4400`, compute centroid AOL when four Safety Area corners exist, persist `scenario.safetyConfig.diagram`, and auto-execute Safety Block when charge prerequisites exist.

## 2026-05-21 | safety-t-limit-strip | show left/right limits
- Added a Safety-T footer strip under the snapshot/drawing showing `Left Limit` and `Right Limit`.
- Required the limits to use the displayed Safety-T DF row endpoints so the footer matches the current snapshot.

## 2026-05-18 | hub-fdc-processing-fp-gate | require active FP before Hub processing
- Required Hub Fire Mission Processing to start from the `FIRING POINT` panel: no active Firing Point means Primary Computation and Safety-T show a selection gate instead of computing from fallback data.
- Added CFF ↔ Firing Point binding awareness for Hub hover/highlight without changing Safety corridor geometry; Safety-T continues to use the active Firing Point and selected charge only.

## 2026-05-18 | safety-block-execution-table | split snapshots from safetyConfig
- Moved Safety Block execution snapshots out of `scenario.safetyConfig` into the `safety_block_executions` table keyed by `scenario + Firing Point + CHG`.
- Required Safety config saves to strip legacy execution snapshot fields before PUT so stale oversized payloads cannot trigger HTTP 413.
- Reset oversized legacy Safety Block snapshots from existing scenario safety config.

## 2026-05-18 | safety-block-auto-execute-stale | execute stale block automatically
- Required Classic Safety Block to auto execute when prerequisites are complete and the active `Firing Point + CHG` snapshot is missing or stale.
- Kept manual Execute as a retry path and required visible status/error feedback in the Information panel.

## 2026-05-18 | safety-corridor-fixed-three-rollback | restore 3-box logic
- Restored the original fixed connected-strip corridor generation: try 3 boxes, then fall back to 2 or 1 only if needed.
- Removed the coverage-driven selection/display rule from Classic Safety corridor behavior after it produced unstable diagrams.

## 2026-05-18 | safety-corridor-largest-first-coverage | restore box priority
- Restored largest-first corridor selection inside the coverage-based generator.
- Clarified that 90-95% coverage is a target constraint, while `BOX 1`, `BOX 2`, etc. are assigned by descending rectangle area.

## 2026-05-18 | safety-corridor-coverage-boxes | coverage-based corridor cells
- Replaced fixed 1-3 Safety corridor boxes with coverage-based connected boxes, capped at 8 boxes.
- Defined coverage as `sum(box areas) / safety polygon area` in GTL coordinates, targeting 90-95% with best-possible fallback.
- Added coverage metadata/status to the Safety diagram payload and exposed coverage status in the Safety Block header.

## 2026-05-18 | per-firing-point-aol-df | active FP lay persistence
- Promoted AOL/DF to per-Firing-Point Safety state while keeping Firing Unit AOL/DF as the active-point compatibility snapshot.
- Required Hub `ACTIVE` to save AOL/DF on the selected FP only so inactive FP records do not inherit the active point's lay data.

## 2026-05-18 | hub-active-fp-aol-df-execute | active FP safety action
- Made Hub `FIRING POINT` `ACTIVE` responsible for centroid AOL sync, fixed DF 4400, Safety diagram persistence, and automatic Safety Block execute when prerequisites are complete.
- Required Hub and Classic to share the same centroid/AOL helper so active FP selection cannot leave stale AOL values.

## 2026-05-18 | hub-preview-pol-evidence-box | POL comment box
- Repositioned Hub preview POL comment boxes away from measured lines and measured objects.
- Standardized POL evidence labels to `Direction`, `Deflection`, and `Chart Range` with distinct high-contrast value colors.

## 2026-05-17 | hub-preview-legacy-map-tools | chart utility tools
- Restored click-to-select/add-point and right-click POL measurement tools inside Hub `Firing Chart Preview`.
- Required those tools to use the current safety-preview zoom/pan frame while keeping Safety Area corner editing inside `Conduct Safety Area`.

## 2026-05-17 | hub-preview-lock-active-fp-viewport | grid stability
- Locked Hub `Firing Chart Preview` viewport against Active FP changes and safety-diagram recomputes for the same plotted coordinate set.
- Kept refit behavior for scenario, safety corner, and plotted coordinate membership changes.

## 2026-05-17 | hub-cff-target-number-red-pulse | CFF plot simplification
- Removed CFF queue sequence labels from Hub chart plots and used Target Number instead.
- Standardized all Hub CFF target plots to red regardless of mission status, with non-selected targets drop-shaded.
- Changed FP/CFF hover blink to alternate between main color and drop shade without a white ring.

## 2026-05-17 | hub-preview-green-area-cff-hover | safety preview emphasis
- Changed Hub preview Safety Area from faint warm-white to light green at full configured preview opacity.
- Added Mission Queue row hover highlighting for the matching CFF target crosshair, matching FP hover behavior.

## 2026-05-17 | hub-fp-number-tight-to-crosshair | FP label placement
- Tightened Hub FP numeric labels to sit 2px left of the crosshair vertical stroke.
- Kept the tight placement scoped to FP numeric labels only.

## 2026-05-17 | hub-fp-crosshair-remove-active-text | reduce FP label clutter
- Removed the `ACTIVE` text label from active FP crosshairs in the Hub preview.
- Kept active FP emphasis through full unit color and existing panel state.

## 2026-05-17 | hub-preview-safety-area-only | remove preview corridor
- Changed Hub `Firing Chart Preview` to show only a faint warm-white Safety Area polygon.
- Removed visible corridor boxes from the Hub preview while preserving corridor computation and Classic/Conduct visual behavior.

## 2026-05-17 | hub-cff-target-drop-shade | selected target emphasis
- Required Hub CFF target plots to drop shade when their mission is not selected in `MISSION QUEUE / ACTIVE`.
- Kept the selected CFF target at full target color for chart readability.

## 2026-05-17 | bravo-firing-unit-warm-white | unit plot color
- Set Firing Unit `B`/`Bravo` chart plot color to warm off-white.
- Preserved inactive FP drop-shade behavior using the same unit color at reduced opacity.

## 2026-05-17 | hub-fp-crosshair-label-position | FP label clarity
- Moved Hub FP numeric crosshair labels to the upper-left quadrant.
- Suppressed inactive FP altitude labels in the Hub preview to reduce clutter.

## 2026-05-17 | hub-fp-row-hover-chart-highlight | panel-to-chart identify
- Clarified that hovering an FP record in the Hub `FIRING POINT` panel highlights the matching chart crosshair.
- Kept the effect visual-only with no safety geometry or persistence changes.

## 2026-05-17 | hub-preview-compact-ammo-labels | chart readability
- Required Hub `Firing Chart Preview` annotations to use 70% font scale for reduced clutter.
- Standardized chart charge labels to `CHG N` and `QUICK` fuze to `Q`.

## 2026-05-17 | hub-preview-faint-safety-overlays | chart readability
- Reduced Hub `Firing Chart Preview` Safety Area and Corridor overlay opacity to 20% of normal.
- Kept Classic Safety and Conduct Safety Area modal overlay opacity unchanged.

## 2026-05-17 | hub-preview-numbered-fp-cff-labels | record labels
- Required Hub `Firing Chart Preview` to use short numeric FP/CFF labels sourced from the visible Hub record order.
- Added hover blink as a visual identification aid without changing safety geometry or persisted config.

## 2026-05-17 | hub-safety-centroid-gtl-canonical | Hub as primary safety workflow
- Clarified that Hub and Classic both own canonical Safety workflow behavior.
- Required Hub to compute/persist corridor geometry from active FP to safety-area centroid even when the visible GTL line is hidden.

## 2026-05-17 | hub-firing-chart-all-coordinates-clean-overlay | preview-only safety chart
- Required Hub `Firing Chart Preview` to include all operational coordinates in its safety chart fit/render path.
- Required the Hub preview to suppress Safety GTL, mission linework, corridor box labels, and `GTL CORRIDOR` while preserving Classic Safety behavior.

## 2026-05-17 | hub-firing-chart-safety-preview | safety chart behavior
- Required Hub `Firing Chart Preview` to reuse Classic Safety chart behavior through `FiringChart safetyMode`.
- Added `Conduct Safety Area` as the Hub modal path for selecting four safety corners and persisting the safety diagram.

## 2026-05-17 | hub-safety-t-primary-charge-execute | CHG sync
- Added Primary Computation CHG as Hub Safety-T fallback when no per-Firing-Point safety charge is saved.
- Added a Hub Safety-T `Execute` path that saves the existing Classic Safety Block snapshot shape under `Firing Point + CHG`.

## 2026-05-17 | hub-safety-t-merge | right lower panel
- Replaced the Hub `Fire Order` + `System Status` lower-right panels with one merged `Safety - T` panel.
- Required the Hub panel to reuse the Classic Safety-T snapshot source for the active firing point and charge.

## 2026-05-17 | hub-safety-t-detail | classic safety modal
- Added the Hub `Safety - T` header `Detail` action.
- Required the action to open the full Classic Safety panel in a 90% viewport modal using the same active firing point.

## 2026-05-17 | safety-t-remove-location-label | compact metadata
- Removed the `Location` label from the Safety-T metadata strip.
- Kept the location name, coordinates, `Alt`, `CHG`, and `AOL` on the centered single line.

## 2026-05-17 | safety-t-metadata-strip | location charge aol line
- Added a centered single-line metadata strip under the Safety-T header.
- The strip shows `Location`, coordinates without a `Grid` label, `Alt`, selected `CHG`, and `AOL`.

## 2026-05-17 | safety-information-chart-merged-header | single-line header
- Merged the visual header across Safety Information and Chart while keeping their body panels separate.
- Changed the header to a single line: `Location / Grid / Alt / CHG / AOL`.

## 2026-05-17 | safety-information-two-line-header | location and firing data split
- Split Safety Information formation metadata into Line 1 `Location` and Line 2 `Grid / Alt / AOL / CHG`.
- Kept the existing CHG dropdown inline on Line 2 so charge selection remains tied to the active firing point.

## 2026-05-17 | safety-block-stable-persistence-signature | prevent false stale
- Documented that Safety Block values persist in the existing scenario `safetyConfig` JSON column, keyed by `Firing Point + CHG`.
- Changed Safety Block snapshot comparison rules to use semantic row identity and rounded geometry values instead of volatile row keys/raw floats.
- Required Execute to clear pending delayed Safety autosave before saving block execution snapshots.

## 2026-05-17 | safety-block-cols-7-12-expand | widen entry columns
- Expanded Safety Block columns 7-12 by 20% from the compressed layout, making them 72% of their original width weight.
- Kept the full-panel `colgroup` layout so all columns still fill the Safety Block surface.

## 2026-05-17 | safety-block-colgroup-7-12-compress | proportional columns
- Added explicit Safety Block `colgroup` widths so the full-width table respects intended column proportions.
- Reduced columns 7-12 to 60% of their former width weight while preserving a full-panel table surface.

## 2026-05-17 | safety-block-rg-entry-tooltip-responsive | prevent overflow scroll
- Widened the Safety Block `= RG ENTRY` column and table minimum width so the header does not overflow.
- Changed Safety Block source comments to fixed, viewport-clamped popovers so opening a comment does not create table scrollbars.

## 2026-05-17 | safety-block-single-surface-final-df | full surface block table
- Changed Safety Block from a centered floating table to a full-panel single surface.
- Changed `DIAGRAM RG` cells to show range, `MIN`/`MAX`, and final DF interval from the Safety diagram model.

## 2026-05-17 | safety-block-remove-reset-value | remove reset control
- Removed the `Reset Value` button from the Safety Block header.
- Documented that Safety Block values are refreshed by executing again rather than by a separate reset control.

## 2026-05-17 | safety-block-cell-scale-color-center | larger centered block table
- Increased Safety Block cell padding and table font size for better readability.
- Centered the Safety Block table within its panel when space permits and added subtle per-column font colors.

## 2026-05-17 | safety-block-diagram-rg-numeric-dedupe | numeric RG table view
- Changed Safety Block `DIAGRAM RG` cells to show only the numeric range value.
- Documented view-only duplicate collapse for Safety Block rows using `rgType + rg` without changing shared Corridor Range Lines data.

## 2026-05-17 | safety-t-bottom-border-align | align lower panels
- Added explicit lower borders to the Safety Block and Safety-T panels so their bottom line shares the same grid boundary.
- Documented that the Safety-T lower border must align with the lower-left Safety Block panel.

## 2026-05-17 | safety-t-label-contrast | high contrast row labels
- Changed Safety-T floating row labels to use high-contrast row-specific colors against the dark panel background.
- Documented that `MAX QE`, `DF`, `MIN QE`, and `MIN TI` labels must not use muted or low-opacity text.

## 2026-05-17 | safety-df-source-of-truth | diagram final df snapshot
- Made Safety diagram final DF (`= ####`) the source of truth for Safety-T DF values.
- Documented that Safety Block Execute snapshots are saved and loaded by `Firing Point + CHG`.

## 2026-05-17 | safety-t-panel-centered | center diagram
- Centered the Safety-T drawing within the lower-right panel while preserving internal scroll for oversized diagrams.

## 2026-05-17 | safety-t-touching-contrast-lines | clearer block edges
- Removed vertical row gaps from Safety-T blocks so adjacent rows touch where their edges meet.
- Increased Safety-T block border contrast against the dark panel background.

## 2026-05-17 | safety-t-center-index-fix | 298 starts at 4498 center
- Changed Safety-T overlay block placement to use center-to-center DF cell coverage instead of full DF cell edges.
- Documented that `298` covers center `4498` to center `4479`, preventing a one-cell-right visual shift.

## 2026-05-17 | safety-t-how-to-draw | df-first span rules
- Added `How To Draw Safety-T` as the canonical Safety-T construction rule.
- Documented that Safety-T starts with DF blocks, then overlays `MAX QE`, `MIN QE`, and `MIN TI` spans based on range-line coverage.

## 2026-05-17 | safety-t-staggered-interval-blocks | interval layout
- Changed Safety T from a rigid aligned matrix to a staggered interval grid.
- DF now defines the base intervals, while `MAX QE`, `MIN QE`, and `MIN TI` blocks span their owning Corridor Range Line intervals.

## 2026-05-17 | safety-t-free-block-layout | floating labels
- Changed Safety T rendering from CSS table/grid cells to a free-positioned block canvas.
- Row labels now render as floating text on each line instead of occupying table cells.

## 2026-05-18 | terminology | chart range label
- Standardized visible POL/evidence wording to use `Range` terminology instead of legacy chart-measure wording.

## 2026-05-17 | safety-t-panel | lower-right safety t
- Replaced the lower-right reserved Safety panel with a `Safety T` panel sourced from executed Safety Block snapshots.
- Added initial Safety T rows for `MAX QE`, `DF + drift`, `MIN QE`, and `MIN TI`, with internal scrolling to prevent panel overflow.

## 2026-05-17 | safety-shape-based-direction-labels | diagram labels from shape
- Changed Safety diagram `AZ/DF/L/R` labels to derive from the drawn GTL shape (`leftD/rightD`) instead of polar corner azimuths or traverse limits.
- Changed Corridor Range Lines to use the same shape-based AZ intervals as the right-panel diagram so Detail/Safety Block values match the drawing.
- Kept corridor geometry unchanged: Chart overlay and right-panel diagram still use GTL `r0/r1/leftD/rightD` shape.

## 2026-05-17 | safety-diagram-restore-gtl-x-axis | match chart geometry
- Restored the right-panel Safety diagram horizontal axis to GTL lateral offset (`leftD/rightD`) so the diagram shape matches the chart corridor.
- Kept AZ/DF/L/R as annotations only; these values must not distort the displayed corridor geometry.
- Restored L/R arrow endpoints to the actual visible box edge instead of scaling arrow length by mil value.

## 2026-05-17 | safety-diagram-side-label-stack | keep drift with az df
- Changed Safety diagram side label placement so `AZ/DF/+L/=` moves as one complete stack.
- Prevented the drift correction lines from being placed above or away from their owning AZ/DF label pair.

## 2026-05-17 | safety-diagram-drift-placement-arrow-scale | drift annotation cleanup
- Changed Safety diagram drift selection so the left side uses the minimum positive executed Table F drift instead of zero drift.
- Added vertical auto-placement for side label stacks to avoid overlap with corridor boxes and nearby labels.
- Superseded by `safety-diagram-restore-gtl-x-axis`: L/R arrows now terminate at the actual GTL box edge to preserve diagram/chart shape matching.

## 2026-05-17 | safety-diagram-drift-stack | show drift correction
- Added `L` prefix to Safety Block `DFT` drift values.
- Added AZ/DF correction stack in the Safety diagram using minimum drift on the left of AOF and maximum drift on the right.

## 2026-05-17 | safety-block-dft-boundary-drift-only | boundary drift
- Changed Safety Block Cell 12 `DFT` to display Table F `drift_mils` only on the lowest `MIN RG` row and highest `MAX RG` row.
- Removed chart deflection addition from `DFT`; the cell now extracts the drift value directly.

## 2026-05-17 | safety-block-table-f-clamp | keep table values visible
- Changed Safety Block Table F lookup to clamp out-of-range RG ENTRY values to the nearest available Table F range.
- Restored `Ti` and other table-derived values for `MIN RG` rows slightly beyond the table edge, with source comments showing the clamped range.

## 2026-05-17 | safety-block-ti-min-range-only | Ti only on min range
- Changed Safety Block Cell 11 `Ti` to compute only for `MIN RG` rows.
- Kept all other Safety Block filled values calculated for every range-line row.

## 2026-05-17 | safety-block-reset-value-stable-table | reset block values
- Kept Safety Block row labels/table structure stable after Execute instead of replacing the table shape.
- Added `Reset Value` in the Safety Block header to clear the active firing point execution snapshot.

## 2026-05-17 | safety-block-execute-filled-values | execute block snapshot
- Added Safety Information `Execute` behavior to calculate Safety Block filled values from selected CHG, Corridor Range Lines, firing point data, and Table F.
- Added per-firing-point Safety Block execution snapshots with stale detection and source comments for each filled cell.

## 2026-05-17 | safety-information-charge-ddl | restore charge selector
- Added a `CHG` dropdown to the second line of the Safety Information panel below Location.
- Persisted the selected charge to `safetyConfig.formationCharge` without changing corridor geometry.

## 2026-05-17 | safety-merge-lower-right-reserved | merge reserved panels
- Merged the two remaining lower-right reserved Safety panels into one wider reserved panel.

## 2026-05-17 | safety-block-cell-12-dft | rename final column
- Renamed Safety Block cell/column 12 from `DFL` to `DFT`.

## 2026-05-17 | safety-block-entry-range-group | rename group header
- Renamed the second Safety Block group header from `Elevation Data` to `Entry Range`.

## 2026-05-17 | safety-block-group-header-row | split top header
- Added a structural top header row over Safety Block cells 1-12.
- Split the group header into cells 1-8 and cells 9-12 with the neon green divider at the same boundary.

## 2026-05-17 | safety-lower-grid-span-right-third | widen safety block
- Changed the Safety panel body to a 6-column grid so lower panels can span across the former left/right split.
- Expanded `Safety Block` across the left half plus the first third of the lower-right area, leaving two lower-right reserved panels.

## 2026-05-17 | safety-block-column-11-ti | rename time fuze column
- Renamed Safety Block Column 11 from `M564/M565` to `Ti`.

## 2026-05-17 | safety-block-column-8-9-neon-divider | highlighted SI EL break
- Added a light neon green divider between Safety Block Column 8 (`SI`) and Column 9 (`+ EL`).

## 2026-05-17 | safety-block-compact-cell-height | reduce cell height
- Reduced Safety Block cell vertical padding and line height to make rows about half as tall.

## 2026-05-17 | safety-block-remove-columns-12-15 | trim block columns
- Removed Safety Block columns 12-15: `M582/M577`, `TOF`, `+ 5.5`, and `M728/M732`.
- Reduced the responsive table minimum widths after trimming the columns.

## 2026-05-17 | safety-block-responsive-no-overflow | contain block table
- Made the `Safety Block` table responsive inside its own scroll container.
- Reduced accumulated cell minimum widths so the table no longer pushes outside the lower-left panel.

## 2026-05-17 | safety-lower-left-block-table | lower-left block table
- Merged the lower-left Safety area into one full-width `Safety Block` panel.
- Replaced the compact Corridor Data panel with a block table sourced from Corridor Range Lines.
- Added sequential top-right cell numbers to every visible block table header and data cell.

## 2026-05-17 | safety-chart-clamp-top-labels | prevent chart overflow
- Increased Safety chart fit margin and clamped corner/`GTL CORRIDOR` annotations inside the chart grid area.
- Prevented safety overlay labels from visually overflowing above the chart panel.

## 2026-05-17 | diagram-detail-range-lines-modal | corridor detail modal
- Added a bottom-right `Detail` button to the Safety diagram panel.
- Reused the Corridor Range Lines table inside a modal so detailed range-line data can be viewed from the diagram.

## 2026-05-17 | safety-chart-four-side-fit | labels and selected fit
- Adjusted Safety chart sizing so the smaller chart panel uses its actual container size instead of being clipped by the normal chart minimum size.
- Changed Safety chart fit bounds to center/maximize the selected firing unit/GTL and safety area/diagram, with equal padding for four-side grid labels.

## 2026-05-17 | safety-information-zone-reset | move zone controls up
- Removed the `Formation` subheader from the Information panel.
- Moved the Safety Zone corner editor and Reset button into the Information panel under formation metadata.

## 2026-05-17 | safety-upper-left-information-chart | split top-left panel
- Split the Safety panel's upper-left area into `Information` and `Chart` halves.
- Moved Formation metadata into the new `Information` panel and kept the chart in the right half.

## 2026-05-16 | safety-remove-corner-status-bar | remove c1-c4 complete row
- Removed the separate `C1 C2 C3 C4` corner status bar and `Zone complete` text from the Safety Zone panel.

## 2026-05-16 | safety-formation-remove-chg-fuze | simplify formation line
- Removed `CHG` and `Fuze` from the Safety Formation header.
- Removed unused Safety Formation CHG/Fuze state and autosave behavior from the Safety panel.

## 2026-05-16 | safety-formation-visible-chg-fuze | compact visible controls
- Tightened the Safety Formation line so `CHG` and `Fuze` controls remain visible in the narrow Safety Zone panel.
- Changed Formation numeric values to neon yellow contrast styling.

## 2026-05-16 | safety-formation-line | inline formation metadata
- Replaced the Safety Zone firing point metadata with a single-line Formation header.
- Added Safety-specific `formationCharge` and `formationFuze` metadata with inline editing and autosave to `safetyConfig`.

## 2026-05-16 | safety-firing-point-single-line | compact metadata
- Changed Safety Zone firing point metadata from stacked rows to one compact line using `P/E/N/GTL/AOF`.

## 2026-05-16 | safety-chart-snap-grid-pan | full-grid viewport pan
- Changed Safety chart panning to store snapped integer grid-line offsets so visual pan moves one grid line at a time.
- Kept snap behavior as viewport-only; saved coordinates and corridor geometry are unchanged.

## 2026-05-16 | diagram-label-no-alt-abbreviation | keep full min max alt text
- Kept Safety diagram range labels from shortening `MIN/MAX ALT` to generic `ALT`.
- Removed red dashed leader-line rendering from fallback range-label placement.

## 2026-05-16 | always-show-diagram-range-alt-labels | mandatory range altitude labels
- Changed Safety diagram label policy to always show generated range + selected altitude labels.
- Added fallback placement rules: normal boundary placement, side placement, compact text, then margin placement with a leader line.

## 2026-05-16 | diagram-range-label-selected-alt | show selected altitude on diagram
- Added selected altitude values to Safety diagram range boundary labels using the Corridor Data rule: `MIN RG` shows `MAX ALT`, and `MAX RG` shows `MIN ALT`.
- Kept altitude values keyed by RG so diagram labels and Corridor Data rows remain consistent for the same range.

## 2026-05-16 | corridor-altitude-use-marker | ring selected altitude
- Added the Corridor Data rule that `MIN RG` rows use/ring `MAX ALT`, while `MAX RG` rows use/ring `MIN ALT`.
- Updated the Safety panel to show that selected altitude with a visible rounded ring in the range-line table.

## 2026-05-16 | corridor-altitudes-keyed-by-range | same rg same altitude
- Changed dummy Corridor Data altitude values to be seeded by RG value so identical ranges show identical MIN/MAX ALT.

## 2026-05-16 | corridor-min-max-rg-token-colors | range type color split
- Colored `MIN RG` and `MAX RG` tokens differently inside Corridor Data rows.

## 2026-05-16 | corridor-altitude-color-split | min max alt colors
- Colored Corridor Data `MIN ALT` values lime and `MAX ALT` values neon yellow for faster scanning.

## 2026-05-16 | compact-corridor-range-text | remove from-to-is wording
- Shortened Corridor Data range-line text to `AZ #### - AZ #### MIN/MAX RG ####`.

## 2026-05-16 | corridor-altitude-columns | dummy min max altitude
- Added `MIN ALT` and `MAX ALT` columns to Corridor Data range-line rows.
- Populated temporary deterministic dummy altitude values as `2xx` and `3xx` pending real altitude computation.

## 2026-05-15 | safety-info-left-auto-corridor | remove manual aof execute controls
- Moved Firing Point/GTL/AOF details into the left Safety Zone panel.
- Removed manual `Center AOF` and `Execute/Re-Execute Corridor` buttons; corridor generation now runs automatically when inputs are complete.

## 2026-05-15 | diagram-uses-gtl-geometry | match chart corridor shape
- Changed the right-panel Safety diagram to position boxes from GTL geometry (`r0/r1/leftD/rightD`) so the diagram shape matches the chart corridor.

## 2026-05-15 | draw-safety-gtl-line | show centroid GTL on chart
- Added a visible dashed GTL line on the Safety chart from selected firing point/gun to the safety-area centroid.

## 2026-05-15 | auto-center-aof-on-safety-point-select | centroid GTL on selection
- Selecting a Safety firing point with four safety corners now persists firing unit AOF from the centroid GTL rounded to the nearest 100 mils.
- This automatic centering still avoids `traverseLimits` and uses the active safety corners only.

## 2026-05-15 | gtl-centroid-aof | centroid GTL sets AOF
- Restored Safety GTL to the azimuth from firing point/gun to the safety-area centroid.
- Changed `Center AOF` to persist the executed GTL rounded to the nearest 100 mils as firing unit AOF without persisting `traverseLimits`.

## 2026-05-15 | safety-hook-order-fix | default firing point effect before returns
- Moved the Safety default firing point selection effect above ScenarioPage early returns so React hook order stays stable while scenario data loads.

## 2026-05-15 | remove-traverse-limit-data | corridor data replaces traverse limits
- Removed whole-zone `traverseLimits` from the active SafetyPanel payload and UI.
- Removed automatic AOF persistence from firing point selection; Safety now recomputes corridor geometry without treating traverse limits as system data.

## 2026-05-15 | auto-center-aof-on-firing-point-select | center lay after point change
- Selecting a Safety firing point now recomputes the corridor and automatically persists the centered AOF from the new traverse limits when four safety corners are available.

## 2026-05-15 | safety-sidebar-lists-firing-points | match chart firing point list
- Changed Safety sidebar from one row per firing unit to actual firing point rows grouped under each unit, matching the Chart sidebar.
- Safety corridor calculations now use the selected firing point coordinates while retaining the unit's AOF/DF settings.

## 2026-05-15 | firing-point-selection-recomputes-corridor | sidebar drives safety gun
- Labeled the Safety sidebar selection as `Firing Point`.
- Changing the selected firing point now regenerates the safety corridor from the new firing unit when four safety corners are available, preventing stale box geometry from the previous unit.

## 2026-05-15 | lock-safety-chart-scale-while-plotting | no rescale on corner click
- Locked Safety chart fit bounds during live corner plotting so each click does not trigger automatic zoom/scale changes.
- Live safety corners no longer participate in fit-bound calculation until the chart lock is reset.

## 2026-05-15 | min-range-widest-segment-only | reduce duplicate min labels
- Changed Safety diagram `MIN RG` label rendering to choose only the widest exposed segment when a lower boundary is split.
- Traverse text can still carry the detailed split intervals, but the diagram keeps one clean `MIN RG` label per lower boundary.

## 2026-05-15 | min-range-narrow-segment-escape | keep min labels off vertical walls
- Added vertical-boundary crossing checks for `MIN RG` labels so red text cannot sit across a corridor wall.
- Narrow exposed `MIN RG` segments can place the label just outside the segment instead of overlapping a vertical corridor edge.

## 2026-05-15 | min-range-vertical-edge-gutter | keep min labels off corridor walls
- Added endpoint guttering for exposed `MIN RG` labels so red range text stays away from vertical corridor edges when the segment has enough width.

## 2026-05-15 | suppress-shared-min-max-duplicate | prefer max on shared range
- Suppressed `MIN RG` labels on fully covered shared boundaries where the same range is already represented by a lower cell `MAX RG`.
- This prevents duplicate pairs such as `MIN RG 4100` and `MAX RG 4100` from appearing on the same connected boundary while preserving exposed `MIN RG 2780` labels.

## 2026-05-15 | mandatory-exposed-min-range-labels | restore min rg step labels
- Changed Safety diagram range labels so every exposed lower/near `MIN RG` segment creates a red label instead of only the longest segment.
- Relaxed collision hiding for `MIN RG` labels so stepped values such as `MIN RG 2780` remain visible.

## 2026-05-15 | exposed-max-range-text | split max rg around upper boxes
- Corrected Traverse Limits `MAX RG` text to use exposed top boundary intervals instead of full lower-box width.
- Stair-step corridors now split lower-box max range rows around the upper-box overlap while preserving the upper-box max range row.

## 2026-05-15 | preserve-max-range-text | do not hide max rg rows
- Relaxed Traverse Limits text generation so every corridor cell contributes its full `MAX RG` interval.
- Values such as `MAX RG is 8080` are now preserved even when diagram boundary-label visibility or shared-edge rules would hide the red SVG label.

## 2026-05-15 | visible-boundary-fire-line-text | include max range stair steps
- Expanded Traverse Limits corridor text summaries from box minimum rows to all visible horizontal range boundary segments.
- Step-shaped corridor tops now produce separate `MAX RG` rows for each exposed AZ interval, including split left/right top edges.

## 2026-05-15 | traverse-range-line-text | text summaries in Traverse Limits
- Added executed corridor box summaries to the Traverse Limits panel using `From AZ #### to #### MIN RG is ####`.
- Summaries use the same AOF-relative left/right AZ rule and range display rounding as the Safety diagram.

## 2026-05-15 | side-az-df-direction-rule | left AZ down right AZ up
- Changed Safety diagram per-box side limit labels to derive AZ from signed AOF-relative differences.
- DF labels now follow the opposite direction from AZ using the firing-unit deflection as the base.

## 2026-05-15 | safety-chart-fit-without-llhc-pin | frame safety area and firing units
- Changed Safety chart fit bounds so Safety mode no longer forces the scenario LLHC origin into the visible frame.
- Safety chart framing now prioritizes visible safety corners, corridor geometry, and firing units.

## 2026-05-15 | longest-segment-range-labels | restore attached max labels
- Range labels now choose the longest visible segment of each range boundary instead of trying every split segment independently.
- Optional labels can use a limited shoulder beside the owning segment, restoring valid labels such as `MAX RG 5250` without floating away from the corridor.

## 2026-05-15 | attached-label-vertical-offsets | preserve valid boundary labels
- Range labels that belong to a visible corridor boundary now try nearby vertical offsets before hiding.
- This preserves valid attached labels such as `MAX RG 5250` while still hiding labels that would have to float away from their owning boundary.

## 2026-05-15 | attached-range-labels | hide detached optional range labels
- Constrained `MIN RG` / `MAX RG` placement to stay near the owning visible corridor boundary segment.
- Optional range labels now hide instead of floating into unrelated open space when no clean attached placement exists.

## 2026-05-15 | fmt-limit-scope-fix | shared formatter for Safety labels
- Moved the mil limit formatter to module scope so Safety diagram collision helpers and SVG rendering share the same `####` / `----` formatting without runtime errors.

## 2026-05-15 | range-label-nonrange-collision | avoid AZ/DF and L/R labels
- Added AZ/DF side labels and L/R arrow labels as occupied zones for red `MIN RG` / `MAX RG` placement.
- Range labels now move or hide instead of overlapping green or blue text.

## 2026-05-15 | range-label-aof-line-avoidance | no label over dashed AOF line
- Added the dashed AOF center line as an occupied zone for red `MIN RG` / `MAX RG` label placement.
- Critical range labels now try alternate non-overlapping fallback positions instead of rendering over the AOF line.

## 2026-05-15 | visible-edge-range-labels | label only visible outside edges
- Changed range label generation to use visible outside boundary segments only, excluding covered/shared internal overlaps.
- Corrected stepped shared-boundary cases so exposed far edges at the same range display `MAX RG ####`, not a neighboring box `MIN RG ####`.

## 2026-05-15 | range-label-free-space-centering | center labels in available space
- Adjusted Safety range label placement so red `MIN RG` / `MAX RG` labels use the horizontal center of the selected empty space instead of clamping to the nearest edge.

## 2026-05-15 | outside-range-label-placement | range labels outside corridor boxes
- Updated Safety range label placement so `MIN RG` and `MAX RG` labels are placed in empty space outside corridor box fills.
- Added collision-aware placement for optional shared-boundary range labels; optional labels hide instead of overlapping boxes.

## 2026-05-15 | boundary-label-clamp-fix | local clamp helper in Safety diagram
- Fixed Safety diagram boundary label positioning to use a local clamp helper instead of the `FiringChart`-scoped `clampCanvasPoint`.

## 2026-05-15 | boundary-range-labels | use min/max boundary labels only
- Replaced `RG min-maxm` span labels with boundary labels: `MIN RG ####` below near edges and `MAX RG ####` above far edges.
- Documented shared-edge behavior where the same range can be both `MAX RG` of one box and `MIN RG` of the next connected box.

## 2026-05-15 | diagram-min-range-label | first box uses MIN RG only
- Changed the range label below the first/minimum corridor box from `RG min-maxm` to `MIN RG ####`.
- Kept later box range span labels as `RG min-maxm` when spacing allows.

## 2026-05-15 | diagram-range-labels | per-box range below box; root safety rule created
- Moved per-box `RG min-maxm` display below the owning box boundary when spacing allows.
- Kept overall `MIN RG` and `MAX RG` as unitless labels outside the corridor boundary.
- Established this root `SafetyRule.md` as the canonical rule record for Safety UI/logic adjustments.
