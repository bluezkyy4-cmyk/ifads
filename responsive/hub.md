# HUB Responsive Web Behavior

Central rule: [Responsive Web Rule — Display Surface Lock](../TC/wiki/Agentic/responsive-web.md)

## Reference Surface

- HUB desktop at CSS viewport width `1440px` and above is the locked reference surface. Responsive work must not change its geometry, density, typography, control sizes, or panel proportions unless the user explicitly requests a reference-surface change.
- Physical/Retina resolution is not the breakpoint source; use CSS viewport dimensions.
- Normal HUB desktop right column remains `30%` of the workspace and divides its available height as `CORRECTION 50% / SAFETY-T 30% / GUNLINE STATUS 20%`, excluding the two `8px` panel gaps. Gunline retains a minimum track height of `78px`; DUAL and stacked tablet/mobile flow are unchanged.

## Primary Computation

- These rules apply only to normal HUB `.hub-primary-computation-panel`; DUAL, Classic, Computation Detail, Observer mode, and the manual Chart Data panel keep their existing layouts.
- From `1200px` through `1439px`, the panel uses three control columns, a four-plus-three output grid, wrapped header content, and an internal vertical scroll owner when panel height is insufficient.
- Below `1200px`, normal HUB becomes a single-column page flow so Primary Computation receives the full content width. Other HUB panels preserve their content and workflow order.
- From `768px` through `1199px`, Primary Computation keeps three control columns, responsive correction content, four output columns, and touch targets of at least `44px`.
- Below `768px`, controls and output values use two columns; correction content and footer actions stack. Special Correction gun rows use two columns.
- Operational labels, values, and action text must remain visible without ellipsis at tablet/mobile breakpoints. Page-level horizontal scrolling is not allowed.
- Night/day state colors, charge-required glow, standard/Special Correction, Adjust Fire method, issued Fire Order, disabled state, computation values, API payloads, and Fire Mission Processing behavior remain unchanged.
- ADMIN/FDO เห็นปุ่ม `ยกเลิก EOM` ใน trailing header actions เฉพาะ exact Unit+FP ที่มี EOM; ปุ่มอยู่ก่อน Expand ซึ่งยังเป็น action สุดท้าย. Header ยอม wrap ต่ำกว่า baseline, action มีข้อความ+ไอคอนและ touch target อย่างน้อย `44px` ที่ touch breakpoints.

## FDO HUB Tablet Flow

- FDO HUB ที่ต่ำกว่า `1200px` เรียง Unit selector และทุก operational panel ลงเป็นคอลัมน์เดียวตาม DOM order: `FIRING POINT → CFF/TGT LIST → TARGET SUMMARY → FIRING CHART → PRIMARY COMPUTATION → CORRECTION → SAFETY-T → GUNLINE STATUS`.
- Column wrappers ใช้ layout-transparent flow ที่ breakpoint นี้ เพื่อให้ `CFF/TGT LIST` และ `PRIMARY COMPUTATION` เป็น independent rows ของ scroll surface โดยตรงและไม่ยุบตาม nested grid track.
- HUB surface เป็น vertical scroll owner ที่มี `height: 100%`, `min-height: 0` และ contained overscroll เพื่อให้เลื่อนถึง Panel สุดท้ายภายในพื้นที่ระหว่าง Scenario header กับ status footer; Panel/list ที่มี internal scroll คง ownership เดิม.
- Tablet ใช้ panel minimum heights ที่อ่านข้อมูลหลักได้และ expand action ขั้นต่ำ `44×44px`; ต่ำกว่า `768px` ใช้ลำดับเดียวกัน พร้อม safe-area ด้านล่าง. Desktop reference `≥1440px` คงสามคอลัมน์เดิม.

## Firing Unit Picker

- The normal HUB Firing Unit trigger and picker options show `Unit name / Call Sign` as the primary line and a muted secondary line for `AZ / DF / GUNS / MVV`.
- The secondary line may wrap on narrow screens without causing page-level horizontal overflow and remains visually subordinate in night and day themes.
- A non-empty HUB picker or DUAL Unit DDL choice opens the shared detail-only UNIT DETAIL form before applying selection. Desktop uses at most `80vw × 88dvh`; mobile is fullscreen with safe-area/internal form scroll. Close/cancel preserves the prior context, while Confirm saves a dirty edit before applying only the intended HUB/LEFT/RIGHT Unit.
- Full UNIT DETAIL modal uses `Section 20% / Record 20% / Detail 60%` above `1100px`; at `≤1100px` the same surfaces stack at full width.

