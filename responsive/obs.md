# Observer Responsive Web Behavior

## Purpose

`/observer` is the mobile-first responsive window for Observer users. It is a field-use surface modeled after the Gunline mobile header and fixed footer pattern, while preserving Observer backend permissions.

## Data Sources

- Observer context loads from `/api/observer/me`.
- Scenario and mission data load through `ScenarioProvider` using the mapped `scenarioId`.
- CFF, rounds, and status updates use existing mission endpoints and socket refresh behavior.
- The observer identity is locked by `ObserverUserMapping`; users cannot submit or mutate as another observer.
- Observer `own CFF` requires an active mapping and matching Scenario and Observer identity. Accept legacy `cff.observer.id` when the top-level id is absent; missing or conflicting ids fail closed. Accounts mapped to the same Observer share OWN records.

## Header

Header uses the Gunline-style two-line format:

- Line 1: `<observer.callSign> <observer.shortName || observer.name> <scenario.name>`
- Line 2: `ต. <observer grid> ความสูง <observer.altitude>`

The left side has a three-line menu button that opens the Observer list sidebar. The right side keeps `SYNC` and `ออก` actions. Buttons remain touch-first with at least 44px hit height.

The identity/grid block between those actions is a button. Pressing it opens the Observer profile and position manager; the pencil cue is visible but the complete block remains the touch target.

## Observer Profile And Positions

- An Observer user may edit only the Observer record mapped to the current account: `callSign`, `name`, and `shortName`.
- One Observer can store multiple named positions. Each position stores Easting, Northing, and optional altitude.
- The first saved position becomes `ACTIVE` automatically. After that, `ACTIVE` changes only through the explicit position-row action.
- The selected position is shown with both an `ACTIVE` label/check and the lime state color; state must never rely on color alone.
- Activating or editing the active position mirrors its grid and altitude to the legacy Observer location fields so Chart and existing computation consumers continue to use the current position.
- A new CFF snapshots the position that is active when the CFF is submitted. Switching positions later does not rewrite a previously submitted CFF.
- The position manager uses a single-column mobile flow, internal modal scrolling, visible labels, shared four-digit `GridCoordinateInput`, and touch targets of at least 44px.
- The profile manager is one continuous modal surface. Identity, position editing, position rows, and the empty state use spacing and internal dividers rather than nested cards, boxed sub-surfaces, or competing background fills.

## Main Content

- `Unit Detail` card is not rendered.
- The first content block is a single `TARGET & CFF SUMMARY` surface.
- `CFF LIST` is not duplicated in main content; it lives in the left sidebar.
- `TARGET & CFF SUMMARY` reflects the selected CFF from the sidebar.
- The summary surface must not contain nested cards or boxed field grids.
- The summary surface uses grid block rows. Each line is one grid row inside the same surface, with internal dividers only.
- Summary grid cells center labels, values, badges, and action controls within each block so the content stays in the middle band of the surface.
- Summary grid lines are displayed in this order:
  - Line 0: inline `Target Number : <targetNumber>`; fallback is `CFF#` when no target number exists.
  - Line 1: two cells: `TO` and `FROM`.
  - Line 1.1: full-width `WARNING ORDER` with a solid red surface, red border, and black text for every warning-order value. This styling is scoped to the Observer summary and does not change CFF modals or FDO surfaces.
  - Line 2: filled value only for `Target Location Method` such as `GRID`, `POLAR`, `SHIFT`, or `TARGET NUMBER`.
  - Line 3: method-specific CFF location cells.
  - Line 3.1: shift-only cells for `L/R`, `ADD/DROP`, and `U/D`.
  - Line 4: `Target Description`.
  - Line 5: `Size`.
  - Line 6: `Fuze`.
- `GRID` line 3 uses `GRID` and `ALT` cells.
- `POLAR` line 3 uses `DIR`, `RG`, and `VERT` cells.
- `SHIFT` line 3 uses `KNPT` and `DIR` cells, with Line 3.1 for `L/R`, `ADD/DROP`, and `U/D`.
- OWN `ADJUST FIRE` missions append a final full-width `บันทึกผลการยิง` action row. Non-own records are not displayed or opened.
- An `END_OF_MISSION` selection replaces that action with the full-width red `จบภารกิจ` label. The label and viewport remain static with no red glow, shadow, or pulse.

## Left Sidebar

