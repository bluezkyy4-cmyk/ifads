# Safety Rule

This file is the root-level rule record for Safety UI, Safety corridor geometry, and Safety diagram behavior.

## Safety Diagram Range Rules

- Corridor range values stored in `diagram.minRange`, `diagram.maxRange`, and each box `r0/r1` are chart coordinate units; display them as meters by multiplying by 10.
- Displayed range values round down to the nearest 10 meters.
- Safety diagram range labels are boundary labels only: `MIN RG ####` and `MAX RG ####`.
- Safety diagram range labels must include the selected altitude value known from Corridor Data: `MIN RG #### MAX ALT ###` and `MAX RG #### MIN ALT ###`.
- Safety diagram range labels are mandatory when the underlying range-line data exists; do not silently hide them because of collision placement.
- If a full range label does not fit cleanly, use this fallback order: normal boundary placement, adjacent side placement, then margin placement. Do not shorten `MIN RG`, `MAX RG`, `MIN ALT`, or `MAX ALT`.
- Do not use range-span labels such as `RG 4440-5680m` in the Safety diagram.
- `MIN RG` means a visible lower/near outside boundary segment of a box; `MAX RG` means a visible upper/far outside boundary segment of a box.
- Covered/shared internal boundary overlap does not create a range label by itself.
- If a connected shared boundary has the same range as both `MIN RG` of the upper cell and `MAX RG` of the lower cell, display the `MAX RG` label and suppress the duplicate `MIN RG` on that same covered boundary.
- A connected box may have no visible `MIN RG` segment, no visible `MAX RG` segment, or multiple visible segments with the same boundary value.
- When a lower/near `MIN RG` boundary has multiple visible segments in the diagram, show the label on the widest segment only for clarity.
- The chosen exposed `MIN RG` label is mandatory and should be shown even if collision rules need to be relaxed.
- The bottom-most `MIN RG` is the minimum firing range of the connected corridor strip and must not be hidden.

## Safety Corridor Display Rules