## Observer Post Location

- Observer Post rows in HUB/DUAL keep visibility, clear ACTIVE coordinate, and Edit in the trailing action group. Clear has confirmation/loading/accessible text, retains saved positions, and expands to a `44×44px` target below `768px` without shrinking the record copy.

## CFF Inbox Attention

- Operational HUB and DUAL `CFF LIST` rows awaiting their first Fire Order show a compact `NEW CFF` tag inside the existing identity cell plus a system-neon-yellow row pulse; Observer mode, TGT LIST, and Classic are excluded.
- The tag does not add a table column or page-level horizontal overflow. Night/day themes retain readable contrast; `prefers-reduced-motion` replaces the pulse with a static neon yellow border/glow while preserving the text tag.

## Scenario Header And Status Footer

- Scenario header actions are a continuous, borderless visual strip separated by vertical rules. They remain semantic buttons with visible keyboard focus and retain their original actions.
- Socket presence appears in the shared `ONLINE / USERS / MET / NO MET` footer for HUB and CLASSIC instead of the header. DUAL suppresses this footer to return the full vertical workspace to its two side stacks and shared Chart.
- Below `768px`, header actions retain a `44px` touch target and both header/footer respect safe-area insets without causing page-level horizontal overflow.

## Expandable Panels

- Every operational panel in normal HUB and DUAL has a rightmost icon-only expand control. Observer mode, Classic, Unit selector surfaces, panels already embedded inside a modal, and Firing Plan demo surfaces are excluded.
- Expansion reuses the same mounted panel instance in a fixed dialog layer; it must not duplicate polling, socket listeners, chart instances, computation effects, input drafts, selection state, or scroll ownership.
- Desktop expansion uses `92vw × 88dvh`. Below `768px`, it uses `100vw × 100dvh` with safe-area padding and internal scrolling where the panel content requires it.
- The expanded panel uses modal-stack body locking, focus trapping, `Escape`, backdrop close, and focus return. Workflow modals opened from it remain above the expanded panel and return focus into the expanded surface when closed.
- Existing header actions remain in their current order; the expand/minimize icon is always the final action. Expanded and mobile actions use touch targets of at least `44px`.
- Panel header buttons and action-like addons form one right-aligned trailing group so no distributed free space separates them from expand/minimize. The expand/minimize control is always square: `24×24px` on the dense desktop header and `44×44px` at touch breakpoints or while expanded.
- Expansion is display-only. It must not alter API calls, payloads, permissions, calculations, Fire Order/Safety snapshots, polling intervals, or persisted state.

## Record of Fire Workspace

- The `บันทึกผลการยิง` modal keeps `ผลการตรวจ`, `ผลการแก้`, and `ตำบลระเบิด` in a three-panel desktop workspace by default.
- A rightmost header action may hide/show `ตำบลระเบิด`. While hidden, the two remaining panels consume the released width in their original normalized `5:9` proportion; saved round and explosion-plot data remain unchanged.
- At `1100px` and below, visible workspace panels remain a one-column flow whether the burst-location panel is shown or hidden.

## Gunline FIRE Confirmation

- `GUNLINE STATUS` keeps only the per-user `ควบคุมปืน` switch in the panel header; when ON, an authorized operator can toggle a gun `READY ↔ HOLD` on behalf of its Gun User. RESET is removed from the UI and group `HOLD / FIRE` actions share the footer equally.
- Desktop gun cards are about 20% shorter. Below `1440px` or on coarse pointers, Gun Control/HOLD/FIRE and gun cards retain at least `44px` touch targets, wrap progress inside the panel, and never create page-level horizontal overflow.
- Observer waiting/received banners use text plus color, `aria-live`, safe-area aware fixed footer spacing, and keep saved Record rows editable while only the new draft is locked.

## DUAL Mass Fire Group Control

