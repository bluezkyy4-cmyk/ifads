---
tags: [agentic, shared, fire-order, firing-sheet]
source: TC-3-09.81
---

# Shared — Fire Order Element Discipline

กฎกลาง (canonical) สำหรับการแสดง 10 Fire Order elements เป็น line, การ handle Element 2 สำหรับ non-adjust mission, และห้าม merge Elements 6-9

## 10 Elements (line discipline)

Elements 1-10 ต้องแสดงเป็น line ของตัวเองตามลำดับ doctrine

1. `UNIT TO FIRE` — ใช้ [[unit-to-fire-mapping|Unit to Fire Mapping]] กลาง bind กับ active `FiringPoint` ตอน issue
2. `ADJUSTING ELEMENT AND/OR MOF`
3. `BASIS FOR CORRECTIONS`
4. `DISTRIBUTION` — DDL แสดงไทยเรียง `กรวยปกติ`, `กรวยปิด`, `กรวยเปิด`, `กรวยพิเศษ`; payload เป็น `PARALLEL`, `CONVERGED`, `OPEN`, `SPECIAL`
5. `SPECIAL INSTRUCTIONS`
6. `METHOD OF FIRE FOR EFFECT`
7. `PROJECTILE IN EFFECT`
8. `AMMUNITION LOT AND CHARGE IN EFFECT`
9. `FUZE IN EFFECT`
10. `TARGET NUMBER` — ดู [[target-number|Target Number]]

## Element 2 — Adjust-only / N/A Rule

- Element 2 ใช้เฉพาะภารกิจ `ADJUST FIRE`
- warning order อื่น → แสดง `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` ในเฉดเทา และห้ามส่งค่า default ไปเป็น adjusting data
- `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` เป็น **UI hint เท่านั้น** ห้าม persist ลง Fire Order payload, Firing Sheet, หรือ worksheet command line
- `Rounds in adj` เป็น positive integer และ worksheet แสดงเป็นเลขวงกลม เช่น `①`
- `Fuze (adj)` ใช้ DDL 3 ตัวเลือกเดียวกับ Element 9: `ช.ไว`, `ช.เวลา`, `ช.วีที`
- `ADJUST FIRE` Cell 77 แสดงคำสั่งยิงเริ่มแรก `Unit + Adjusting Element + circled adjustRounds + Projectile adj + Fuze adj` และไม่แสดง `GFT`
- non-adjust mission → worksheet command line ใช้ Elements 6-9 แทน Element 2

## Elements 6-9 — No-Merge Rule

- ห้ามรวม Elements 6, 7, 8, 9 เป็นกลุ่มเดียวแบบ `6-9 Fire for Effect`
- Element 8 ต้องแยก DDL เป็น `งวดงาน` (`งวดงาน ก/ข/ค`) และ `ส่วนบรรจุ` (`บจ. X`) ในหน้า Issue Fire Order และ Fire Order SOP แล้วรวมกลับเป็น `lotChgEffect` string เช่น `งวดงาน ก บจ. 4`
- Element 9 ต้องจำกัด DDL เป็น 3 ตัวเลือก: `ช.ไว`, `ช.เวลา`, `ช.วีที` โดย payload เป็น `QUICK`, `TIME`, `VT`
- compact row ได้ถ้าพื้นที่จำกัด แต่ห้ามทำให้ element number 6, 7, 8, 9 หาย/ถูก merge เป็น label เดียว
- รูปแบบ non-adjust command line: `Unit to Fire + Method of Fire for Effect (เลขวงกลม) + Projectile + Lot/Charge + Fuze` เช่น `ร้อย.472 ① รบ. งวดงาน ก บจ. 4 ช.ไว`

> **Duplicated in (root standing-rule files):**
> - `FireOrder.md` — "Fire Order Line Discipline" + Fire Order element table
> - `FireMissionProcessing.md` — Element 2 N/A + Elements 6-9 no-merge ใน Primary Computation rules
> - `firingsheet.md` — "Fire Command Line Display"

## ดูเพิ่มเติม / See Also

- [[unit-to-fire-mapping|Shared — Unit to Fire Mapping]]
- [[target-number|Shared — Target Number]]
- [[../fire-order|Fire Order Rule]]
- [[../../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