- Connected corridor boxes must remain visually connected; avoid drawing duplicate shared strokes.
- Safety Center is the polygon centroid of the sorted four safety corners; if polygon centroid cannot be computed, use the average center fallback.
- Safety AOL/GTL direction source is only the selected firing point/gun to Safety Center bearing, rounded to the nearest 100 mils.
- Safety chart visual GTL line and corridor/AOL generation use that same Rounded GTL Ray.
- The visible GTL endpoint is not the Safety Center itself. It is the GTL Aim Point: the perpendicular projection of Safety Center onto the Rounded GTL Ray.
- Projection defines only the visible GTL endpoint; it never resets, redefines, or zeroes the AOL/GTL direction.
- The Rounded GTL Ray is forward-only from the firing point/gun. If the Safety Center projection falls behind the firing point/gun, Safety geometry is invalid and the corridor should not be generated.
- If Safety rounded AOL cannot be computed, do not fall back to persisted AOL or `0`; show the AOL as unavailable and clear/skip corridor generation.
- The canonical Safety corridor shape is the **GTL Fan-Box Envelope**: connected quadrilateral boxes built in the GTL coordinate system with separate near/far left/right widths (`nearLeftD/nearRightD/farLeftD/farRightD`).
- GTL Fan-Box Envelope v2 uses angular fan side boundaries. Each side stores `leftK/rightK` where `d = K * r`; near/far edges are derived from those K values.
- Corridor box range edges are drawn perpendicular to GTL at each near/far range cut, while side edges slant outward with range. For every valid box, the far/top `MAX RG` edge must be wider than the near/bottom `MIN RG` edge when `r1 > r0`.
- Candidate fan-boxes must stay inside the Safety Area for the entire `r0..r1` range interval, not just at the near and far endpoints.
- Safety corridor generation uses fixed connected-chain area maximization: attempt 3 connected GTL-aligned boxes first, falling back to 2 or 1 only when geometry thresholds cannot support 3; choose by total area, then total span, then shared overlap.
- Safety corridor boxes use the original connected-strip thresholds: minimum depth 12% of GTL span, minimum width 12% of max corridor width, and adjacent shared edge overlap at least 25% of the narrower box.
- Safety corridor `BOX N` labels follow range order from near to far.
- Chart overlay draws the true GTL Fan-Box Envelope from saved `corners` and near/far edge metadata.
- Right-panel Safety diagram draws the same GTL Fan-Box Envelope: vertical/range placement uses saved `r0/r1`, and horizontal edges use saved near/far `D` values. Do not force a rectangular unfold, and do not use displayed `L/R`, `AZ`, or `DF` values to scale or reshape the boxes.
- Safety direction labels are chart-true from GTL point coordinates: signed `offset mils = atan2(d, r) * 6400 / (2π)`, rounded to 1 mil. No fixed `×10` direction multiplier; normalize only the final AZ/DF values.
- Safety diagram side labels use each slanted box side at `rMid = (r0 + r1) / 2`; Corridor Range Lines use each visible fan-box boundary segment's actual `r` (`r0` for `MIN RG`, `r1` for `MAX RG`) and segment `d` endpoints.
- Safety AZ/DF values must come from a shared chart-true direction model. Diagram side stacks, Corridor Range Lines, Safety Block DF intervals, and Safety-T DF source must not recompute or nearest-match direction independently.
- Corridor Range Line rows must carry their own raw `fromD/toD`, chart-true `fromOffset/toOffset`, and `fromDf/toDf` from the same exposed boundary endpoints used for `fromAz/toAz`.
- Right-panel Safety diagram must expose a bottom-right `Detail` button that opens a modal showing the same Corridor Range Lines table as Corridor Data.
- Safety chart view should fit the visible safety area, safety corridor, and firing unit data; it must not stay pinned to the scenario LLHC when that makes the safety area hard to see.
- Safety chart default fit should center and maximize the selected firing unit/GTL line plus safety area/diagram; do not include unrelated firing units in the default safety fit when a GTL line exists.
- Safety chart grid line numbers must be visible on all four sides with equal chart padding.
- Safety chart annotation labels such as corner labels and `GTL CORRIDOR` must be clamped inside the chart grid area so they do not overflow upward or outside the panel.
- Safety chart fit bounds must remain locked while the operator is plotting live safety corners; clicking a new coordinate must not auto zoom or rescale the chart.
- Safety chart panning must snap the viewport origin to full grid-line units. This is visual viewport behavior only; it must not mutate safety corners, firing unit coordinates, corridor geometry, or persisted config.
- Hub `Firing Chart Preview` must reuse the same `FiringChart safetyMode` behavior as Classic Safety: pan/zoom, safety zone, GTL/corridor diagram, and default fit from the safety chart model.
- Hub `Firing Chart Preview` in `safetyPreviewMode` must fit and display all operational coordinates: firing units/points, observers, saved positions/targets, and all CFF mission targets.
- Hub `Firing Chart Preview` must keep its viewport/grid locked when changing Active FP or recomputing the derived safety diagram for the same coordinate set; refit is allowed only when scenario/corners/plotted coordinate membership changes.
- Hub `Firing Chart Preview` `Full Screen` must render the same locked `safetyPreviewMode` chart as the panel preview: full modal width/height grid, same pan/zoom interaction, same plot/overlay behavior, and no fallback to the normal chart fit.
- Locked Hub preview/fullscreen frames must not show the old `พิกัดบางจุดอยู่ต่ำกว่า/ซ้ายกว่า LLHC` warning because operators can pan the preview frame.
- Hub and Classic are first-class Safety workflows; Hub must compute and persist canonical Safety Area/diagram state itself and must not be treated as a read-only mirror of Classic.
- Normal Hub Safety uses the explicit HUB Firing Unit DDL plus that Unit's active shared FP. FP legacy ownership must not replace the selected Unit; activation and Safety execution carry the selected Unit ID through the canonical Safety path.
- Hub Safety uses the same GTL rule as Classic: visual GTL line and corridor/AOL geometry share the Rounded GTL Ray, with the visible endpoint at the projected GTL Aim Point.
- Hub and Classic Safety treat `FiringPoint.azimuthOfLay` and `FiringPoint.deflection` as the canonical per-point lay state. `FiringUnit.azimuthOfLay/deflection` are only the active-point snapshot kept for legacy computation compatibility.
- Hub `FIRING POINT` `ACTIVE` is a canonical Safety action: it sets the active FP, forces that `FiringPoint.deflection = 4400`, persists `FiringPoint.azimuthOfLay` from the Rounded GTL Ray, syncs the firing-unit active snapshot, recomputes/persists the Safety diagram, and executes Safety Block automatically when active FP, CHG, safety area, and corridor rows are complete.
- XO Hip Shoot reuses that canonical active-FP Safety action. XO Safety writes are restricted to `scenario.safetyConfig`, the mapped Scenario, and the mapped Firing Unit/Firing Point; XO must not gain general Scenario, Safety, or firing-unit mutation authority.
- The charge selected in the XO footer supplies only the transient charge prerequisite/context for the mapped active-FP Hip Shoot/Safety execution. It must not mutate Fire Order, Gunline command, mission, or general Safety configuration outside that canonical execution.
- Safety exposes two AOL/GTL source modes per firing point: `AUTO` and `MANUAL`.
- `AUTO` stores `safetyConfig.gtlModeByPoint[firingPointId] = 'auto'` and uses the firing point/gun → Safety Center bearing rounded to the nearest 100 mils.
- `MANUAL` stores `safetyConfig.gtlModeByPoint[firingPointId] = 'manual'` plus `safetyConfig.manualGtlAolByPoint[firingPointId] = ####`; the manual value is normalized to `0000-6399` and rounded to the nearest 100 mils using Round Half to Even.
- Legacy `safetyConfig.aolModeByPoint` and `safetyConfig.manualAolByPoint` are ignored and stripped, but the current `gtlModeByPoint/manualGtlAolByPoint` fields must be preserved.
- Manual AOL is the real GTL axis: changing the manual AOL redraws/regenerates the Safety Box geometry, invalidates the Safety Block signature, and refreshes Safety-T.
- Manual mode must not silently fall back to auto if `manualGtlAolByPoint[firingPointId]` is missing or invalid; show `INVALID GTL`/unavailable state instead of drawing a fake corridor.
- Rounded GTL/AOL changes in either AUTO or MANUAL must redraw and recalculate immediately: corridor GTL geometry, diagram labels, Safety Block signature/stale state, auto-execute, and Safety-T must update without waiting for scenario reload.
- Hub `Firing Chart Preview` may hide the visible Safety GTL line in `safetyPreviewMode`, but it must still use the Rounded GTL Ray and projected GTL Aim Point rule to compute and persist corridor geometry.
- Hub `Firing Chart Preview` must not draw mission GTL, observer-to-target lines, visible corridor boxes, `BOX` labels, or `GTL CORRIDOR`; it shows only the Safety Area overlay above the grid and plot points.
- Hub `Firing Chart Preview` shows the Safety Area as a light-green solid polygon at full configured preview opacity with a thin solid border; no dashed border is used. Classic Safety and Conduct Safety Area modal keep normal Safety Area/corridor visual behavior.
- Hub `Firing Chart Preview` plot annotations use compact chart text: 70% of normal chart label size, `QUICK` fuze displayed as `Q`, and chart charge labels displayed as `CHG N`.
- Firing Unit `B`/`Bravo` chart plots use a warm off-white tone; inactive FP records still use the same unit color with drop-shade opacity.
- Hub `Firing Chart Preview` uses numeric record labels for Firing Points to reduce chart clutter: FP numbers come from the Hub `FIRING POINT` order. CFF target plots do not use queue sequence numbers; they display the CFF Target Number.
- Hub CFF target plots use the same red target color regardless of mission status (`EOM`, `ADJUSTING`, `PENDING`, etc.). Only the currently selected `MISSION QUEUE / ACTIVE` record uses full color; non-selected CFF target plots use drop-shade opacity and show only Target Number.
- Hub FP numeric labels are drawn at the upper-left of the FP crosshair, right-aligned 2px left of the vertical crosshair stroke; inactive FP crosshairs do not show altitude, and active FP crosshairs do not show the word `ACTIVE`.
- Hub `Firing Chart Preview` may expose legacy chart utility tools: click-to-select grid point, add operational point/target, selected entity info, and right-click POL measurement/comment box.
- Hub `Firing Chart Preview` utility tools must use the same zoomed/panned safety-preview frame as the visible chart; POL and add-point coordinates must not use a separate normal-chart fit.
- Hub `Firing Chart Preview` POL comment boxes must avoid covering the measured line and measured objects where practical.
- POL evidence labels in Hub chart tools are `Direction`, `Deflection`, and `Chart Range`; chart-range evidence must use `Range` terminology.
- POL evidence values use distinct high-contrast colors by evidence type: direction cyan, deflection lime, and chart range neon-yellow.
- Hovering an FP row in the Hub `FIRING POINT` panel must highlight/blink that FP crosshair in `Firing Chart Preview`; this is a panel-to-chart identification aid only.
- Hovering a CFF row in the Hub `MISSION QUEUE / ACTIVE` panel must highlight/blink that CFF target crosshair in `Firing Chart Preview`, matching the FP panel-to-chart identification behavior. Blink uses the plot's own main color alternating with its drop-shade opacity, not an external white ring. During CFF blink, show full target annotations; otherwise non-selected CFF targets show only Target Number.
- Hub `Conduct Safety Area` opens a 90% viewport modal from the `Safety - T` header beside `Detail`; it is the Hub entry point for selecting four safety corners, and completing four points saves `safetyConfig.corners` and `safetyConfig.diagram`.
- Safety corner creation or replacement happens inside `Conduct Safety Area`; legacy utility tools in the Hub preview must not create or replace Safety Area corners.
- Safety panel upper-left area must be split into two equal panels: left `Information`, right `Chart`.
- The `Information` panel must not show a separate `Formation` subheader; formation metadata appears directly under the panel header.
- The `Safety Zone` corner editor and its full-width `Reset` button live inside the `Information` panel below formation metadata.
- Manual Safety corner coordinates use the shared four-digit military-grid input rule: digits only, maximum four characters, and right-pad precision zeros on blur/Enter (`7 → 7000`, `73 → 7300`, `735 → 7350`). A complete four-character value such as `0073` remains `0073`.
- The lower-left Safety panel is a single full-width `Safety Block` table, not a split blank panel plus Corridor Data panel.
- The lower-right Safety panel is `Safety T`, sourced only from the active executed Safety Block snapshot.
- `Safety T` displays four rows: `MAX QE`, `DF`, `MIN QE`, and `MIN TI`.
- `Safety T` uses free-positioned block rows, not a table structure: the DF row defines equal base intervals from Safety diagram final DF (`= ####`) side-stack points plus the AOF center `DF` point when it lies between left/right Diagram points, while `MAX QE`, `MIN QE`, and `MIN TI` are assigned per adjacent DF segment from the Corridor Range Line row that actually covers that segment.
- Corridor Range Line `fromOffset/toOffset` endpoints are coverage data only; they must not create additional Safety-T DF cells.
- `Safety T` DF values display shape-based DF plus controlling drift at each base interval; if multiple executed rows cover the same interval, use the maximum available `rawDrift`.
- `Safety T` maps `MAX QE` blocks from executed `MAX RG` rows, and maps `MIN QE` plus `MIN TI` blocks from executed `MIN RG` rows. If multiple rows cover one DF segment, `MAX QE` uses the lower controlling QE, while `MIN QE` uses the higher controlling QE; `MIN TI` follows that same controlling `MIN RG` row.
- `Safety T` blocks should visually straddle/step across the DF base intervals; do not force every row into identical vertical columns.
- `Safety T` row labels (`MAX QE`, `DF`, `MIN QE`, `MIN TI`) are floating text aligned with their block row, not table cells.
- `Safety T` displays a centered single-line metadata strip directly under the `Safety T` header: `<point> <easting> <northing> Alt : <altitude> CHG <charge> AOL : <mils>`.
- The Safety-T metadata strip must not include the words `Location` or `Grid`; coordinates follow the location name directly.
- `Safety T` must not overflow its panel; use internal scroll only when DF columns exceed available width.
- The `Safety Block` table row source is the current Corridor Range Lines data.
- `Safety Block` must render as a single panel surface, not a centered floating table; the table fills the available panel width/height and scrolls internally only when needed.
- `Safety Block` column `DIAGRAM RG` displays the numeric range value with a compact `MIN`/`MAX` badge and a final `DF ####-####` interval from the Safety diagram display model; do not show AZ interval text inside that cell.
- Direction context inside Safety Block uses final DF from each Corridor Range Line endpoint model, not nearest-offset lookup from AZ.
- `Safety Block` may collapse duplicate visible rows in the table view only, keyed by `rgType + rg`; this must not mutate Corridor Range Lines, Diagram, Execute source rows, Detail modal rows, or Safety-T inputs.
- `MIN RG` and `MAX RG` with the same numeric range are different boundary meanings and must not be collapsed into one visible row by the Safety Block duplicate rule.
- Every visible `Safety Block` header and data cell must show a sequential cell number at its top-right corner, counted left-to-right and top-to-bottom.
- `Safety Block` v1 may use placeholders for incomplete computation columns such as CHG, VI, SI, QE, Ti, and DFT; these placeholder values must not be persisted into `safetyConfig`.
- `Safety Block` currently omits the former columns 12-15: `M582/M577`, `TOF`, `+ 5.5`, and `M728/M732`.
- `Safety Block` must be responsive within its panel: it may scroll inside the panel, but it must not push or overflow the surrounding Safety layout.
- `Safety Block` cells should stay dense but readable; current visual density uses roughly 30% taller cells with matching larger table font for legibility.
- The `Safety Block` table should occupy the panel as one continuous surface while preserving internal scroll when the table exceeds available width or height.
- `Safety Block` columns may use subtle, distinct font colors by computation group so range data, charge/site, entry range, Ti, and DFT remain visually separable without changing the table cell background.
- Safety Block text must not overflow its cell; widen the owning column instead of allowing header/body text to spill, with `= RG ENTRY` sized as a wider entry-range column.
- Safety Block column widths must be controlled with an explicit `colgroup` so the full-width table respects operational proportions; columns 7-12 use 72% of their original width weight after being expanded 20% from the compressed layout.
- Safety Block source/comment popovers must be fixed-position and clamped inside the viewport so opening a comment cannot create table scrollbars or collide with the screen edge.
- `Safety Block` must highlight the divider between Column 8 (`SI`) and Column 9 (`+ EL`) with a light neon green vertical rule.
- `Safety Block` has a structural group header row above computation cells 1-12: the first group spans cells 1-8, the `Entry Range` group spans cells 9-12, and the same light neon green vertical rule separates the groups.
- Safety Block cell formulas after Execute are: Cell 1 `DIAGRAM RG` = range-line RG; Cell 2 `+ CORR` = 0; Cell 3 `= TOT RG` = 1+2; Cell 4 `x K` = RK from Primary Computation selected correction; Cell 5 `= RG ENTRY` = 3*4 rounded to nearest 10 by Banker's Rounding; Cell 6 `CHG` = selected CHG; Cell 7 `VI` = selected safety altitude minus firing unit altitude; Cell 8 `SI` = low-angle site from VI and RG ENTRY; Cell 9 `+ EL` = Table F elevation; Cell 10 `= QE` = EL+SI; Cell 11 `Ti` = Table F fuze setting only for `MIN RG` rows; Cell 12 `DFT` = Table F `drift_mils` only for the lowest `MIN RG` row and highest `MAX RG` row.
- Safety Block `DFT` values display as left corrections with an `L` prefix, for example `L4`.
- Safety diagram/Safety-T final DF must use only visible Safety Block `DFT` cells; rows where Cell 12 displays `—` must not contribute hidden `rawDrift` into the safety envelope.
- Safety sidebar selection must list actual `Firing Point` records under each firing unit, matching the Chart sidebar. Selecting a firing point changes the active firing point and recomputes the corridor from that point when four safety corners exist.
- Selecting a Safety firing point with four safety corners available must persist AOL and corridor geometry from the Rounded GTL Ray.
- Automatic AOL changes must use the firing point/gun → Safety Center rounded bearing only; do not derive auto-centering from projection math, whole-zone traverse limits, or corridor AZ spans.
- SafetyPanel does not show manual `Center AOF` or `Execute Corridor` controls; corridor generation runs automatically when a selected firing point and four safety corners are available.
- Hub Safety detail modal header (`▶ SAFETY`) displays one single line: `Location : <point> Grid : <easting> <northing> Alt : <altitude> CHG : <dropdown> AOL : <mils>`.
- When SafetyPanel is embedded in the Hub Safety detail modal, do not duplicate that formation line inside the Information/Chart body.
- Standalone Classic Safety may keep the formation line in its top Information/Chart header because there is no surrounding `▶ SAFETY` modal header.
- The `CHG` dropdown is sourced from the available charge list and persists the selected value to `safetyConfig.formationCharge`.
- Safety Formation must not show `Fuze` controls in this panel.
- Safety Formation numeric values (`Alt`, `Grid`, and `AOL`) must use a contrasting numeric color, currently neon yellow, so they separate from location/status text.
- Safety Information must show an `Execute` button above `Reset`; Execute computes and saves the filled Safety Block values for the active firing point.
- Safety Block Execute is a Post-Occupation calculation when Primary Computation uses a correction: `+ CORR = 0` and Cell 4 `x K` uses the RK currently shown/selected in Primary Computation.
- Safety must not independently choose the latest registration correction; if Primary Computation has no correction RK, Cell 4 defaults to `1.0000`.
- When RK defaults to `1.0000`, Cell 4 source/comment must state `No correction selected; RK defaults to 1.0000`.
- Safety Block Execute loads Table F for the selected CHG, uses curve `0`, and fills cells 1-12 from Corridor Range Lines and firing point data.
- If a Safety Block `RG ENTRY` is just outside the loaded Table F range, table-derived values use the nearest Table F edge row instead of hiding the value; the cell comment must state the clamped Table F range used.
- Safety Block filled values persist in the separate `safety_block_executions` table, keyed by `scenario + Firing Point + CHG`; do not store execution snapshots inside `scenario.safetyConfig`.
- Safety config payloads must strip `safetyBlockExecutionsByPointCharge` and legacy `safetyBlockExecutions` before saving so large execution snapshots cannot cause payload-limit failures.
- Legacy `safetyConfig.safetyBlockExecutionsByPointCharge` and `safetyConfig.safetyBlockExecutions` may be read only as compatibility fallback; new Execute writes must use `safety_block_executions`.
- Safety Block snapshot signatures must use canonical semantic row identity and rounded geometry values; do not compare volatile row keys or raw floating-point values because that creates false `stale` states after reload.
- Legacy Safety Block snapshots created before canonical signatures may be treated as current only when their semantic range rows, `Firing Point`, `CHG`, and VI values still match the current model.
- Safety Block Execute must clear any pending delayed Safety autosave before persisting the execution snapshot so an older config payload cannot overwrite the newly saved block values.
- Safety Block must automatically execute when Firing Point, CHG, four safety corners, current diagram, and corridor rows are complete but the active `Firing Point + CHG` snapshot is missing or stale.
- Safety Block auto execute must use the same save path and persisted snapshot shape as manual Execute; manual Execute remains as a retry/force-refresh action.
- If Safety Block auto execute fails for a signature, do not retry the same signature in a loop; wait for FP, CHG, corners, diagram, or signature to change, or for the operator to press manual Execute.
- Primary Computation RK changes are part of the Safety Block signature; Hub Safety-T preview must auto-execute the active Safety Block when that RK context makes the current snapshot missing/stale.
- The selected CHG is persisted in `safetyConfig.formationChargeByPoint[firingPointId]`.
- Safety Block filled cells must carry a source/comment explaining the formula or data source and expose it in the UI through a compact comment box.
- Safety Block snapshots become stale when CHG, safety corners, corridor diagram, firing point, or corridor rows no longer match the saved execution signature; stale snapshots remain visible until Execute is pressed again.
- Safety Block table structure and row labels must remain visually stable after Execute; snapshot values fill existing cells but must not reshape the table.
- Safety Block header must not show a `Reset Value` button; block values are refreshed by executing the active Safety Block again.
- Safety Zone must not show the separate `C1 C2 C3 C4` corner status bar or `Zone complete` status text.
- Safety config payloads must not persist whole-zone `traverseLimits`; corridor geometry, per-box AZ labels, and range-line summaries are derived from the active diagram at render time.
- Per-box side AZ labels are chart-true from the GTL sketch: negative `atan2(d,r)` offsets subtract from AOF, positive offsets add to AOF. Left/right displayed direction follows the drawn GTL diagram shape and the chart-true ratio of lateral offset to range.
- Per-box side DF labels move opposite AZ using firing-unit deflection as the base: lower AZ produces higher DF, higher AZ produces lower DF.
- Corridor Data may include text fire-line summaries in the compact format `AZ #### - AZ #### MIN RG ####` or `AZ #### - AZ #### MAX RG ####`.
- Corridor Data must color `MIN RG` and `MAX RG` tokens differently; current convention is MIN RG lime and MAX RG neon-yellow.
- Corridor Data range-line rows include `MIN ALT` and `MAX ALT` columns. Until altitude computation is implemented, display deterministic dummy `MIN ALT` values in the `2xx` range and `MAX ALT` values in the `3xx` range.
- Corridor Data altitude values are keyed by range value; rows with the same RG must show the same `MIN ALT` and `MAX ALT` because they represent the same range.
- Corridor Data `MIN ALT` and `MAX ALT` values must use different colors; current convention is MIN ALT lime and MAX ALT neon-yellow.
- Corridor Data must mark the altitude value to use on each range line with a visible ring, not color alone: `MIN RG` rows ring `MAX ALT`; `MAX RG` rows ring `MIN ALT`.
- Safety diagram range labels must use the same selected altitude rule and the same RG-keyed altitude value as Corridor Data: `MIN RG` displays `MAX ALT`; `MAX RG` displays `MIN ALT`.
- Safety diagram side labels may show the drift correction stack under AZ/DF after Safety Block Execute: left of AOF uses the minimum positive Table F drift from executed block rows, right of AOF uses the maximum Table F drift, displayed only as the four-line stack `AZ ####`, `DF ####`, `+ L#`, `= ####`.
- Safety diagram side labels may auto-place vertically only as one complete four-line stack; never move the `+ L#` and `= ####` lines independently above `AZ/DF`.
- Safety diagram side label stacks must avoid overlapping corridor fill/edges, L/R labels, and other side label stacks when space allows.
- Safety diagram L/R arrows are geometric edge annotations inside the right-panel sketch: their endpoints point to the visible box edge, and both visual length and text value use the rounded chart-true offset/width from `atan2(d,r)` at that box's reference range.
- Corridor fire-line text must use exposed horizontal boundary intervals, not full box width when another connected box covers part of that boundary.
- For stair-step corridor shapes, a lower box `MAX RG` splits around the upper box overlap, for example `0697-0844 MAX RG 1850` and `1593-1654 MAX RG 1850`, while the upper box reports its own `0844-1593 MAX RG 2830`.
- `MIN RG` text also uses visible lower/near intervals so the minimum firing range remains clear without duplicate internal minimum rows.
- `MAX RG` sits above its owning box upper/far boundary.
- `MIN RG` sits below its owning box lower/near boundary.
- Range boundary labels must not be placed inside corridor box fill areas.
- Range boundary labels must not overlap the dashed AOF center line.
- Range boundary labels must not overlap AZ/DF side labels or L/R arrow labels.
- Range boundary labels use available empty space outside boxes and center themselves in that space when possible.
- Range boundary labels must remain visually attached to their owning visible corridor boundary segment; do not float labels into unrelated open canvas space.
- Labels may use a small horizontal shoulder immediately beside the owning boundary segment to avoid nearby text while remaining visually attached.
- `MIN RG` labels on exposed horizontal segments must not touch vertical corridor edges. If the exposed segment is too narrow for the text, move the label just outside the segment rather than crossing the vertical wall.
- A valid attached range label should try small vertical offsets near its owning boundary before it is hidden.
- Range labels that cannot be placed cleanly near their owning boundary segment should move to margin placement instead of being hidden; do not draw red dashed leader lines.
- `MAX RG` visible-boundary labels are mandatory under the same always-show rule as `MIN RG` labels.
- Do not change saved corridor geometry just to adjust display labels.

