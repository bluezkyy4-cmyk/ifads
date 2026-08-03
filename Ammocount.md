# Ammocount.md - Ammo Count Standing Rule

## Purpose
เอกสารนี้เป็น standing rule สำหรับการนับกระสุนและ ammo phase ใน FDC UI โดยเฉพาะแผ่นบันทึกการยิง รอบนี้ยังไม่ใช่ inventory/distribution module และยังไม่หักยอดคลังกระสุนจริง

สำหรับ behavior การแสดงผลบน Firing Sheet / Worksheet เช่น cell mapping, underline, snapshot display, และ fallback boundary ให้ดู root `firingsheet.md` เป็น rule hub หลัก

## Doctrine References
- `TC/wiki/TC-3-09.81/ch05-fire-mission-messages.md`
  - Fire Order มี `UNIT TO FIRE`, `METHOD OF FIRE FOR EFFECT`, `PROJECTILE IN EFFECT`, และ `FUZE IN EFFECT`
- `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md`
  - Record of Fire บันทึก ammunition expenditure และ type; Table 9-11 ระบุการบันทึก shell/fuze เมื่อชนิดเปลี่ยนหรือจบภารกิจ
- `TC/wiki/TC-3-09.81/ch16-ammunition.md`
  - Ammunition แยก `Projectile/Shell` และ `Fuze` เป็นส่วนประกอบหลัก

## Canonical Identity
- Ammo identity สำหรับ UI phase คือ `Shell + Fuze`
- `Shell` และ `Fuze` ต้องแยกเป็นข้อมูลคนละ field เพื่อรองรับ inventory/distribution ในอนาคต
- `ประเภทการยิง` ไม่ใช่ ammo identity และไม่ทำให้เริ่ม ammo phase ใหม่
- `Charge/Lot` สำคัญต่อ Fire Order และ accountability แต่ยังไม่ใช้เป็น phase boundary ในรอบนี้

## Count Rule
- จำนวนกระสุนจริงใน firing sheet ต้องดูจากคำสั่งยิงเริ่มแรกและชนิดภารกิจ
- สูตรพื้นฐานสำหรับ non-adjust mission:

```text
Cell120 actualAmmoCount = Cell67 roundsPerGun * unitToFireGunCount
```

- สำหรับ `ADJUST FIRE`, initial adjust shot ใช้ `Adjusting Element` เป็นปืนรายกระบอก จึงคำนวณ:

```text
Cell120 actualAmmoCount = adjustRounds * 1
```

- `Unit to Fire` ใช้ mapping กลางเดียวกับ Fire Order DDL และ Firing Sheet display:

| Canonical value | Label ไทย | Gun count |
|---|---:|---:|
| `BATTERY` | `ร้อย.472` | `firingUnit.gunCount` หรือ default `4` |
| `1ST_PLT` | `มว.1` | `2` |
| `2ND_PLT` | `มว.2` | `2` |
| `LEFT` | `คู่ซ้าย` | `2` |
| `CENTER` | `คู่กลาง` | `2` |
| `RIGHT` | `คู่ขวา` | `2` |
| `#1` | `#1` | `1` |
| `#2` | `#2` | `1` |
| `#3` | `#3` | `1` |
| `#4` | `#4` | `1` |