- The header menu button opens a left overlay sidebar sized for mobile and desktop.
- The sidebar is `CFF LIST` only and uses existing Observer scenario data.
- `CFF LIST` and its count show OWN CFF only, newest CFF number first. The server filters both mission lists and scenario snapshots; the client filters again before rendering or building CFF choices.
- Selecting a CFF updates the summary and closes the sidebar.
- Tapping the scrim or close button dismisses the sidebar without changing selection.

## Modal Behavior

- `CFF` opens centered `Warning Order`, then the locked Observer CFF form.
- The Observer `CALL FOR FIRE` form is scoped by `observer-cff-sheet` so responsive fixes do not change Hub or Classic CFF modals.
- On small screens the CFF sheet uses more viewport height, scrolls vertically, and keeps Transmission 1, Transmission 2, and Transmission 3 stacked in a single column.
- Grid, Polar, Shift, Target Description, Projectile, Fuze, Suppression, and Immediate Suppression controls collapse to touch-first rows/columns with at least 44px control height and no horizontal scroll.
- `Clear` stays in the form flow on mobile so it does not cover fields below it.
- `บันทึก` opens the `บันทึกผลการยิง` record modal for `ADJUST FIRE` missions.
- The Observer `บันทึกผลการยิง` modal is a three-step sequential surface: save the current actual-shot observation, choose the next firing action, then review/edit the derived correction. Observation is persisted first as an observation-only record; direction uses opposite side × OT Factor with Round Half to Even, while range and burst use the existing opposite-side mappings. Every enabled correction axis is sent without an operational ON/OFF switch.
- The observation step stores only the three observed values. The later correction step persists blank enabled axes as canonical zero values while time-fuze-disabled axes remain null; the legacy History editor is unchanged.
- The direction correction row shows a centered small neon-red baseline formula from the saved observation and OT Factor, such as `ซ้าย 5 × ฟตม. 2.8 → ขวา 10`; editing the correction does not change that saved observation.
- The current operational surface is keyed by the actual shot just fired. It saves that observation first, then derives the next correction only after the final shot in the group. History may project one row per actual shot without splitting the persisted grouped command.
- Observer FIRE state is integrated into the `บันทึกผลการยิง` trigger and the modal save button instead of a separate banner. Both controls use a primary action label plus a Thai status line; the trigger remains operable while waiting so saved records can be reviewed or edited, while only a new correction save is disabled until the required FIRE arrives.
- The modal body is one continuous surface. `Record`, `Input`, and the sticky footer use horizontal divider lines instead of separate bordered cards or floating section backgrounds.
- The operational modal shows one current Record only. A separate `ประวัติ` action opens saved actual shots in the legacy read-only-first editor; closing history restores the current workflow without creating a future placeholder.
- The next-action modal is titled `การปฏิบัติต่อไป` and contains only the firing-action toggles plus a neutral black `บันทึกหลักฐานฯ` action for AF. It never renders shell, fuze, or shot count. The evidence action always opens; when no fired record is eligible, the calculator shows an explicit empty state. A calculated result becomes an editable correction draft with separate actions for `บันทึกหลักฐานฯ` and `บันทึกหลักฐานฯ + จภ.`.
- Observation-only records remain available to Record Evidence with their stored actual-shot labels but never advance the next correction number.
- Observer history expands a grouped command for presentation only, for example stored `3 - 4 / ②` may render actual shots 3 and 4. Both entries still reference the same persisted command and must not split its Firing Sheet or Gun evidence.
- The Record Evidence modal owns its scrolling below 1100px, fits within `96dvh`, preserves 44px controls and safe-area padding, and must not create horizontal page overflow. The pulse belongs to the action box only and is disabled when reduced motion is requested.
- History rows render vertically, sorted with the first round at the top.
- Each history row is a full-width touch button with no inline action buttons. Tapping a row opens its read-only detail before editing is explicitly enabled.
- Record row display is compact and value-aware: `<นัดที่> <กส./ชนวน> <จำนวนนัดวงกลม> <สถานะผลการตรวจ> <แก้ทางทิศ> <ทางระยะ> <สกต.>`. A grouped correction projects one row per actual shot with `บันทึกแล้ว / กรอกได้ / รอ FIRE`.
- Filled correction values display direction plus numeric value when present, for example each of rows `2`, `3`, and `4` may display the shared `รบ/ช.ไว ① ซ้าย 20 เพิ่ม 100 สูงขึ้น 10`; side-only values remain visible, and blank corrections show `-`.
- Record rows use `formatFuzeLabel()` for Thai fuze labels such as `ช.ไว` and `formatCircledNumber()` for count labels such as `①` or `③`.
- The selected OWN record is highlighted. Losing ownership closes the modal, discards its draft and clears the selection before selecting another OWN record.
- History editor line contract:
  - Do not render a separate read-only `ผลการแก้ นัดที่ / นัดที่` zone above the editor.
  - Line 1: `ประเภทการยิง` toggle/cycle and `นัด` stepper. The `นัด` numeric field is read-only and changes only through `-` / `+`.
  - Line 2: `กส.` and `ชนวน`.
  - Line 3: `แก้ทางทิศ`, `ทางระยะ`, and `สกต.` correction controls. Their toggles share the same width and selected values use distinct colors plus text labels.
