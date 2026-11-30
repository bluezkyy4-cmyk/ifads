---
tags: [agentic, mirror, fire-order]
source: TC-3-09.81
---

# Fire Order Rule (Mirror)

> **Root source-of-truth:** `FireOrder.md` — page นี้ mirror + cross-link; แก้กฎจริงที่ root file แล้ว sync ที่นี่

Standing rule สำหรับ `Fire Order`, `Message to Observer (MTO)`, `Fire Commands`, firing sheet snapshot, และ gap assessment การออกคำสั่งยิงในโปรแกรม FDC ทุกการประเมินยึด [[shared/five-requirements|Five Requirements]]

## เมื่อแก้งาน Fire Order ให้อ่านร่วมกับ

- [[fire-mission-processing|Fire Mission Processing Rule]] (`FireMissionProcessing.md`)
- [[shared/ammo-count|Ammo Count]] (`Ammocount.md`)
- [[firing-sheet|Firing Sheet Rule]] (`firingsheet.md`)
- [[rounding-rule|Rounding Rule]] (`ROUNDING_RULE.md`)
- [[safety/safety-rule|Safety Rule]] (`SafetyRule.md`) — ถ้าแตะ safety/danger close/corridor/diagram

## Core Rules (สรุป)

- **10 Fire Order elements** เป็น line ตามลำดับ doctrine → [[shared/element-discipline|Element Discipline]]
- **Element 1** ใช้ [[shared/unit-to-fire-mapping|Unit to Fire Mapping]] กลาง bind active `FiringPoint`; draft ใหม่ default canonical `BATTERY` เสมอและห้าม SOP ทับ, DDL แสดงชื่อ Firing Unit จริงแต่ payload ยังเป็น `BATTERY`
- เมื่อเลือก source Firing Unit ที่มี child platoons หรือเลือก child `มว.1/มว.2` โดยตรง Element 1 fix เป็น `BATTERY`: source คือทั้งกองร้อย ส่วน child คือทุกปืนจริงในหมวดนั้น; ห้ามแบ่ง `1ST_PLT/2ND_PLT` ซ้ำภายใน child.
- Firing Sheet command cells 67/77/118 ต้องแสดงชื่อ `BATTERY` จาก issued Unit snapshot เดียวกัน; ห้าม fallback เป็น `ร้อย.472` เมื่อ snapshot ระบุ Unit อื่น
- **Element 2** adjust-only, non-adjust แสดง N/A เฉดเทา ห้าม persist → [[shared/element-discipline|Element Discipline]]
- **Element 2 rounds/fuze**: `Rounds in adj` เป็น positive integer และ worksheet แสดงเลขวงกลม; `Fuze (adj)` ใช้ตัวเลือก `ช.ไว`, `ช.เวลา`, `ช.วีที` เหมือน Element 9
- **Element 2 Adjusting Element**: DDL แสดงเฉพาะ active Gun User assignment ของ Unit นั้นเป็น `#N DisplayName`; default ปืนเลขต่ำสุด, payload เก็บ `#N`, และ block Adjust Fire ถ้าไม่มี assignment
- **Element 4 Distribution** DDL แสดงไทยเรียง `กรวยปกติ`, `กรวยปิด`, `กรวยเปิด`, `กรวยพิเศษ`; payload ยังเป็น `PARALLEL`, `CONVERGED`, `OPEN`, `SPECIAL`
- **Element 5** checkbox หลายรายการ; Hub `Special Correction` ON ต้อง lock `ตัวแก้พิเศษ`, `curve === "1"` ต้อง lock `มุมยิงใหญ่`
- **Element 5 mils**: `มุมภาค`, `ยิงกวาด`, `ยิงเป็นเขต`, `ยิงกวาดเป็นเขต` ต้องมี input integer `mils`; `กวาด/เขต/กวาดเขต` เลือกได้ครั้งละหนึ่งรายการ
- **Element 6** input เป็นตัวเลขจำนวนรอบยิงต่อปืน; draft ใหม่ default `1` และห้าม SOP ทับ; UI/display เติม `ROUND(S)`. ยอดรวมระดับ Unit คำนวณแยกด้วย `gunCount` และไม่ใช้เป็น Gun shot count
- **Element 7 Projectile** ใช้ mapping กลาง: DDL แสดงไทยเต็ม เช่น `ระเบิด (HE)` แต่ payload เก็บ canonical; worksheet/command compact ใช้ไทยย่อ เช่น `รบ.`
- **Element 2/8 Lot/Charge** Issue modal แยก input `งวดงาน` default `ก` กับ read-only `ส่วนบรรจุ` จาก computation CHG; payload ยังรวมเป็น `lotChgAdj` / `lotChgEffect` เช่น `งวดงาน ก บจ. 7`; SOP editor คง DDL เดิม
- **Element 9 Fuze** หน้า Issue Fire Order และ SOP เหลือ 3 ตัวเลือก: `ช.ไว`, `ช.เวลา`, `ช.วีที`
- **Elements 6-9** ห้าม merge เป็น `6-9 Fire for Effect`
- **Element 10** assign target number แบบ atomic ตอน issue, ไม่แสดงเลขคาดการณ์ และแสดง success modal หลัง commit → [[shared/target-number|Target Number]]
- หลังออก Fire Order → [[shared/issue-snapshot|Issue Snapshot]] เป็น source-of-truth, mission status `FIRE_ORDER_ISSUED`
- หลังออก Initial Fire Order สำเร็จ → สร้าง persistent staff alert scoped ด้วย exact `Scenario + Unit + FP` สำหรับ HUB/DUAL Command Alert Deck โดยไม่แทน Gun delivery alert เดิม
- Role COMPUTER ออก/ยกเลิก Fire Order และทำ workflow ปฏิบัติการอื่นได้เท่ากับ FDO บน HUB/CLASSIC; COMPUTER เข้า DUAL ไม่ได้
- **Special Correction snapshot**: ถ้า Special Correction มี applied batch ต้อง freeze schema-version-2 `computationSnapshot.specialCorrectionFireData` พร้อม exact Unit+FP+CFF/pair/batch identity, source/input evidence และผลเต็มรายปืน; DUAL Mass Fire ให้ backend rebuild จาก applied database pair และตรวจ roster. Firing Sheet ใช้ snapshot นี้ ไม่ recompute
- หลังออก Fire Order แล้ว Special Correction Fire Data เป็น immutable evidence ของ exact `Firing Unit + Firing Point + CFF` (`Unit + FP + CFF`); `PRIMARY COMPUTATION`, Firing Sheet, และ issued Fire Data modal ต้องอ่าน snapshot นี้เท่านั้น ไม่ตาม DDL/source toggle/candidate compute ใหม่. ก่อน issue อนุญาต Compute/save/apply candidate โดยยังไม่มี setup และให้ขั้น issue สร้าง/update setup พร้อม freeze candidate ที่ Apply แล้ว.