- After Mass Fire issue, the central Firing Chart footer uses two rows: the existing equal-width `เปิด Firing Sheet รวม / ยกเลิกทั้งกลุ่ม` actions, then a full-width `FIRE` action. Every control keeps a minimum `44px` target; disabled FIRE uses a dark neutral treatment while READY uses neon red with black text.
- `เปิด Firing Sheet รวม` opens one modal with horizontally scrollable `LEFT / RIGHT / HIGHER` tabs. The active tab uses text, border, and color rather than color alone; socket refresh preserves the current tab, Higher remains read-only, and authorized Lower sheets retain their evidence action column.
- Narrow viewports keep overflow inside the tab strip and Firing Sheet record surface. The footer never creates page-level horizontal overflow and the chart yields only the two explicit action rows.

## Entity Relationship Viewer

- HUB/DUAL/Classic วาง `ENTITY` ต่อจาก `UNIT DETAIL` สำหรับ `ADMIN/FDO`; `COMMANDER` ใช้ dedicated route `/commander/scenario/:id/entity`. XO และ role อื่นไม่เห็น entry point.
- Modal ใช้ `92vw × 88dvh` บน desktop และ fullscreen พร้อม safe-area ต่ำกว่า `768px`; modal body เป็น scroll owner และต้องไม่ทำให้ page-level horizontal scroll.
- Desktop เริ่มด้วย Graph; mobile เริ่มด้วย List/Tree ที่พับได้. ทั้งสองมุมมองใช้ model เดียวกันสำหรับ `UNIT → FP → TARGET/CFF ← OBSERVER`.
- Graph ใช้ deterministic SVG สี่คอลัมน์ `UNIT | FP | TARGET/CFF | OBSERVER` และ internal pan-by-scroll. ทุก node selection แสดง path สุดทางทั้งสองฝั่งโดยไม่ไหลไป target พี่น้อง. List เป็น keyboard-accessible fallback. Node สูง `56px`, แสดงชื่อ/รายละเอียดไม่เกิน 2 บรรทัดพร้อม ellipsis/title และ action ทุกตัวมี touch targetอย่างน้อย `44px`.
- Graph/List รองรับ transient preview จาก fine-pointer hover และ keyboard focus โดยใช้ highlight เหมือน click แต่ไม่เปลี่ยน Detail Panel หรือ persistent selection; pointer/focus ออกแล้วคืน selection เดิม, inline edit ล็อก path และ touch ใช้ tap ตามเดิม.
- Node ไม่แสดง type ซ้ำกับหัวคอลัมน์. `O` และ `NEW` เป็น absolute badge มุมขวาบนที่ไม่กินพื้นที่ layout; `O` มี accessible name/tooltip `ORPHAN`. `NEW` อยู่ 5 นาทีจาก server `createdAt`.
- Desktop คง detail rail เป็น panel ขวา. Graph/List ใน panel ซ้ายวัดพื้นที่จริงแล้วกระจายสี่คอลัมน์ให้เต็ม canvas โดยไม่เหลือโซนว่าง; ถ้าแคบกว่าความกว้างขั้นต่ำให้ scroll ภายใน. Inline form สำหรับ ADMIN/FDO/COMMANDER มี Save/Cancel, inline error และ remote-update warning. Scenario socket refresh อัปเดต nodes/edges โดยไม่ปิด surface หรือ reset filter/selection/dirty fields.
- Graph zoom bar อยู่เหนือ internal scroll และไม่เลื่อนไปกับ canvas: รองรับ `50–160%`, reset `100%` และ `FIT`. ขณะเลื่อนลง exact active path จาก click/hover/focus ต้อง follow เข้ามาเห็นพร้อมเส้นที่คำนวณตาม node ใหม่; active node หลายตัว compact ต่อคอลัมน์และอยู่เหนือ dimmed nodes โดยไม่กระทบ List view หรือ panel ขวา.
# ENTITY history rail (2026-11-15)

ENTITY node activity uses a compact lower-right timestamp. The canonical right detail rail remains reserved and scrolls its current record plus newest-first HISTORY; mobile keeps the existing stacked rail and 44 px controls.

HISTORY entries are single-line rows without individual underline separators. Event/context text truncates safely while time stays visible; storage metadata such as `BACKFILLED` is never shown.

