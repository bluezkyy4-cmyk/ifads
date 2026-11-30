---
tags: [agentic, shared, ammo, firing-sheet]
source: TC-3-09.81
---

# Shared — Ammo Count & Identity

กฎกลาง (canonical) สำหรับ ammo identity และการนับจำนวนกระสุนจริงใน Firing Sheet / worksheet รอบนี้ยังไม่ใช่ inventory/distribution module และยังไม่หักยอดคลังจริง

## Canonical Identity

- Ammo identity สำหรับ UI phase = **`Shell + Fuze`**
- `Shell` และ `Fuze` แยกเป็นคนละ field เพื่อรองรับ inventory/distribution อนาคต
- `ประเภทการยิง` ไม่ใช่ ammo identity และไม่เริ่ม ammo phase ใหม่
- `Charge/Lot` สำคัญต่อ Fire Order/accountability แต่ยังไม่ใช้เป็น phase boundary รอบนี้

## Count Formula

```text
Non-adjust: Cell120 actualAmmoCount = Cell67 roundsPerGun * unitToFireGunCount
Adjust initial: Cell120 actualAmmoCount = adjustRounds * 1 adjusting piece
```

- non-adjust `roundsPerGun`: `methodOfFireEffect` / `methodOfFFE`; `unitToFireGunCount` จาก [[unit-to-fire-mapping|Unit to Fire Mapping]]
- `ADJUST FIRE` initial shot ใช้ `Adjusting Element` เป็นปืนรายกระบอก เช่น `#2 ①` -> `Cell 120 = ①`
- Correction Record `ยิงหาผล` เก็บ `ammo.count` เป็นจำนวนต่อกระบอก แต่ recipient scope เป็นทุกกระบอกของ Firing Unit และยอดจำหน่ายจริง = `ammo.count × FiringUnit.gunCount` (fallback 4); READY/FIRE ต้องครบทุกกระบอกก่อนสร้าง actual-shot event เดียว
- Initial Fire Order ใช้ `Method of Fire for Effect` เป็น `roundsPerGun`; Firing Sheet cell 121 เป็นยอดรวมทั้ง Unit เท่านั้นและห้ามใช้เป็น Gun `shotSpan`. ตัวอย่าง 4 ปืน × 1 นัด: cell 121 = `④` แต่แต่ละ Gun มี `shotSpan.count = 1`
- จำนวนต่อกระบอกจาก command line/active Gun record เป็น actual shots: `③` หมายถึงหนึ่งคำสั่งยิงครอบคลุม 3 นัดจริงใน `shotSpan`; ปืน eligible ทำ `READY → FIRE` หนึ่งรอบต่อ evidence row.
- READY/FIRE ของหลาย นัดต้องแสดงช่วงเลขนัดและจำนวนในชุดให้ชัด แต่ไม่แตกเป็น READY ใหม่รายนัด; ปุ่ม FIRE หนึ่งครั้งยืนยันการยิงครบทั้งช่วงตามคำสั่ง.
- ใน Normal Adjust Fire เมื่อปืน eligible ยิงครบ ให้สร้าง `MissionFireEvent` แยกทุก actual shot ใน `shotSpan` ภายใน transaction เดียว; ห้ามเก็บเฉพาะนัดสุดท้าย และ retry ต้องไม่สร้าง event/ยอดกระสุนซ้ำ.
- ไม่มีเงื่อนไขจำกัด `FIRE FOR EFFECT` / `SUPPRESSION` / `IMMEDIATE SUPPRESSION`; เมื่อเป็น non-adjust mission และมีคำสั่งยิงแล้ว `Cell 120` ใช้กฎคูณจำนวนกระบอกเสมอ
- Normal worksheet Record `ยิงซ้ำ` ใช้ firing scope ของ correction ก่อนหน้า: `ปรับการยิง`/หลักฐานกะกำหนด = 1 กระบอก, `ยิงหาผล` = `FiringUnit.gunCount` (fallback 4), และยิงซ้ำต่อเนื่องสืบ scope เดิม; observation/EOM ไม่ร่วมตัดสิน
- ถ้า `ยิงซ้ำ` เป็น correction แรก ให้ fallback ไปยัง firing scope ของ Initial Fire Order; Direct FFE `BATTERY` 4 ปืน + ยิงซ้ำ 3 ต้องจำหน่ายเพิ่ม 12 นัด
- Observer Record Evidence + EOM เก็บผลตรวจ/ผลแก้กับ `sourceShotNumber` ใน `EOM.corrections.recordEvidenceResult`; source shot และ suffix ถูก rewind ออกจาก FIRE/Gun/ammo, grouped row เก็บ prefix ก่อน source, และ EOM คง `ammo.count = 0`/ไม่มี shot span ทำให้ยอดจบที่นัดก่อน source
- EOM `บันทึกหลักฐานกะกำหนด จภ.` mirror Shell/Fuze สำหรับ full worksheet row ได้ แต่ count 0, ไม่เริ่ม ammo phase, ไม่เพิ่มยอดและไม่ส่ง Gun
- Observer `ไม่ยิง` คง correction/computation ใน Record/Firing Sheet แต่มี `ammo.count = 0`, ไม่ส่ง Gun, ไม่เปลี่ยน ammo phase/ยอดสะสม/เลข actual shot และไม่จบ mission; นัดยิงจริงถัดไปใช้เลข source เดิม ส่วน `จภ.` เป็น action แยก
- Normal Adjust Fire correction persist หนึ่ง `MissionRound` ต่อหนึ่งคำสั่ง: `ammo.count=N` สร้าง `shotSpan` N นัดและ Firing Sheet หนึ่งแถว; observation-only แยกหนึ่ง record ต่อ actual shot และคง `ammo.count=0`.
- Count, latest record และ ammo phase ต้อง scope exact `missionId + firingPointId + firingUnitId`; ห้ามรวมแถวจากคู่ Unit/FP อื่นใน CFF เดียวกัน.
- M17 Panel 3 Firing Sheet export ยังคำนวณ row `fireType = "ยิงหาผล"` ด้วย `ammo.count * unitToFireGunCount`; Normal legacy CFF `ยิงหาผล` ใช้ทุกกระบอกของ Firing Unit และ `ยิงซ้ำ` สืบ scope จาก correction ก่อนหน้า
- `ยิงซ้ำ` และ M17 overlay `ยิงหาผล` ไม่ใช่ ammo identity และไม่เริ่ม ammo phase ใหม่เอง; boundary ยังยึด `Shell + Fuze` และ `จภ.`
- EOM แบบ `บันทึกหลักฐานกะกำหนด จภ.` ใช้ Shell/Fuze เป็น calculation source ได้แต่มี `ammo.count = 0`; worksheet ต้องเว้น cumulative count และ ammo type ของแถว EOM (`base + 14/+15`) เพราะยอดถูกปิดที่แถวยิงก่อนหน้า และห้ามเริ่ม ammo phase/ส่ง Gun.
- เลขวงกลม worksheet/Cell120 ต้องรองรับ `①`–`㊿` (เช่น `30 ROUNDS` = `㉚`)