## Gap Assessment (Five Requirements)

`FireOrder.md` มี gap assessment เต็มแยกตาม 5 requirements (มีแล้ว / ต้องเพิ่ม) + ลำดับความสำคัญ High/Medium/Low สรุปหัวข้อหลักที่ยังขาด:

- **§1 Target Location** — target altitude known/unknown state, danger close evidence, suppression source snapshot
- **§2 Firing Unit Location** — block issue ถ้าไม่มี active FP, freeze FP/AOL/deflection/altitude
- **§3 Weapon/Ammo** — validate `weaponType + charge + tableType + curve` มี table จริง, shell/fuze compatibility, special ammo data
- **§4 Met** — validity/age warning, line-to-line check, met provenance ใน snapshot
- **§5 Computation** — MTO generator (Angle T, PE_R, TOF, SPLASH, rounds), Fire Commands 11 elements, TOT/TTF, Zone/Sweep, sheaf per-gun, High Angle, ILLUM, FPF, FASCAM, Copperhead, Mass Fire

รายละเอียด provenance, program data model (`Scenario`/`FireMission`/`MissionFiringPointSetup`/etc.), CFF JSON, Fire Order JSON, firing-table seed status → ดู `FireOrder.md`

## Doctrine References

- [[../TC-3-09.81/ch01-gunnery-problem|Ch.1 Five Requirements]]
- [[../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Order 10 elements, MTO, Fire Commands]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing, DA Form 4504]]
- [[../TC-3-09.81/ch11-meteorological-techniques|Ch.11 Met corrections]]
- [[../TC-3-09.81/ch13-special-missions|Ch.13 Special Missions]]
- [[../TC-3-09.81/ch14-safety|Ch.14 Danger Close, safety]]
- [[../TC-3-09.81/ch15-techniques-of-fire|Ch.15 Sheaf, TOT, FPF]]
- [[../TC-3-09.81/ch16-ammunition|Ch.16 Ammunition]]

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[shared/element-discipline|Element Discipline]]
- [[shared/issue-snapshot|Issue Snapshot]]
- [[shared/target-number|Target Number]]
- [[shared/unit-to-fire-mapping|Unit to Fire Mapping]]