## How To Draw Safety-T

- Safety-T starts from every DF value currently available for the active executed Safety Block.
- Safety-T DF cells come only from Safety diagram final DF (`= ####`) display-model points.
- Add the AOF center `DF` point, such as `DF 4400`, when offset `0` lies between left and right Diagram DF points.
- Corridor Range Line endpoint points must be converted to final DF and used only to test block coverage; they must not create extra DF cells.
- Safety-T DF values must come from the shared chart-true Diagram display model; do not recompute Safety-T DF from row coverage.
- Safety-T segment coverage uses Diagram range spans built from the same visible boundary geometry as the right-panel Diagram. The primary coverage coordinate is raw `fromD/toD` because that is the Diagram X-axis; endpoint final DF remains metadata/debug and fallback only.
- Safety-T DF values must be derived from the same visible DFT-limited Safety diagram model; hidden drift from non-DFT rows must not narrow or shift the safe envelope.
- Draw the DF row first as the base row of adjacent equal-width blocks, sorted left-to-right.
- Example DF set: `4498 4479 4472 4424 4319 4313`.
- Do not consider `MIN QE` or `MAX QE` while drawing the first DF base row.
- After the DF row exists, evaluate `MAX QE` from left to right.
- Coverage means center-to-center of DF cells, not full-cell edge-to-edge.
- Each `MAX QE` block starts at the center of the first covered DF cell and ends at the center of the last covered DF cell.
- `MIN QE` and `MIN TI` use the same center-to-center span rule.
- Each adjacent DF pair creates one Safety-T segment. `MAX QE`, `MIN QE`, and `MIN TI` values are assigned to that segment only from the executed Diagram range span whose raw visual `fromD/toD` covers the segment midpoint; do not fill holes from neighboring blocks that do not cover the segment.
- If multiple `MAX RG` rows cover a segment, choose the lower `MAX QE` as the controlling upper limit. If multiple `MIN RG` rows cover a segment, choose the higher `MIN QE` as the controlling lower limit, and use that same row for `MIN TI`.
- Do not add a `MAX RG` endpoint to the DF row just to recover `MAX QE`; recover `MAX QE` by applying the visible Diagram range span to the existing Diagram DF segment.
- If a visible Diagram boundary implies a segment should have data but the active execution row/cell is missing, treat the Safety Block/Safety-T snapshot as stale or pending instead of inventing a value.
- Example: `298` must cover center `4498` to center `4479`; it must not shift right to cover `4479` to `4472`.
- Safety-T is not a strict table or a grid with all rows forced into identical columns.
- Safety-T is a free block diagram; solid block edges show which DF intervals each row covers.
- Safety-T blocks must touch vertically and horizontally where their computed edges meet; do not add visual gaps between adjacent blocks.
- Safety-T block borders must use a contrast color that cuts clearly against the dark panel background.
- Safety-T drawing should be centered inside its panel both horizontally and vertically when it fits; if it does not fit, keep it in the panel with internal scrolling.
- Safety-T floating row labels (`MAX QE`, `DF`, `MIN QE`, `MIN TI`) must use high-contrast colors against the dark panel background; do not use muted or low-opacity text for these labels.
- Safety-T fire-value highlight uses Primary Computation `CHG`, `DEFL ที่ใช้ยิง`, and `QE`; find the adjacent DF cell interval that contains DEFL, then highlight the two DF endpoints plus the `MAX QE` and `MIN QE` blocks that cover that interval only when CHG matches the active snapshot and QE is inside that safe envelope.
- Safety-T fire-value highlight is a green pulse/glow meaning the current fire value is inside the safe envelope; it is visual-only, box-only, must not glow text, and must not change Safety-T geometry, snapshot data, or persisted state.
- Safety-T must show an explicit verdict for the current fire solution against the active Safety Box: `SAFE · IN SAFETY BOX`, `UNSAFE · DEFL OUT`, `UNSAFE · QE LOW`, `UNSAFE · QE HIGH`, `UNSAFE · CHG MISMATCH`, `VERIFYING · RECALCULATING SAFETY`, `INVALID GTL`, or `NO SAFETY BOX`.
- Safety-T unsafe verdict is a red box-only pulse when the current fire value is outside the safe envelope: `DEFL OUT` highlights the nearest DF boundary; `QE LOW`/`QE HIGH` highlights the active DF interval plus controlling `MIN QE`/`MAX QE` blocks. Unsafe reason text is short and non-glowing.
- Stale signatures, missing current snapshots, diagram regeneration, or auto-execute pending state must show `VERIFYING · RECALCULATING SAFETY` and must not show green/red verdict glow until the current snapshot proves safe or unsafe.
- Safety-T must show a footer strip directly under the snapshot/drawing with `Left Limit` and `Right Limit`, sourced from the leftmost and rightmost displayed DF row values.
- The Safety-T panel lower border must align with the lower-left Safety Block panel lower border; both lower panels share the same bottom grid boundary.
- Hub right-column lower area is a merged `Safety - T` panel replacing the former `Fire Order` and `System Status` panels.
- Hub `Safety - T` reuses the active Classic Safety-T snapshot for the active firing point and charge; it must not create a second Safety-T data source.
- Hub `Safety - T` header actions are `Detail` and `Conduct Safety Area`; `Detail` opens the full Classic Safety panel in a 90vw by 90vh modal, scoped to the same active firing point.
- Hub `Safety - T` must not expose a manual `Execute` action; Safety Block values refresh through shared auto-execute or Classic Safety manual Execute only.
- Hub `Safety - T` live charge resolution is Primary Computation CHG first, then `formationChargeByPoint[active FP]`, then legacy `formationCharge`.
- Hub `Safety - T` preview must update automatically when the Primary Computation selected correction changes RK; it reuses the shared Safety Block execute path and persists the refreshed snapshot before rendering the new Safety-T values.
- Hub `Safety - T` preview must update automatically when Primary Computation CHG changes; it executes/loads the active `Firing Point + CHG` snapshot instead of reusing an older saved charge.
- Safety Block Execute snapshots are keyed by active `Firing Point + CHG`; changing CHG must not load another charge's saved values.
- If an old snapshot no longer matches the active signature, show it as stale and require Execute to refresh it.
- Some block edges will line up and some will be staggered or overlapped. This is expected and correct when the underlying range-line coverage differs.
- Row labels `MAX QE`, `DF`, `MIN QE`, and `MIN TI` are floating text aligned with their own row, not table cells.