## Ammo Phase Boundary

- ขีดเส้นใต้ช่อง `จำนวน`/`ชนิด` เฉพาะเมื่อปิด ammo phase จริง:
  - row ถัดไปมี `Shell + Fuze` ต่างจาก row ปัจจุบัน
  - row ถัดไปเป็น `จภ.`
- ห้ามถือ row ล่าสุดที่ยังไม่มี row ถัดไปเป็น boundary
- ห้ามขีดเส้นใต้จาก `mission.status === END_OF_MISSION` อย่างเดียว; EOM boundary ต้องมาจาก record sequence (`corrections.fireType === 'จบภารกิจ'`)
- Immediate `จภ.` หลัง Fire Order ที่ไม่มี record row ก่อนหน้า → `Cell 120` เป็น fallback boundary: แสดงจำนวนจริงแบบวงกลม + `Shell + Fuze` เช่น `④/รบ.ช.ไว` และขีดเส้นใต้

> **Duplicated in (root standing-rule files):**
> - `Ammocount.md` — Canonical Identity + Count Rule + Worksheet Boundary Rule (full source-of-truth)
> - `firingsheet.md` — "Initial Fire Order Ammo Count", "Ammo Identity and Boundary", "Cell 120 Immediate EOM Rule"
> - `FireMissionProcessing.md` — count rule re-stated in operating rules
>
> ฝั่ง display behavior (cell mapping/underline render) ให้ยึด `firingsheet.md`; ฝั่ง identity/count rule ยึด `Ammocount.md`

## ดูเพิ่มเติม / See Also

- [[unit-to-fire-mapping|Shared — Unit to Fire Mapping]]
- [[../firing-sheet|Firing Sheet Rule]]
- [[../../TC-3-09.81/ch09-fire-mission-processing|Ch.9 — Record of Fire (Table 9-11)]]
- [[../../TC-3-09.81/ch16-ammunition|Ch.16 Ammunition (Shell/Fuze)]]

## Mass Fire Count Rule

- Fire For Effect ต่อหน่วยใช้ `methodOfFireEffect × gunCount`.
- Mass Fire Adjust Fire ที่มี `adjustingContext` นับ initial `adjustRounds` และ repeat ก่อน Effect เฉพาะ Unit ของ Adjusting Element; Unit standby เป็น 0. ตั้งแต่ Record `ยิงหาผล` เป็นต้นไปแต่ละ Unit นับ `ammo.count × gunCount` และ repeat สืบ all-guns scope ของทั้งสองหน่วย.
- Legacy group ที่ไม่มี `adjustingContext` คงกฎเดิม. Running total ของ LEFT/RIGHT แยกกันโดยห้ามสะสมข้าม Unit.
- Higher initial count ใช้ Cell 158/174, ammo type 159/175 และ Cell 121 แสดงยอดแยก เช่น `⑥ / ⑥`.
- Lower sheet แสดงเฉพาะยอดและ history ของ Unit ตนเอง. EOM/companion count 0 ไม่เพิ่มยอด และ boundary คำนวณแยก Unit+Shell+Fuze.

## Fire Order Execution Boundary (`#N`) — 2026-11-27

- Ammo ledger scope คือ `Mission + Firing Unit + Firing Point + executionId`; `#N+1` เริ่ม running total ใหม่และไม่ carry ยอดจาก execution ก่อนหน้า.
- Gunline/Firing Sheet/summary ของ `#N` นับเฉพาะ confirmed FIRE/rounds ของ execution นั้น. Target, Unit และ FP เหมือนกันแต่ `executionId` ต่างกันห้าม merge.
- Aggregate หลาย executions ต้องแสดง breakdown ต่อ `#N` และ Shell+Fuze และห้ามนำ aggregate ไปใช้เป็น evidence หรือ READY/FIRE gate.