- Correction toggles use the same green for `ซ้าย / เพิ่ม / สูงขึ้น` and the same red for `ขวา / ลด / ต่ำลง`; labels remain visible and cycle behavior stays unchanged.
- Correction value fields are numeric inputs and keep at least 44px touch height.
- Non-own record modals cannot be opened. All edit/save/delete/EOM actions require current ownership.
- The operational footer exposes only the action for the current stage. The history footer returns to the current workflow; it does not create a correction or end the mission.
- Footer `ลบ` deletes only the selected record and is disabled until a record is selected.

## Footer

The fixed footer has exactly two full-width rows:

- `แผ่นบันทึกการยิง`
- `ส่งคำขอยิงใหม่`

The footer does not expose `แก้ไขคำขอยิง`. `แผ่นบันทึกการยิง` requires an OWN `ADJUST FIRE` or `FIRE FOR EFFECT` selection; the new-CFF action remains available independently. Both rows preserve safe-area padding, at least 44px touch height, and no horizontal overflow at 375px.

## Permission Behavior

- Observer can see only OWN CFF records. Direct mission reads and mutations against other owners return the same `404` as missing records.
- Observer can create CFF only as the mapped observer.
- Observer can edit CFF, add/update/delete rounds, and set EOM only when the CFF observer record matches `ObserverUserMapping.observerId`.
- A central authenticated route allowlist permits only Observer self-service, OWN CFF/records, account/session self-service and form reference data. Reports, computed outputs and aggregate business endpoints return `403`.
- Observer responses omit Fire Order, computed mission/round data and technical reports. Observer round updates preserve existing computed data on the server.
- Profile/position endpoints resolve ownership from the authenticated `ObserverUserMapping`; a position id belonging to another Observer returns `404` and cannot be activated or edited.

## Refresh Behavior

- Observer sockets never join the scenario payload room. `observer:refresh` contains only `eventId` and `scenarioId`; it triggers the existing deduplicated snapshot refresh queue. Presence uses a separate room.
- Visible pages poll scenario and mapping every 5 seconds while offline; reconnect and visibility restore reload the mapping and permitted snapshot.
- `SYNC` manually reloads scenario and mapping. `observer:access-changed` immediately clears old context before reloading the mapping. Requests from an old scope cannot restore stale state.

## Responsive Rules

- No horizontal scroll on 375px mobile width.
- Header and footer respect safe-area padding.
- Buttons, modal controls, inputs, and selects keep touch-friendly hit targets.
- Typography uses the FDC Chakra Petch token system; no Bootstrap or additional font framework is added.
- At every breakpoint the Observer firing-result workflow uses centered `80vw × 60dvh` surfaces with an internally scrolling body and safe-area footer. The `การปฏิบัติต่อไป` modal uses a 2×2 firing-type selector at 375px plus a full-width neutral-black `บันทึกหลักฐานฯ` action. Shell, fuze, and shot count remain the centered-label first row of the correction step, followed by `ส่งผลการแก้`.
- Record Evidence is selected from the next-action modal and returns to an editable correction step. Both `บันทึกหลักฐานฯ` and `บันทึกหลักฐานฯ + จภ.` remain at least 44px tall and fit at 375px. The summary `บันทึกผลการยิง` button pulses for an unacknowledged FIRE-confirmed shot until the modal opens; reduced motion uses a static glow.
- Repeat Fire also enters the correction step before save: shell and fuze are locked to the previous firing evidence, shot count remains editable, correction-axis controls are hidden, and the persisted repeat record carries null corrections.
- Below `768px`, retain the same centered single-column sequence with internal scrolling and safe-area footer. Only the next-action and Record Evidence workflows may open nested modals.
- Grouped commands remain one persisted correction while observations are independently persisted per actual shot. The next-action modal appears only after every shot in that group has an observation.