ENTITY graph draws `UNIT → FP` from current Unit activation, so one FP may receive multiple Unit edges. Creator ownership and Mission setup must not add visual Unit edges; active-unit lists wrap safely in the right detail rail.

# Unit Activity Log

- HUB เพิ่ม `LOG` ต่อจาก `FIRING TABLE`; dialog desktop `92vw × 88dvh`, mobile fullscreen พร้อม safe-area และ scroll owner ภายใน.
- DUAL การ์ดสุดท้ายสลับ `LOG`/`SAFETY-T` แยก LEFT/RIGHT และ default เป็น LOG. Log scope ตาม Unit ที่เลือกของฝั่งนั้นเท่านั้นและห้ามใช้ selection ข้ามฝั่ง.
- การ์ดปกติแสดง `Timestamp | Target | Observer | Action`; expanded panel instance เดิมแสดงครบ 7 fields โดยรักษา search/scroll/realtime state.
- Log table จัดทุก field กึ่งกลาง, แสดง Action เป็นข้อความล้วน และสลับสี Target ตาม contiguous group โดยยังคง internal horizontal scroll ที่ viewport แคบ.

## DUAL Side Navigation And Alerts

- LEFT/RIGHT มี Destination FDC DDL อยู่เหนือ Unit selector และจำค่าแยกฝั่งต่อ scenario/user. ทั้งสองแถวใช้ label ซ้ายกว้าง 25% (`เลือกศอย.`, `เลือกหน่วยยิง`) จัดกึ่งกลาง และ DDL ใช้พื้นที่ขวา 75%. ค่า FDC เป็น destination inbox context สำหรับ `NEW CFF` glow และ persistent CFF alert เท่านั้น; ไม่เปลี่ยน Unit/FP, ไม่เขียน Fire Station และไม่กรอง CFF อื่นออกจากรายการ.
- LEFT/RIGHT สลับ `FIRING POINT | OBSERVER POST` จากชื่อ panel ได้อิสระและเริ่มที่ Firing Point; Observer Post ใช้ order, Edit และ per-user Chart visibility ชุดเดียวกับ HUB.
- CFF/TGT row ในแต่ละฝั่งมี per-user eye control สำหรับ marker บน Firing Chart กลาง โดยไม่ลบ record หรือ unlink mission; entity เดียวกันสะท้อนสถานะตรงกันทั้งสองฝั่ง.
- CFF ที่เลือกจาก LEFT/RIGHT ต้องแสดงแดงนีออนพร้อมกันบน Firing Chart กลาง; selection ซ้ำใช้ marker เดียว, hover ฝั่งอื่นห้ามลด selected glow และ hidden preference เดิมยังมีสิทธิ์สูงกว่า highlight.
- CFF Detail ของ HUB/DUAL modal และ Classic rail ใช้ single surface พร้อมเส้นแบ่งทุก field/section. ต่ำกว่า `768px` field grid เรียงหนึ่งคอลัมน์, modal ใช้ safe-area/internal scroll และ action/control สำคัญสูงอย่างน้อย `44px`.
- HUB Command Alert Deck อยู่กึ่งกลาง viewport และ background fade/blur ทั้ง workspace. Card รองรับ safe-area, internal overflow, keyboard/reduced-motion และคง touch target ขั้นต่ำ `44px`; viewport ต่ำกว่า `768px` ลด signal rail/paddingแต่ไม่ตัดข้อความสำคัญ.
- DUAL Command Alert Deck ใช้ visual เดียวกันแต่ `position:absolute` ภายใน LEFT/RIGHT side, ห้ามล้ำ Firing Chart/อีกฝั่ง และกัน click-through เฉพาะ side. CFF/Observer route exact Destination FDC; Fire Order/หลักฐาน/READY/FIRE route exact Unit และ FP เมื่อมี. ถ้าสองฝั่ง match context เดียวกันให้แสดงเฉพาะ side ที่ focus.
- Deck ซ้อน 3 ชั้นพร้อม overflow count, เรียงเก่าสุดก่อน และให้ card หน้าเป็น interaction target เพียงใบเดียว. HUB/DUAL ไม่แสดง FIRE flash ซ้ำกับ persistent card; Classic/Observer surface ไม่เปลี่ยน.

## DUAL Compact Operations Stack (2026-11-22)

