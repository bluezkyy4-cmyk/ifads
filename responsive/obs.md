# Observer Responsive Web Behavior

## Purpose

`/observer` is the mobile-first responsive window for Observer users. It is a field-use surface modeled after the Gunline mobile header and fixed footer pattern, while preserving Observer backend permissions.

## Data Sources

- Observer context loads from `/api/observer/me`.
- Scenario and mission data load through `ScenarioProvider` using the mapped `scenarioId`.
- CFF, rounds, and status updates use existing mission endpoints and socket refresh behavior.
- The observer identity is locked by `ObserverUserMapping`; users cannot submit or mutate as another observer.
- Observer `own CFF` means the CFF observer record matches the active mapping: `cff.observerId === mapping.observerId`, with legacy fallback to `cff.observer.id`.

## Header

Header uses the Gunline-style two-line format:

- Line 1: `<observer.callSign> <observer.shortName || observer.name> <scenario.name>`
- Line 2: `ต. <observer grid> ความสูง <observer.altitude>`

The left side has a three-line menu button that opens the Observer list sidebar. The right side keeps `SYNC` and `ออก` actions. Buttons remain touch-first with at least 44px hit height.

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
  - Line 1.1: full-width high-contrast `WARNING ORDER`; the warning color fills the whole grid block.
  - Line 2: filled value only for `Target Location Method` such as `GRID`, `POLAR`, `SHIFT`, or `TARGET NUMBER`.
  - Line 3: method-specific CFF location cells.
  - Line 3.1: shift-only cells for `L/R`, `ADD/DROP`, and `U/D`.
  - Line 4: `Target Description`.
  - Line 5: `Size`.
  - Line 6: `Fuze`.
- `GRID` line 3 uses `GRID` and `ALT` cells.
- `POLAR` line 3 uses `DIR`, `RG`, and `VERT` cells.
- `SHIFT` line 3 uses `KNPT` and `DIR` cells, with Line 3.1 for `L/R`, `ADD/DROP`, and `U/D`.
- `ADJUST FIRE` missions append a final full-width `บันทึกผลการยิง` action row that opens the record modal. Matching Observer records can mutate; non-matching Observer records open the modal read-only.

## Left Sidebar

- The header menu button opens a left overlay sidebar sized for mobile and desktop.
- The sidebar is `CFF LIST` only and uses existing Observer scenario data.
- `CFF LIST` shows every CFF in the mapped scenario.
- Selecting a CFF updates the summary and closes the sidebar.
- Tapping the scrim or close button dismisses the sidebar without changing selection.

## Modal Behavior

- `CFF` opens centered `Warning Order`, then the locked Observer CFF form.
- The Observer `CALL FOR FIRE` form is scoped by `observer-cff-sheet` so responsive fixes do not change Hub or Classic CFF modals.
- On small screens the CFF sheet uses more viewport height, scrolls vertically, and keeps Transmission 1, Transmission 2, and Transmission 3 stacked in a single column.
- Grid, Polar, Shift, Target Description, Projectile, Fuze, Suppression, and Immediate Suppression controls collapse to touch-first rows/columns with at least 44px control height and no horizontal scroll.
- `Clear` stays in the form flow on mobile so it does not cover fields below it.
- `แก้ไข` opens the CFF edit modal only when the selected CFF observer matches the active Observer mapping.
- `บันทึก` opens the `บันทึกผลการยิง` record modal for `ADJUST FIRE` missions.
- The Observer `บันทึกผลการยิง` modal is `ผลการแก้` only and uses the existing `MissionRound` payload.
- Record rows render vertically in a `Record` section, sorted with the first round at the top.
- Each Record row is a full-width touch button with no inline action buttons. Tapping a row loads that record into the `Input` section.
- Record row display is compact and value-aware: `<นัดที่> <กส./ชนวน> <จำนวนนัดวงกลม> <แก้ทางทิศ value> <ทางระยะ value> <สกต. value>`.
- Filled correction values display direction plus numeric value when present, for example `2 - 3 - 4 รบ/ช.ไว ③ ซ้าย 20 เพิ่ม 100 สูงขึ้น 10`; side-only values remain visible, and blank corrections show `-`.
- Record rows use `formatFuzeLabel()` for Thai fuze labels such as `ช.ไว` and `formatCircledNumber()` for count labels such as `①` or `③`.
- The selected record is highlighted. Non-own/read-only users can select rows for viewing but mutation actions remain disabled.
- Record editor line contract:
  - Read-only line: `ผลการแก้ นัดที่`; the value is computed from the start round and `นัด`, for example start `2` with count `3` displays and persists `2 - 3 - 4`.
  - Line 1: `ประเภทการยิง` toggle/cycle and `นัด` stepper. The `นัด` numeric field is read-only and changes only through `-` / `+`.
  - Line 2: `กส.` and `ชนวน`.
  - Line 3: `แก้ทางทิศ`, `ทางระยะ`, and `สกต.` correction controls. Their toggles share the same width and selected values use distinct colors plus text labels.
- Correction value fields are numeric inputs and keep at least 44px touch height.
- Non-own `ADJUST FIRE` record modals show existing rows read-only and hide mutation controls.
- The record modal locks its action footer to the modal bottom with `บันทึกผลการยิง`, `ลบ`, and `END OF MISSION`.
- Footer `ลบ` deletes only the selected record and is disabled until a record is selected.

## Footer

The fixed footer has exactly three primary actions:

- `CFF`
- `แก้ไข`
- `บันทึก`

`แก้ไข` is disabled for CFF whose observer record does not match the active mapping. `บันทึก` is disabled only when the selected mission is not `warningOrder === ADJUST FIRE`; non-own Adjust Fire opens read-only.

## Permission Behavior

- Observer can see all CFF records in the mapped scenario.
- Observer can create CFF only as the mapped observer.
- Observer can edit CFF, add/update/delete rounds, and set EOM only when the CFF observer record matches `ObserverUserMapping.observerId`.
- Other CFF records remain visible; Adjust Fire record rows can be viewed read-only.
- Direct API mutation attempts against non-matching CFF return `403`.

## Refresh Behavior

- `ScenarioProvider` listens for mission and chart socket updates.
- The page keeps a polling fallback every 5 seconds.
- `SYNC` manually reloads the scenario data.

## Responsive Rules

- No horizontal scroll on 375px mobile width.
- Header and footer respect safe-area padding.
- Buttons, modal controls, inputs, and selects keep touch-friendly hit targets.
- Typography uses the FDC Chakra Petch token system; no Bootstrap or additional font framework is added.
