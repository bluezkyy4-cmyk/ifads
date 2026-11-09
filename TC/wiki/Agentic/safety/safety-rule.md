---
tags: [agentic, mirror, safety]
source: TC-3-09.81
---

# Safety Rule (Mirror)

> **Root source-of-truth:** `SafetyRule.md` (rule sections) — page นี้ mirror + cross-link
> **Change log migrated to:** [[changelog|Safety Rule — Change Log]] (append-only ต่อที่นี่)

Root rule record สำหรับ Safety UI, Safety corridor geometry, และ Safety diagram behavior เมื่อแก้ Safety UI/corridor/diagram ต้องอ่าน `SafetyRule.md` ก่อน และ append entry ใน [[changelog|Safety changelog]]

## Hub / Classic Parity

- Hub และ Classic เป็น first-class Safety workflow ทั้งคู่; Hub ต้อง compute/persist canonical Safety state เอง ไม่ใช่ read-only mirror ของ Classic
- Hub Safety action ใด ๆ ที่เปลี่ยน safety corners, active FP, charge, หรือ diagram ต้อง compute/persist `scenario.safetyConfig` shape เดียวกับ Classic
- XO Hip Shoot reuse canonical active-FP Safety action เดียวกับ Hub; สิทธิ์เขียนของ XO จำกัดเฉพาะ `scenario.safetyConfig`, Scenario ที่ map และ Firing Unit/Firing Point ที่ map เท่านั้น ห้ามขยายเป็นสิทธิ์แก้ Scenario/Safety/หน่วยยิงทั่วไป
- ส่วนบรรจุที่เลือกใน footer ของ XO เป็น transient prerequisite/context เฉพาะ mapped active-FP Hip Shoot/Safety execution; ห้าม mutate Fire Order, Gunline command, mission หรือ Safety configuration ทั่วไปนอก canonical execution นี้
- `FiringPoint.azimuthOfLay`/`deflection` = canonical per-point lay state; `FiringUnit.*` = active-point snapshot สำหรับ legacy compat
- Hub Safety detail modal header (`▶ SAFETY`) แสดง formation line: `Location : <point> Grid : <easting> <northing> Alt : <altitude> CHG : <dropdown> AOL : <mils>`
- เมื่อ `SafetyPanel` อยู่ใน Hub Safety detail modal ห้ามแสดง formation line ซ้ำใน Information/Chart body; Classic standalone แสดงใน panel header ได้เพราะไม่มี modal header ครอบ

## Safety GTL & Corridor

- **Safety Center** = polygon centroid ของ sorted 4 safety corners; ถ้าคำนวณ polygon centroid ไม่ได้ให้ fallback เป็น average center
- **Rounded GTL Ray** = ray จาก selected FP/gun ไปตาม bearing จาก FP/gun → Safety Center ที่ปัด nearest 100 mils
- AOL/GTL direction source มีแหล่งเดียวคือ bearing จาก FP/gun → Safety Center ที่ปัดเต็ม 100; projection ห้ามเปลี่ยนทิศ, reset ทิศ, หรือทำให้ AOL เป็น `0`
- **GTL Aim Point** = projection ตั้งฉากของ Safety Center ลงบน Rounded GTL Ray; เส้น GTL ที่เห็นบน Chart ต้องลากจาก FP/gun ไปจุดนี้ ไม่ใช่ลากเข้า Safety Center ตรง ๆ
- visual GTL line และ corridor/AOL axis ต้องใช้ Rounded GTL Ray เดียวกัน; ไม่มี visual exact-centroid axis แยกจาก compute axis
- ถ้า Safety Center project ลง ray แล้วตกหลัง FP/gun หรือคำนวณ rounded AOL ไม่ได้ ให้ถือว่า Safety geometry invalid และไม่สร้าง corridor; ห้าม fallback ไป persisted AOL หรือ `0`
- canonical corridor shape คือ **GTL Fan-Box Envelope**: connected quadrilateral boxes ใน GTL coordinate system โดยมี near/far left/right widths (`nearLeftD/nearRightD/farLeftD/farRightD`)
- GTL Fan-Box Envelope v2 ใช้ angular side boundaries `leftK/rightK` โดยคำนวณ edge ด้วย `d = K * r`; เมื่อ `r1 > r0` ขอบ far/top `MAX RG` ต้องกว้างกว่าขอบ near/bottom `MIN RG`
- corridor range edges ตั้งฉากกับ GTL ที่ near/far range cut และ side edge เอียงออกตามระยะ; candidate ต้องอยู่ใน Safety Area ตลอดช่วง `r0..r1` ไม่ใช่ตรวจแค่ endpoint
- corridor generation: fixed connected-chain area maximization — ลอง 3 connected boxes, fallback 2/1 เมื่อ geometry ไม่พอ; เลือก chain ด้วย total area → span → shared overlap
- thresholds: depth ≥12% GTL span, width ≥12% max corridor width, shared edge overlap ≥25% ของ box แคบกว่า
- `BOX N` เรียงตาม range near→far
- เลือก Safety firing point + 4 corners → persist AOL และ corridor geometry จาก Rounded GTL Ray; ไม่ derive จาก traverse limits
- ไม่ persist whole-zone `traverseLimits`