- At the wide DUAL reference surface, each LEFT/RIGHT side uses six rows in this order and proportion: `Context 10% / FP or Observer 15% / CFF or TGT 15% / Primary Computation 25% / Gunline Status 15% / Log or Safety-T 20%`. Below `1440px`, rows become content-driven and the whole side remains the vertical scroll owner.
- Context uses `30% label / 40% selector / 30% MIRROR-CONTROL` across the side width. Its three labels are `เลือก ศอย.`, `เจ้าหน้าที่`, and `หน่วยยิง`; dense desktop rows are approximately 25% shorter, while touch breakpoints restore at least `44px` controls.
- FP and CFF records use compact desktop rows approximately 30% shorter. FP metadata remains on one line with internal ellipsis/title; mobile restores touch-safe row/actions without page-level horizontal overflow.
- CONTROL and MIRROR Primary Computation share the same compact geometry. The eight outputs occupy one wide row in the order `CHT RANGE / ENTRY RG / TI / เวลาแล่น / CHT DF / DFT / DEFL ที่ใช้ยิง / QE`; narrow viewports reflow to two columns. `ดูแผ่นบันทึกการยิง` is a compact neon-green action.
- Primary Computation stretches to the full panel body with five exactly equal visual rows. Correction spans two parent tracks and splits them with the same parent gap, keeping Correction and RK/TK/DK equal to Controls, Outputs, and Footer.
- `GUNLINE STATUS` is present on both sides and resolves that side's exact FDC + Unit + FP + Mission. It renders one equal column per gun status record in a single horizontal row while keeping each gun/status card two lines; a six-gun Unit therefore renders six columns. CONTROL permits `ควบคุมปืน` for ADMIN/FDO against the exact selected FDC and its Unit subtree; MIRROR remains read-only but keeps the switch visible and disabled with a reason. Incomplete context and EOM also disable rather than hide it. The preference is independent for LEFT/RIGHT. The final `LOG/SAFETY-T` card moves Log Search and Refresh into its header and keeps the record body as a single surface.
- DUAL alone hides the `ONLINE / USERS / MET / NO MET` footer; HUB and CLASSIC remain unchanged.

## DUAL FDC Workspace Mirror (2026-11-20)

- Context toolbar ใช้สองคอลัมน์: ซ้ายวาง `เลือกศอย.` ด้านบนและ `เลือกหน่วยยิง` ด้านล่าง; ขวาเป็น `MIRROR/CONTROL + status` ที่คร่อมสองแถวและสูงเท่ากับ selector stack ทั้งก้อน.
- Mobile คงโครงสองคอลัมน์นี้ โดย selector แต่ละแถวและครึ่งหนึ่งของแผง Mode สูงอย่างน้อย `44px`; control ต้องไม่สร้าง horizontal overflow และ status ที่ยาวใช้ ellipsis พร้อม `title`.
- เลือก FDC ที่ผูก FDO แล้วเริ่มที่ MIRROR; LIVE แสดง source surface, OFFLINE แสดงอายุ snapshot ล่าสุด, legacy FDC ที่ไม่มี owner ใช้ CONTROL เท่านั้น.
- MIRROR ปิด mutation controls ทั้ง side แต่คง read-only CFF detail, Log และ chart rendering; switching กลับ CONTROL ต้องใช้ context ที่เห็นอยู่เป็นจุดเริ่มและไม่แก้ฝั่งตรงข้าม.
- MIRROR Primary Computation ใช้ single-line black blocks ขอบ olive บางแทน disabled DDL; method ใน header เป็นข้อความลอยไม่มีกรอบ. Base block ไม่มี glow และใช้ glow เฉพาะ Correction กับ firing outputs ที่ active (`ENTRY RG`, directional correction, `DEFL ที่ใช้ยิง`, `QE`, และ `TI` สำหรับ time fuze) โดยสีตาม panel state; reference fields, RK/TK/DK และ directional correction ที่ inactive ไม่ glow. MIRROR ใช้ geometry/output order เดียวกับ CONTROL และต่างกันเฉพาะ read-only interaction. Viewport แคบ reflow ได้แต่ข้อความยังคงบรรทัดเดียวด้วย ellipsis/title และห้ามสร้าง page-level horizontal overflow.