## HUB DUAL View

- DUAL keeps independent left/right `Firing Unit`, mission, computation, and `Safety-T` contexts; changing one side must not overwrite the other side's context.
- Both sides share one Firing Chart and one Safety Area.
- Each side's `Safety-T` reads only the existing Safety Block execution snapshot for that side's active `Firing Point + CHG`; never use the opposite side's snapshot.
- Each DUAL side owns an auto-execute controller outside the Detail modal. When its selected Unit, shared FP, Primary CHG, RK/signature, corners, and diagram are ready, that side refreshes its missing/stale Safety snapshot after the standard debounce without waiting for Detail or Chart focus.
- LEFT and RIGHT auto-execute independently and may show their box-only SAFE/UNSAFE pulse at the same time. `focusedSide` controls Chart input only; it must not suspend the opposite side's Safety-T calculation or verdict.
- A DUAL side resolves the explicitly selected shared FP by ID and combines its coordinates with that side's selected Unit; legacy `point.firingUnitId` ownership must not replace the explicit pairing.
- DUAL keeps the just-computed execution as a side-local override keyed by Unit + FP + CHG + current signature so both previews update immediately. The override must never match another Unit, FP, CHG, or stale signature.
- DUAL auto-execute persists the execution snapshot but does not rewrite shared `formationCharge` Safety config. HUB and Classic retain their existing persistence behavior.
- Each DUAL side uses `CONTEXT → FIRING POINT/OBSERVER POST → CFF/TGT LIST → PRIMARY COMPUTATION → GUNLINE STATUS → LOG/SAFETY-T`. At the wide DUAL reference surface, allocate the side height as `10% / 15% / 15% / 25% / 15% / 20%`; narrower breakpoints may use content-driven rows. Keep `+FP` and `Hip Shoot` in the Firing Point header.
- The last DUAL side the user focuses/interacts with becomes the Chart input side and the context for Conduct Safety Area; default to LEFT. Remove the LEFT/RIGHT focus toggle and show a non-interactive `INPUT · LEFT/RIGHT` status instead.
- DUAL Safety-T shows point name, grid, altitude, CHG, and AOL on one header line; keep its diagram, verdict, and `LEFT LIMIT / RIGHT LIMIT` footer visible.
- DUAL Safety-T header matches other DUAL card headers (31px desktop, 44px mobile). Keep its metadata on one scrollable horizontal line inside the header at 11px or larger; title and Detail action stay fixed. Safety-T placeholders fill the card body.
- The final DUAL card is a side-local display toggle that defaults to `LOG` on mount and switches to `SAFETY-T` from its header title. LEFT and RIGHT modes are independent and are not persisted.
- DUAL Log is always scoped to the Firing Unit selected on that side, including for ADMIN/COMMANDER; it never exposes the all-unit/system scope. The normal card shows Timestamp, Target, Observer, and Action, while the expanded same-instance panel restores all seven Log fields.
- Hiding Safety-T behind Log is display-only. Side-local Safety auto-execution, snapshot/signature refresh, verdict context, and canonical persistence continue unchanged while Log is visible.
- DUAL Safety-T reads the side-local ACTIVE FP selected from shared FP records; never infer that selection or its badge from the normal HUB `firingUnit.activeFiringPointId`.
- In DUAL's shared Safety Chart, show all FP markers but hide the normal HUB FU entity marker/details; FP highlight derives from DUAL LEFT/RIGHT selections only. Before selecting a unit, the DUAL FP card may show all shared FP records.
- Keep DUAL Safety-T header metadata at 11px or larger on one line. When wider than its header slot, scroll only the metadata region horizontally; never shrink below 11px, clip a value, or move the title/Detail action.
- Safety-T block widths derive from the displayed values, not a fixed cell width; never ellipsize values. Preserve center-to-center DF coverage and scale the complete diagram to fit its region when needed, keeping the footer visible.
- Use the approved 11px `micro` token as the base size for Safety-T block values/row labels; the whole compact diagram may scale uniformly to fit its available region.
- DUAL Primary Computation uses the same compact geometry in CONTROL and MIRROR: five single-line control blocks, full-width correction plus RK/TK/DK, one eight-value output row (`CHT RANGE → ENTRY RG → TI → เวลาแล่น → CHT DF → DFT → DEFL ที่ใช้ยิง → QE`) and a compact footer. CONTROL retains editable controls; MIRROR renders the same geometry read-only.
- Keep `Initial Data` and the neon-green `ดูแผ่นบันทึกการยิง` action accessible from the DUAL Primary Computation footer; compact layout must not hide workflow actions.
- DUAL `GUNLINE STATUS` uses the exact side Unit + FP + Mission. CONTROL retains ADMIN/FDO operations; MIRROR displays the mirrored status read-only without changing Gunline state.
- Chart coordinate labels use at least the 11px `micro` token. When grid spacing is too tight, reduce label frequency evenly while retaining coordinate labels on both sides of each axis.
- DUAL shared-chart color overrides apply only to the selected LEFT/RIGHT firing-point markers (green/cyan); targets keep one shared color and unselected firing points keep their normal unit color.
- The `ONLINE / MET / NO MET` status footer is hidden only in DUAL; HUB and CLASSIC retain their existing footer.
- DUAL adds no persisted schema fields or new snapshot shape; continue using the existing canonical Safety configuration and Safety Block execution snapshot.

