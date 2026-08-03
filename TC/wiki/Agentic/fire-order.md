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
- **Element 1** ใช้ [[shared/unit-to-fire-mapping|Unit to Fire Mapping]] กลาง bind active `FiringPoint` ตอน issue
- **Element 2** adjust-only, non-adjust แสดง N/A เฉดเทา ห้าม persist → [[shared/element-discipline|Element Discipline]]
- **Element 2 rounds/fuze**: `Rounds in adj` เป็น positive integer และ worksheet แสดงเลขวงกลม; `Fuze (adj)` ใช้ตัวเลือก `ช.ไว`, `ช.เวลา`, `ช.วีที` เหมือน Element 9
- **Element 4 Distribution** DDL แสดงไทยเรียง `กรวยปกติ`, `กรวยปิด`, `กรวยเปิด`, `กรวยพิเศษ`; payload ยังเป็น `PARALLEL`, `CONVERGED`, `OPEN`, `SPECIAL`
- **Element 5** checkbox หลายรายการ; Hub `Special Correction` ON ต้อง lock `ตัวแก้พิเศษ`, `curve === "1"` ต้อง lock `มุมยิงใหญ่`
- **Element 5 mils**: `มุมภาค`, `ยิงกวาด`, `ยิงเป็นเขต`, `ยิงกวาดเป็นเขต` ต้องมี input integer `mils`; `กวาด/เขต/กวาดเขต` เลือกได้ครั้งละหนึ่งรายการ
- **Element 6** input เป็นตัวเลขจำนวนรอบยิงเท่านั้น; UI/display เติม `ROUND(S)` ด้านหลังเอง
- **Element 7 Projectile** ใช้ mapping กลาง: DDL แสดงไทยเต็ม เช่น `ระเบิด (HE)` แต่ payload เก็บ canonical; worksheet/command compact ใช้ไทยย่อ เช่น `รบ.`
- **Element 8 Lot/Charge** หน้า Issue Fire Order และ SOP แยก DDL `งวดงาน` + `ส่วนบรรจุ`; payload ยังรวมเป็น `lotChgEffect` เช่น `งวดงาน ก บจ. 4`
- **Element 9 Fuze** หน้า Issue Fire Order และ SOP เหลือ 3 ตัวเลือก: `ช.ไว`, `ช.เวลา`, `ช.วีที`
- **Elements 6-9** ห้าม merge เป็น `6-9 Fire for Effect`
- **Element 10** assign target number ตอน issue → [[shared/target-number|Target Number]]
- หลังออก Fire Order → [[shared/issue-snapshot|Issue Snapshot]] เป็น source-of-truth, mission status `FIRE_ORDER_ISSUED`
- **Special Correction snapshot**: ถ้า Special Correction มี applied batch ต้อง freeze `computationSnapshot.specialCorrectionFireData` พร้อม `batchId`, `primaryGunNumber`, และ Fire Data รายปืน; Firing Sheet ใช้ snapshot นี้ ไม่ recompute
- หลังออก Fire Order แล้ว Special Correction Fire Data เป็น immutable evidence ของคู่ `CFF + Firing Point`; `PRIMARY COMPUTATION`, Firing Sheet, และ issued Fire Data modal ต้องอ่าน snapshot นี้เท่านั้น ไม่ตาม DDL/source toggle/candidate compute ใหม่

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
