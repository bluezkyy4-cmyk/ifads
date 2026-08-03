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
- ไม่มีเงื่อนไขจำกัด `FIRE FOR EFFECT` / `SUPPRESSION` / `IMMEDIATE SUPPRESSION`; เมื่อเป็น non-adjust mission และมีคำสั่งยิงแล้ว `Cell 120` ใช้กฎคูณจำนวนกระบอกเสมอ
- Normal worksheet record flow หลัง initial คูณ `unitToFireGunCount` เฉพาะ Record `ยิงซ้ำ`
- M17 Panel 3 Firing Sheet export เป็น overlay เฉพาะ M17: row `fireType = "ยิงหาผล"` ใช้ count จริง `ammo.count * unitToFireGunCount`; rule นี้ไม่เปลี่ยน legacy CFF normal worksheet record flow
- `ยิงซ้ำ` และ M17 overlay `ยิงหาผล` ไม่ใช่ ammo identity และไม่เริ่ม ammo phase ใหม่เอง; boundary ยังยึด `Shell + Fuze` และ `จภ.`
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