## Change Log

## 2026-11-18 | dual-log-safety-toggle | side-scoped operational log
- Added independent `LOG`/`SAFETY-T` display toggles to LEFT and RIGHT, defaulting to Log without persisting the display choice.
- Scoped each Log to its side's selected Firing Unit and kept Safety auto-execution active while the Log surface is visible.
- Kept the normal card compact at four Log fields and restored all seven fields when the same panel instance is expanded.

## 2026-11-10 | safety-four-digit-grid-input | shared corner input rule
- Applied the shared four-digit, right-padded military-grid input rule to manual Safety corner and pre-occupation coordinate fields without changing computed corridor geometry.

## 2026-11-09 | dual-safety-simultaneous-reactivity | independent side auto-execute
- Added side-local auto-execute outside Detail for both DUAL Safety-T cards, keyed by each side's Unit, shared FP, CHG, RK/signature context.
- Allowed both current side verdicts to pulse simultaneously and prevented Chart focus from gating Safety refresh.
- Kept DUAL's returned execution in a Unit/FP/CHG-scoped local override for immediate rendering without changing Safety formulas, geometry, API, or database schema.

## 2026-11-06 | dual-side-local-fp-and-full-width-cards | independent selection and Safety-T header
- Made DUAL FP activation side-local and browser-scoped by scenario/user while keeping shared FP edit records and normal HUB activation untouched.
- Required full-width DUAL rows/placeholders and a uniform-height Safety-T header with readable, horizontally scrollable metadata.
- Kept all shared FP rows available before unit selection and removed global FU/active marker emphasis from the DUAL Chart.