## Safety Diagram (range labels)

- corridor range values (`minRange`/`maxRange`/`r0`/`r1`) เป็น chart coord; display เป็นเมตร ×10, ปัดลง nearest 10 m
- boundary labels: `MIN RG #### MAX ALT ###` (lower/near), `MAX RG #### MIN ALT ###` (upper/far) — mandatory เมื่อมี data, ไม่ย่อ `MIN RG`/`MAX RG`/`MIN ALT`/`MAX ALT`
- altitude keyed by RG: `MIN RG` rows ring/use `MAX ALT`; `MAX RG` rows ring/use `MIN ALT`
- Chart overlay วาด true GTL Fan-Box Envelope จาก saved `corners` และ near/far edge metadata
- Right-panel Diagram วาด GTL Fan-Box Envelope ชุดเดียวกัน: vertical/range ใช้ saved `r0/r1` และ horizontal edges ใช้ saved near/far `D`; ห้าม force เป็น rectangular unfold และห้ามใช้ displayed `L/R`, `AZ`, หรือ `DF` มาปรับ scale/reshape กล่อง
- AZ/DF/L/R labels เป็น chart-true จาก GTL point coordinates: signed `offset mils = atan2(d, r) * 6400 / (2π)`, ปัดเต็ม 1 mil; ห้ามใช้ fixed `×10` multiplier และ normalize เฉพาะ final AZ/DF
- Diagram side stack, Corridor Range Lines, Safety Block DF interval, และ Safety-T DF source ต้องใช้ shared chart-true direction model เดียวกัน; ห้าม nearest-match DF จาก AZ กลับไปหา Diagram point
- Corridor Range Line row ต้องเก็บ raw `fromD/toD`, chart-true `fromOffset/toOffset`, และ `fromDf/toDf` จาก exposed boundary endpoint เดียวกับ `fromAz/toAz`
- side labels ใช้ slanted side ที่ `rMid = (r0 + r1) / 2`; Corridor Range Lines ใช้ `r` จริงของ fan-box boundary (`r0` สำหรับ `MIN RG`, `r1` สำหรับ `MAX RG`)
- side label stack 4 บรรทัด `AZ ####` / `DF ####` / `+ L#` / `= ####` ย้ายเป็น stack เดียว; left ใช้ min positive drift, right ใช้ max drift
- range labels อยู่นอก box fill, ไม่ทับ dashed AOF line/AZ-DF/L-R; placement fallback: boundary → adjacent side → margin (ไม่ใช้ red dashed leader)

## Safety Block (lower-left table)