## Destination FDC — Firing Unit Gate

- การ issue Fire Order ใหม่ต้องมี Firing Unit ที่อยู่ใน operational scope ของ Destination FDC: direct assignment ของสถานีนั้นหรือของ Lower Level station ใดใน subtree. Backend ต้องตรวจแม้ payload แบบ legacy ไม่มี Firing Point.
- ถ้า Destination FDC ไม่มี mapping, ไม่มี Destination FDC หรือ Unit อยู่นอก scope ให้ block issue โดยไม่เปลี่ยน CFF/alert state.
- Fire Order ที่ออกแล้ว freeze Unit/FP ใน issued setup/snapshot ตามเดิม; การแก้หรือลบ mapping ภายหลังห้ามลบหรือ rewrite Fire Order, Firing Sheet และ Record of Fire เดิม.

## DUAL Mass Fire — System Contract

> Implementation contract; doctrine ยังคงยึด Ch.5/Ch.9 และ Five Requirements

- Higher FDC ที่มี Lower Level ต้องกำหนด `นามหน่วยยิง` เพื่อเป็น Unit To Fire กลางของ Mass Fire.
- Issue ได้เฉพาะ LEFT/RIGHT CONTROL ที่เลือก Target เดียวกัน, Unit/FP ต่างกัน, อยู่ใน Lower Level subtree เดียวกัน และมี CHG snapshot ครบ พร้อม explicit Common Survey / Common Azimuth confirmation.
- Backend ตรวจ FP grid/altitude/AOL และ commit Fire Order สองชุด, Gun commands, alerts และ Firing Sheets สามแผ่นแบบ atomic โดยเรียง LEFT แล้ว RIGHT.
- `ADJUST FIRE` ใช้ Element 2 DDL รวม active Gun User assignments ของ LEFT/RIGHT และเลือกได้เพียง 1 กระบอก. Backend revalidate exact Unit+FP+gun, เก็บ `massFire.adjustingContext` และใส่ `adjustingElement` เฉพาะ member ที่เลือก; อีก member standby จนมี Record `ยิงหาผล` แล้วจึงใช้ทุกกระบอกของทั้งสองหน่วย.
- Issued group แบบ legacy ที่ไม่มี `adjustingContext` คง behavior เดิมและห้าม backfill ด้วยการเดา.
- Cancel เป็น group operation เท่านั้น และ block เมื่อสมาชิกใดมี Record of Fire แล้ว.
- Higher Firing Sheet รวม frozen computation evidence ของสมาชิกทั้งสองหน่วยในแถว LEFT/RIGHT ของตนเอง พร้อม cumulative ammo ภาพรวม; field ที่ member snapshot ไม่มีต้องคงว่าง.

## Exact-context Issue Contract (2026-11-26)

- Normal issue ต้องมี exact `missionId + firingUnitId + firingPointId`; request/snapshot/setup ต้องตรงกันและอยู่ Scenario เดียวกัน.
- Backend สร้าง canonical sheet identity, issued setup, Gun commands และ Initial Fire Order evidence ใน transaction เดียว. Client แก้ presentation cells ได้แต่ห้ามเปลี่ยน frozen context/kind/key.
- Shot 1 evidence ไม่ครบต้อง rollback; re-issue ห้ามยืม sheet/draft จาก Unit อื่น. Authorization มาจาก Owner FDC/ancestor subtree ไม่ใช่ WATCH หรือ Destination.

## Reissued Fire Order Execution Contract (2026-11-27)

- Setup context คือ `Mission/Target + Firing Unit + Firing Point`; ภายใน context เดียวกันมี persisted `FireOrderExecution` หลายครั้งได้ โดยเรียง local `#1`, `#2`, ... และ `#N` ไม่ใช่ label ชั่วคราว.
- ครั้งแรกเป็น `#1`; Normal Fire Order ออกคำสั่งใหม่เป็น `#N+1` ได้หลัง execution ก่อนหน้าจบภารกิจแล้วเท่านั้น. Mass Fire คง group lifecycle เดิม.
- Snapshot, sheet, round, Gunline command, evidence, READY/HOLD/FIRE, ammo, alert และ EOM ต้องใช้ `executionId` เดียวกันและห้าม fallback ข้าม execution.
- Gunline sidebar กับ Firing Sheet header เลือก persisted execution จริง. แสดง `Target #N` ด้วยข้อความสีตัดโดยไม่มี badge/กรอบ; DUAL MIRROR read-only และไม่แสดง reissue action.