## 2026-11-06 | dual-value-first-layout | selector and Safety-T sizing
- Replaced the Firing Unit card with an unframed selector, routed Chart input to the last interacted side, and changed Safety-T metadata to one line.
- Required value-derived Safety-T cell widths without ellipses and retained center-to-center coverage while fitting the diagram and visible limits footer.
- Hid redundant Primary Computation selector headings and reallocated vertical room without reducing touch targets; no Safety data or snapshot schema changed.

## 2026-11-05 | dual-layout-refinement | side cards and compact Safety-T
- Specified the DUAL side card order, side-local unit selector, compact/no-scroll Primary Computation, and Safety-T header metadata plus visible limit footer.
- Recorded shared-chart selected-FP colors and the DUAL-only status-footer suppression; no Safety geometry, execution snapshot, or database shape changes.

## 2026-06-18 | safety-gtl-fan-box-envelope-v2 | top-wide fan cells
- Changed GTL Fan-Box Envelope generation to use angular side boundaries (`d = K * r`) so far/top range edges widen naturally with range.
- Kept connected-chain area maximization at 3 boxes with 2/1 fallback, while preserving Chart/Diagram/Range Line flow from the same near/far fan-box geometry.
- Bumped Safety Block signature to `safety-block-v13` and diagram layout to `gtl-fan-box-envelope-v2` so v1 snapshots recalculate.