- row source = current Corridor Range Lines; single full-width panel surface, scroll internal
- **Execute** = Post-Occupation calc เมื่อ Primary Computation ใช้ตัวแก้: `+ CORR = 0`, Cell 4 `x K` ใช้ RK ที่ Primary Computation เลือก/แสดงอยู่เท่านั้น; Safety ห้ามเลือก latest registration correction เอง. ถ้า Primary Computation ไม่มี RK ให้ default `1.0000` พร้อม comment `No correction selected; RK defaults to 1.0000`
- snapshot persist ใน table `safety_block_executions` keyed `scenario + Firing Point + CHG` — **ไม่** เก็บใน `scenario.safetyConfig` (กัน HTTP 413); strip `safetyBlockExecutionsByPointCharge`/legacy ก่อน save
- auto-execute เมื่อ FP+CHG+4 corners+diagram+rows ครบ แต่ snapshot missing/stale; fail แล้วไม่ retry loop
- Safety exposes two AOL/GTL source modes per firing point: `AUTO` and `MANUAL`.
- `AUTO` stores `safetyConfig.gtlModeByPoint[firingPointId] = 'auto'` and uses FP/gun → Safety Center bearing rounded to nearest 100 mils.
- `MANUAL` stores `safetyConfig.gtlModeByPoint[firingPointId] = 'manual'` plus `safetyConfig.manualGtlAolByPoint[firingPointId] = ####`; manual values normalize to `0000-6399` and round nearest 100 by Round Half to Even.
- Legacy `safetyConfig.aolModeByPoint` / `manualAolByPoint` are ignored and stripped, but current `gtlModeByPoint/manualGtlAolByPoint` must be preserved.
- Manual AOL is the real GTL axis: changing manual AOL redraws/regenerates Safety Box geometry, stales Safety Block, and refreshes Safety-T.
- Manual mode must not silently fallback to auto if the manual value is missing/invalid; show `INVALID GTL`/unavailable state instead of drawing a fake corridor.
- Rounded GTL/AOL changes in either AUTO or MANUAL must redraw and recalculate immediately: corridor GTL geometry, diagram labels, Safety Block signature/stale state, auto-execute, and Safety-T update without waiting for scenario reload.
- Primary Computation RK context เป็นส่วนหนึ่งของ signature; ถ้าเลือก Correction แล้ว RK เปลี่ยน Hub Safety-T preview ต้อง auto-execute snapshot ใหม่ด้วย path เดียวกับ Classic Safety
- snapshot signature ใช้ canonical semantic row identity + rounded geometry (ไม่ใช้ volatile key/raw float กัน false stale)
- **Cell formulas**: 1 `DIAGRAM RG`=range-line RG; 2 `+ CORR`=0; 3 `= TOT RG`=1+2; 4 `x K`=Primary Computation RK; 5 `= RG ENTRY`=3×4 ปัด nearest 10 [[../rounding-rule|Banker's Rounding]]; 6 `CHG`; 7 `VI`=selected safety alt − FU alt; 8 `SI`=low-angle site; 9 `+ EL`=Table F elev; 10 `= QE`=EL+SI; 11 `Ti`=Table F fuze (เฉพาะ `MIN RG`); 12 `DFT`=Table F `drift_mils` (เฉพาะ lowest `MIN RG` + highest `MAX RG`, แสดง `L` prefix)
- Safety diagram/Safety-T final DF ใช้เฉพาะ Cell 12 `DFT` ที่แสดงจริง; row ที่ DFT เป็น `—` ห้ามส่ง hidden `rawDrift` ไปบีบหรือเลื่อน safe envelope
- Safety Block `DF ####-####` ใช้ final DF จาก endpoint model ของ Corridor Range Line โดยตรง ไม่ใช้ nearest-offset lookup
- neon green divider ระหว่าง Cell 8 (`SI`) และ 9 (`+ EL`); group header 1-8 + `Entry Range` 9-12
- v1 omit columns 12-15 เดิม (`M582/M577`, `TOF`, `+ 5.5`, `M728/M732`); placeholder ห้าม persist เข้า `safetyConfig`

## Safety-T (lower-right)

- source = active executed Safety Block snapshot เท่านั้น; Hub live charge resolution = Primary Computation CHG → `formationChargeByPoint[FP]` → legacy `formationCharge`
- 4 rows: `MAX QE`, `DF`, `MIN QE`, `MIN TI` — free-positioned block diagram (ไม่ใช่ table)
- DF row = base row ของ adjacent equal-width blocks เรียงซ้าย→ขวา จาก diagram final DF (`= ####`) side-stack points และ AOF center `DF` point เมื่อ offset `0` อยู่ระหว่างซ้าย/ขวา; coverage center-to-center
- Corridor Range Line `fromOffset/toOffset` endpoints ใช้เป็น coverage data เท่านั้น ห้ามสร้าง Safety-T DF cell เพิ่มจาก endpoint เหล่านี้
- Safety-T coverage ใช้ Diagram range spans ที่สร้างจาก visible boundary geometry ชุดเดียวกับ right-panel Diagram; primary coverage coordinate คือ raw `fromD/toD` เพราะเป็นแกน X ของ Diagram ส่วน endpoint final DF เป็น metadata/debug และ fallback เท่านั้น
- `MAX QE`, `MIN QE`, และ `MIN TI` assign ทีละ adjacent DF segment จาก executed range-line row ที่ครอบ segment นั้นจริง; `MAX QE` ใช้ lower controlling value, `MIN QE` ใช้ higher controlling value, และ `MIN TI` ใช้ row เดียวกับ controlling `MIN RG`
- fire-value highlight ใช้ Primary Computation `CHG` + `DEFL ที่ใช้ยิง` + `QE`; หา adjacent DF interval ที่คร่อม DEFL แล้ว pulse สีเขียวที่ DF endpoints + `MAX QE`/`MIN QE` blocks เฉพาะเมื่อ CHG ตรงกับ snapshot และ QE อยู่ใน safe envelope; visual-only, box-only, text ห้าม glow, ไม่เปลี่ยน geometry/snapshot/persisted state
- Safety-T ต้องแสดง verdict ชัดเจนสำหรับ fire solution ปัจจุบัน: `SAFE · IN SAFETY BOX`, `UNSAFE · DEFL OUT`, `UNSAFE · QE LOW`, `UNSAFE · QE HIGH`, `UNSAFE · CHG MISMATCH`, `VERIFYING · RECALCULATING SAFETY`, `INVALID GTL`, หรือ `NO SAFETY BOX`
- unsafe verdict ใช้ red box-only pulse: `DEFL OUT` highlight nearest DF boundary; `QE LOW`/`QE HIGH` highlight active DF interval + controlling `MIN QE`/`MAX QE`; reason text ต้องสั้นและไม่ glow
- snapshot stale, missing current snapshot, diagram regeneration, หรือ auto-execute pending ต้องแสดง `VERIFYING · RECALCULATING SAFETY` และห้ามเขียว/แดงจนกว่า current snapshot จะพิสูจน์ safe/unsafe แล้ว
- footer strip `Left Limit` / `Right Limit` จาก leftmost/rightmost DF; lower border align กับ Safety Block panel
- Hub `Safety - T` reuse Classic snapshot (ไม่สร้าง source ที่ 2); header actions คือ `Detail` และ `Conduct Safety Area`
- `Detail` เปิด Classic Safety modal 90vw×90vh; `Conduct Safety Area` เปิด Hub safety-corner chart modal เดิม
- Hub `Safety - T` ไม่มี manual `Execute`; Safety Block refresh ผ่าน shared auto-execute หรือ Classic Safety manual Execute เท่านั้น
- เมื่อ Primary Computation เลือก Correction แล้ว RK เปลี่ยน Hub `Safety - T` preview ต้อง refresh อัตโนมัติจาก snapshot ที่ execute/save ใหม่ ไม่รอ manual Execute
- เมื่อ Primary Computation CHG เปลี่ยน Hub `Safety - T` preview ต้อง execute/load snapshot ของ `Firing Point + CHG` ใหม่โดยอัตโนมัติ

## HUB DUAL View

- DUAL keeps independent left/right `Firing Unit`, mission, computation, and `Safety-T` contexts; changing one side must not overwrite the other side's context.
- Both sides share one Firing Chart and one Safety Area.
- Each side's `Safety-T` reads only the existing Safety Block execution snapshot for that side's active `Firing Point + CHG`; never use the opposite side's snapshot.
- Each DUAL side owns an auto-execute controller outside the Detail modal. When its selected Unit, shared FP, Primary CHG, RK/signature, corners, and diagram are ready, that side refreshes its missing/stale Safety snapshot after the standard debounce without waiting for Detail or Chart focus.
- LEFT and RIGHT auto-execute independently and may show their box-only SAFE/UNSAFE pulse at the same time. `focusedSide` controls Chart input only; it must not suspend the opposite side's Safety-T calculation or verdict.
- A DUAL side resolves the explicitly selected shared FP by ID and combines its coordinates with that side's selected Unit; legacy `point.firingUnitId` ownership must not replace the explicit pairing.
- DUAL keeps the just-computed execution as a side-local override keyed by Unit + FP + CHG + current signature so both previews update immediately. The override must never match another Unit, FP, CHG, or stale signature.
- DUAL auto-execute persists the execution snapshot but does not rewrite shared `formationCharge` Safety config. HUB and Classic retain their existing persistence behavior.
- Each DUAL side starts with an unframed Firing Unit DDL, followed by `FIRING POINT → CFF/TGT LIST → PRIMARY COMPUTATION → SAFETY-T`; the DDL shows the selected unit without a duplicate title/summary. Keep `+FP` and `Hip Shoot` in the Firing Point header.
- The last DUAL side the user focuses/interacts with becomes the Chart input side and the context for Conduct Safety Area; default to LEFT. Remove the LEFT/RIGHT focus toggle and show a non-interactive `INPUT · LEFT/RIGHT` status instead.
- DUAL Safety-T shows point name, grid, altitude, CHG, and AOL on one header line; keep its diagram, verdict, and `LEFT LIMIT / RIGHT LIMIT` footer visible.
- DUAL Safety-T header สูงเท่าการ์ด DUAL อื่น (desktop 31px, mobile 44px); metadata อยู่บรรทัดเดียวเลื่อนแนวนอนภายใน header ได้ ฟอนต์ไม่น้อยกว่า 11px โดย title/Detail อยู่กับที่ และ placeholder ใช้เต็ม card body
- DUAL Safety-T ใช้ FP ที่ ACTIVE เฉพาะฝั่งจาก shared FP records; ห้ามอนุมานจาก `firingUnit.activeFiringPointId` ของ HUB ปกติ
- Chart ร่วมของ DUAL แสดง FP ทุกจุด แต่ซ่อน FU entity/details ของ HUB ปกติ และเน้น FP จาก LEFT/RIGHT selection เท่านั้น; ก่อนเลือกหน่วย FP card แสดง records ส่วนกลางทั้งหมดได้
- Keep DUAL Safety-T header metadata at 11px or larger on one line; when too wide, scroll only the metadata region horizontally without clipping values or moving title/Detail.
- Safety-T block widths derive from the displayed values, not a fixed cell width; never ellipsize values. Preserve center-to-center DF coverage and scale the complete diagram to fit its region when needed, keeping the footer visible.
- Use the approved 11px `micro` token as the base size for Safety-T block values/row labels; the whole compact diagram may scale uniformly to fit its available region.
- DUAL Primary Computation hides redundant visible labels above selectors and shows the selected option text in each control. Reduce the controls row's vertical allocation while preserving readable controls and touch targets; stack at narrow breakpoints without clipping or internal scrolling.
- Keep `Initial Data` and `Firing Sheet` actions accessible from the DUAL Primary Computation footer; compact layout must not hide workflow actions.
- Chart coordinate labels use at least the 11px `micro` token. When grid spacing is too tight, reduce label frequency evenly while retaining coordinate labels on both sides of each axis.
- Shared-chart color overrides apply only to the selected LEFT/RIGHT firing-point markers (green/cyan); all targets share one color and unselected firing points keep normal unit colors.
- Hide the `ONLINE / MET / NO MET` footer only in DUAL; preserve it in HUB and CLASSIC.
- DUAL adds no persisted schema fields or new snapshot shape; continue using the existing canonical Safety configuration and Safety Block execution snapshot.

## Hub Firing Chart Preview

- Hub `FIRING CHART PREVIEW` และ `Full Screen` ใช้ locked `safetyPreviewMode` frame เดียวกัน: grid เต็มพื้นที่ modal/panel, pan/zoom เหมือนกัน, และ plot/overlay behavior เดียวกัน
- Locked preview/fullscreen frame ไม่แสดง warning `พิกัดบางจุดอยู่ต่ำกว่า/ซ้ายกว่า LLHC` เพราะ frame นี้เลื่อนได้

## How To Draw Safety-T

ดูขั้นตอนเต็ม (DF-first base row → assign MAX QE/MIN QE/MIN TI ทีละ adjacent DF segment ตาม center-to-center coverage; ห้ามเติม gap จาก block ข้างเคียงที่ไม่ครอบ segment จริง) ใน `SafetyRule.md` section "How To Draw Safety-T"

## Doctrine References

- [[../../TC-3-09.81/ch14-safety|Ch.14 Safety Procedures & Firing Restrictions]]
- [[../../TC-3-09.81/ch08-site|Ch.8 Site (VI, SI, QE)]]
- [[../../TC-3-09.81/ch07-firing-tables|Ch.7 Firing Tables (Table F)]]

## ดูเพิ่มเติม / See Also

- [[changelog|Safety Rule — Change Log]]
- [[../00-overview|Agentic — Standing Rules Overview]]
- [[../rounding-rule|Rounding Rule (RG ENTRY Banker's Rounding)]]
- [[../fire-mission-processing|Fire Mission Processing Rule]]