- ถ้าเป็น `BATTERY`, `BTRY`, `กองร้อย`, `ร้อย`, `ร้อย.472`, หรือ `ร้อย.ป.472` และไม่มี `gunCount` จริง ให้ใช้ default `4`
- ข้อมูลเก่า `PLATOON` ให้ fallback เป็น `1ST_PLT` / `มว.1` และนับ `2 กระบอก`
- ข้อความ Fire Order แสดง label ไทย เช่น `ร้อย.472 1 นัด` แต่ payload เก็บ canonical value เพื่อ compatibility
- เลขวงกลมใน worksheet command line เช่น `ร้อย.472 ① HE ...` คือจำนวนที่สั่งต่อกระบอก
- ใน `ADJUST FIRE` คำสั่งยิงเริ่มแรก เช่น `ร้อย.472 #2 ① รบ. ช.ไว` นับ `①` เป็นกระสุนจริง 1 นัดของกระบอกปรับ ไม่คูณ `ร้อย.472`
- หลังคำสั่งยิงเริ่มแรก normal worksheet record flow คูณ `unitToFireGunCount` เฉพาะ Record `ยิงซ้ำ`; `ยิงซ้ำ` ไม่ใช่ ammo identity และไม่เริ่ม phase ใหม่เอง
- M17 Panel 3 Firing Sheet export เป็น overlay เฉพาะ M17: ถ้า M17 row มี `fireType = "ยิงหาผล"` ให้ overlay `จำหน่ายกระสุน` ด้วย `ammo.count * unitToFireGunCount`; rule นี้ไม่เปลี่ยน legacy CFF normal worksheet record flow
- เลขวงกลมใน worksheet ต้องรองรับอย่างน้อย `①` ถึง `㊿`; เช่น `30 ROUNDS` ต้องแสดง `㉚`
- ใน Firing Sheet ค่า `Cell 120` ทุกภารกิจที่มี Fire Order ต้องแสดงจำนวนจริงเป็นเลขวงกลม เช่น `④`
- ตัวอย่าง:
  - `ร้อย.472 1 นัด` และกองร้อยมี `4 กระบอก` -> firing sheet count = `4`
  - `มว.1 1 นัด` -> firing sheet count = `2`
  - `มว.2 1 นัด` -> firing sheet count = `2`
  - `คู่ซ้าย 1 นัด`, `คู่กลาง 1 นัด`, หรือ `คู่ขวา 1 นัด` -> firing sheet count = `2`
  - `#1 1 นัด` -> firing sheet count = `1`
  - `ร้อย.472 2 นัด` และกองร้อยมี `4 กระบอก` -> firing sheet count = `8`
  - Record `ยิงซ้ำ` เป็น `ร้อย.472 1 นัด` -> row count = `4`
  - Record `ยิงซ้ำ` เป็น `มว.1 1 นัด` / `คู่กลาง 1 นัด` -> row count = `2`
  - Record `ยิงซ้ำ` เป็น `#1 1 นัด` -> row count = `1`
  - M17 overlay row `ยิงหาผล` ใช้ mapping เดียวกับ `ยิงซ้ำ` เฉพาะตอน export จาก M17 Panel 3

## Worksheet Boundary Rule
- Firing Sheet display behavior ให้ยึด root `firingsheet.md`; กฎด้านล่างเป็น ammo-count/identity rule ที่ `firingsheet.md` อ้างใช้
- Repeat Fire / `ยซ.` ที่ขยายจำนวนจริงตาม `unitToFireGunCount` ให้ยึด root `firingsheet.md`; M17 `ยิงหาผล` ใช้กฎนี้เฉพาะใน M17 Panel 3 export overlay
- ขีดเส้นใต้ช่อง `จำนวน` และ `ชนิด` เฉพาะเมื่อปิด ammo phase จริง
- Boundary เกิดเมื่อ:
  - row ถัดไปมี `Shell + Fuze` ต่างจาก row ปัจจุบัน
  - row ถัดไปเป็น `จภ.`
- ห้ามถือว่า row ล่าสุดที่ยังไม่มี row ถัดไปเป็น boundary
- ห้ามขีดเส้นใต้ `Cell 120` จาก `mission.status === END_OF_MISSION` อย่างเดียว
- EOM boundary ต้องมาจาก record sequence เช่น `corrections.fireType === 'จบภารกิจ'`
- ถ้าสั่ง `จภ.` ทันทีหลัง Fire Order และไม่มี record row กระสุนก่อนหน้าให้ขีดเส้นใต้ ให้ใช้ `Cell 120` เป็น fallback boundary ทุกกรณี: แสดงจำนวนจริงแบบวงกลมพร้อม `Shell + Fuze` เช่น `④/รบ.ช.ไว` และขีดเส้นใต้ `Cell 120`

## Future Inventory Rule
- การจำหน่ายกระสุน / ammo distribution จะบันทึกตาม `Shell`, `Fuze`, `Charge/Lot`, Firing Unit และจำนวนจริง
- รอบนี้ยังไม่สร้าง schema ใหม่, ไม่เปลี่ยน backend API, และไม่หัก inventory จริง