## 2026-06-17 | safety-gtl-fan-box-envelope | replace rectangular unfold model
- Replaced the rectangular connected-strip corridor with the GTL Fan-Box Envelope: each box stores near/far left/right edges and renders as a quadrilateral.
- Updated Chart/Diagram/Range Line flow so visible boundaries use the fan-box geometry instead of a single `leftD/rightD` wall per box.
- Bumped Safety Block signature to `safety-block-v12` so rectangular-envelope snapshots recalculate.

## 2026-06-17 | safety-flow-chart-diagram-t-source | chart to diagram to safety-t
- Restored the right-panel Safety Diagram to unfold raw Chart corridor geometry from `r0/r1/leftD/rightD` instead of scaling box width from displayed `L/R` mil offsets.
- Added Diagram range spans as the Safety-T coverage source so `MAX QE`, `MIN QE`, and `MIN TI` follow the boundaries visible in the Diagram.
- Bumped Safety Block signature to `safety-block-v11` so v10 snapshots recalculate.

## 2026-06-17 | safety-t-final-df-coverage | max qe segment restore
- Changed Safety-T block coverage to use Corridor Range Line endpoint final DF intervals.
- Kept the DF row limited to visible Diagram DF points plus AOF center while restoring `MAX QE` over small Diagram DF segments such as `4507-4505`.
- Bumped Safety Block signature to `safety-block-v10` so v9 snapshots recalculate.

## 2026-06-17 | safety-t-visible-df-row-restore | endpoints only for coverage
- Restored Safety-T DF row construction to use visible Diagram DF points plus the AOF center DF point only.
- Corridor Range Line endpoints now act only as coverage data for `MAX QE`, `MIN QE`, and `MIN TI` assignment.
- Bumped Safety Block signature to `safety-block-v9` so endpoint-union snapshots refresh.

## 2026-06-17 | safety-t-endpoint-control-points | restore exposed max qe
- Safety-T DF control cells now use the union of diagram side-stack points and Corridor Range Line endpoints.
- Exposed shoulder `MAX RG` segments can now create their own `MAX QE` blocks even when their endpoints are not side labels.
- Bumped Safety Block signature to `safety-block-v8` so old Safety-T snapshots refresh with endpoint control points.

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
- Changed Safety-T envelope construction to assign `MAX QE`, `MIN QE`, and `MIN TI` per adjacent DF segment from rows that actually cover that segment.
- Removed the old bounded-gap fill rule as a source of truth; neighboring blocks cannot fill a segment unless their executed range-line row covers it.
- Required controlling values per segment: lower `MAX QE`, higher `MIN QE`, with `MIN TI` from the controlling `MIN RG` row.

## 2026-06-12 | safety-t-unsafe-red-pulse | outside envelope verdict
- Added red Safety-T unsafe verdict for `DEFL OUT`, `QE LOW`, and `QE HIGH`.
- Unsafe red pulse is box-only and shows a short non-glowing reason strip.

## 2026-06-12 | safety-t-live-chg-box-only-glow | Primary CHG drives preview
- Made Hub Safety-T prefer Primary Computation CHG for live preview/auto-execute, with saved per-FP charge as fallback.
- Required Safety-T fire-value highlight to run only when Primary CHG matches the active execution snapshot and to glow boxes only, not text.

## 2026-06-11 | safety-t-fire-value-highlight | QE/DEFL safe envelope pulse
- Added live Safety-T highlight from Primary Computation `DEFL ที่ใช้ยิง` and `QE`.
- Green pulse marks the active DF interval plus controlling `MAX QE` and `MIN QE` when the current fire value is inside the safe envelope.

## 2026-06-11 | safety-t-live-rk-auto-execute | preview refreshes on RK change
- Made Hub Safety-T preview auto-execute and persist a refreshed Safety Block snapshot when the Primary Computation RK context changes the active signature.
- Required Safety-T preview values to update from the same saved snapshot path as Classic Safety instead of waiting for a manual Execute.

## 2026-06-11 | safety-rk-primary-computation-source | RK follows mission correction
- Changed Safety Block RK source from latest matching registration correction to the RK currently selected/shown in Primary Computation.
- Required no Primary Computation correction RK to default Cell 4 to `1.0000`.

## 2026-06-11 | safety-block-post-occupation-rk | cell 4 uses registration RK
- Changed Safety Block Cell 4 `x K` from fixed `1.0000` to latest matching registration `RK`.
- Added missing-RK fallback `1.0000` with required warning comment and RK source in Safety Block signature.

## HUB/DUAL Safety Panel Expansion

- Safety-T panel ใน normal HUB และ DUAL ใช้ปุ่มขยายขวาสุดเช่นเดียวกับ operational panel อื่น และต้องขยาย component instance เดิมโดยไม่ execute, poll, subscribe หรือ persist ซ้ำ.
- การขยายเป็น display-only dialog เท่านั้น; Safety calculation, corridor geometry, execution signature, canonical `scenario.safetyConfig`, Safety snapshot และ side context ของ DUAL ต้องคงเดิม.

> Full Safety change log migrated to `TC/wiki/Agentic/safety/changelog.md` (2026-05-28).
> Append new Safety change-log entries there (newest at top), not here.
> Rule sections above remain the operational source-of-truth; mirror at `TC/wiki/Agentic/safety/safety-rule.md`.

## DUAL Mass Fire Safety Gate

- Common Survey / Common Azimuth confirmation เป็น explicit issue gate สำหรับ Mass Fire สองหน่วย และต้องตรวจว่าทั้งสอง FP มี grid, altitude และ AOL ก่อน commit.
- Confirmation นี้ไม่แทน Safety-T, danger-close, ammunition compatibility หรือข้อจำกัดความปลอดภัยอื่น; ทุกหน่วยยังใช้ snapshot/ข้อจำกัดของตนเอง.
- การยกเลิก Mass Fire ต้องเป็น group action เพื่อไม่ให้เกิด Fire Order ค้างเพียงหน่วยเดียว; ถ้ามี Record of Fire แล้วให้ block cancellation และใช้ lifecycle ที่ตรวจสอบย้อนหลังได้.
