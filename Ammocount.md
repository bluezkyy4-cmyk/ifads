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
- หน้า Gun ใช้จำนวนต่อกระบอกจาก command line/active record เป็น actual shots: ถ้าสั่ง `③` คือหนึ่ง evidence row ครอบคลุม 3 นัดจริงใน `shotSpan`; ปืน eligible ต้องทำ `READY → FIRE` แยกครบ 3 รอบ โดย FIRE หนึ่งครั้งเพิ่มยอดจำหน่ายเฉพาะ actual shot ปัจจุบัน.
- ข้อความ READY/FIRE ใช้ actual shot ปัจจุบัน: คำสั่งหนึ่งนัดแสดง `นัดที่ N`; คำสั่งหลาย นัดแสดง `นัดที่ X · รอบ i/N`. หลัง FIRE ที่ยังไม่ครบชุดต้องเลื่อนไปนัดถัดไปและกลับ `NOT_READY`.
- ใน Normal Adjust Fire ให้สร้าง `MissionFireEvent` หนึ่งรายการต่อ actual shot เมื่อ eligible guns ของนัดนั้นยิงครบ; ห้าม materialize นัดอนาคตล่วงหน้า และ retry ของนัดเดิมห้ามสร้าง event/ยอดกระสุนซ้ำ.
- ใน `ADJUST FIRE` คำสั่งยิงเริ่มแรก เช่น `ร้อย.472 #2 ① รบ. ช.ไว` นับ `①` เป็นกระสุนจริง 1 นัดของกระบอกปรับ ไม่คูณ `ร้อย.472`
- เมื่อ correction Record เปลี่ยนเป็น `ยิงหาผล`, `ammo.count` ยังคงเป็นจำนวนต่อกระบอก แต่ recipient scope ขยายเป็นทุกกระบอกของ Firing Unit: จำนวนจริงที่จำหน่าย = `ammo.count × FiringUnit.gunCount` (fallback 4). เช่น `ยิงหาผล 1 นัด` ของหน่วย 4 กระบอกใช้กระสุนรวม 4 นัด และยืนยัน READY/FIRE ครบทุกกระบอกก่อนสร้าง actual-shot event เดียว
- Initial Fire Order ใช้หลักเดียวกัน: `Method of Fire for Effect` คือ `roundsPerGun`; Firing Sheet cell 121 เป็นยอดจำหน่ายรวมทั้ง Unit และห้ามนำไปสร้าง Gun `shotSpan`. เช่น cell 121 เป็น `④` จาก 4 ปืน × 1 นัด แต่ Gun แต่ละกระบอกต้องมี `shotSpan.count = 1`
- หลังคำสั่งยิงเริ่มแรก Record `ยิงซ้ำ` ต้องใช้จำนวนกระบอกจาก firing scope ของ correction Record ก่อนหน้า: `ปรับการยิง`/หลักฐานกะกำหนด = 1 กระบอก, `ยิงหาผล` = ทั้งกองร้อย (`FiringUnit.gunCount`, fallback 4), และ `ยิงซ้ำ` ต่อเนื่องให้สืบ scope เดิม; observation-only/EOM ไม่ใช่ตัวตัดสิน
- ถ้า `ยิงซ้ำ` เป็น correction Record แรกและไม่มี correction ก่อนหน้า ให้สืบ firing scope จาก Initial Fire Order แทน; Direct FFE `BATTERY` ของ Unit 4 ปืนจึงคิด `ยิงซ้ำ 3` เป็น `3 × 4 = 12` ไม่ใช่ 3
- `ยิงซ้ำ` ไม่ใช่ ammo identity และไม่เริ่ม phase ใหม่เอง
- `ยิงซ้ำ` ใช้ Fire Data/หลักฐานยิงที่ส่งสำเร็จของ correction ก่อนหน้าแบบ exact พร้อม firing scope, กส. และชนวนเดิม; เป็นคำสั่งยิงใหม่ที่มี `shotSpan`/จำนวนนัดของตนเอง แต่ต้องเก็บค่าตัวแก้ทางทิศ/ทางระยะ/สกต. เป็น `null` และห้ามนำตัวแก้ของนัดก่อนมาคำนวณซ้ำ.
- Observer Record Evidence ที่เปิด `จบภารกิจ ON` เก็บผลตรวจ/ผลแก้ของ source shot ไว้ใน canonical EOM `recordEvidenceResult`; source shot และ suffix ตั้งแต่นั้นถูก rewind ออกจาก FIRE/Gun evidence และยอดกระสุน, EOM มี `ammo.count = 0`/ไม่มี shot span, และยอดสุดท้ายเท่ากับนัดก่อน source. ถ้า source อยู่กลาง grouped correction ให้เก็บเฉพาะ prefix ก่อน source.
- EOM แบบ `บันทึกหลักฐานกะกำหนด จภ.` ใช้ Shell/Fuze เป็น calculation source ได้ แต่ `ammo.count = 0` ยังคงเด็ดขาด; worksheet แถว EOM เว้นช่อง cumulative count และ ammo type (`base + 14/+15`) เพราะยอดถูกปิดที่แถวยิงก่อนหน้า. Shell/Fuze ในแถวนี้ห้ามเริ่ม ammo phase ใหม่ ห้ามเพิ่ม cumulative count และห้ามส่ง Gun
- Observer `ไม่ยิง ON` เป็น calculation-only correction: คงผลตรวจ ผลแก้ และ computation ใน Record/Firing Sheet แต่บังคับ `ammo.count = 0`, ไม่ส่ง Gun และไม่เปลี่ยน phase/yอดสะสม/เลข actual shot. นัดยิงจริงถัดไปใช้เลข source เดิม; `จภ.` เป็น action แยก.
- Normal Adjust Fire correction persist หนึ่ง `MissionRound` ต่อหนึ่งคำสั่ง: `ammo.count=N` สร้าง `shotSpan` N นัดและ Firing Sheet หนึ่งแถว โดยทุกนัดใช้หลักฐานเดียวกัน; observation-only แยกหนึ่ง record ต่อ actual shot และคง `ammo.count=0`.
- การนับจำนวน, latest record และ ammo phase ของ Record of Fire ต้องทำภายใน exact `missionId + firingPointId + firingUnitId`; ห้ามรวมแถวจาก Unit/FP อื่นแม้เป็น CFF เดียวกัน.
- M17 Panel 3 Firing Sheet export ยังคำนวณ `ยิงหาผล` ด้วย `ammo.count * unitToFireGunCount`; Normal legacy CFF `ยิงหาผล` ใช้ทุกกระบอกของ Firing Unit และ `ยิงซ้ำ` สืบ scope จาก correction ก่อนหน้า
- เลขวงกลมใน worksheet ต้องรองรับอย่างน้อย `①` ถึง `㊿`; เช่น `30 ROUNDS` ต้องแสดง `㉚`
- ใน Firing Sheet ค่า `Cell 120` ทุกภารกิจที่มี Fire Order ต้องแสดงจำนวนจริงเป็นเลขวงกลม เช่น `④`
- ตัวอย่าง:
  - `ร้อย.472 1 นัด` และกองร้อยมี `4 กระบอก` -> firing sheet count = `4`
  - `มว.1 1 นัด` -> firing sheet count = `2`
  - `มว.2 1 นัด` -> firing sheet count = `2`
  - `คู่ซ้าย 1 นัด`, `คู่กลาง 1 นัด`, หรือ `คู่ขวา 1 นัด` -> firing sheet count = `2`
  - `#1 1 นัด` -> firing sheet count = `1`
  - `ร้อย.472 2 นัด` และกองร้อยมี `4 กระบอก` -> firing sheet count = `8`
  - Correction Record `ยิงหาผล 1 นัด` และหน่วยมี `4 กระบอก` -> row เพิ่มยอด `4`
  - Record `ยิงซ้ำ` หลัง `ปรับการยิง` 1 กระบอก และสั่ง 1 นัด -> row count = `1`
  - Record `ยิงซ้ำ` หลัง `ยิงหาผล` และกองร้อยมี 4 กระบอก สั่ง 1 นัดต่อกระบอก -> row count = `4`
  - Record `ยิงซ้ำ` ต่อจาก `ยิงซ้ำ` ให้สืบว่าต้นทางเป็น 1 กระบอกหรือทั้งกองร้อย
  - M17 overlay row `ยิงหาผล` ใช้ mapping เดียวกับ `ยิงซ้ำ` เฉพาะตอน export จาก M17 Panel 3

## Worksheet Boundary Rule
- Firing Sheet display behavior ให้ยึด root `firingsheet.md`; กฎด้านล่างเป็น ammo-count/identity rule ที่ `firingsheet.md` อ้างใช้
- Repeat Fire / `ยซ.` ใช้ firing scope ที่สืบจาก Record ก่อนหน้าตาม root `firingsheet.md`; M17 `ยิงหาผล` ใช้กฎของ M17 Panel 3 export overlay เดิม
- ขีดเส้นใต้ช่อง `จำนวน` และ `ชนิด` เฉพาะเมื่อปิด ammo phase จริง
- Boundary เกิดเมื่อ:
  - row ถัดไปมี `Shell + Fuze` ต่างจาก row ปัจจุบัน
  - row ถัดไปเป็น `จภ.`
- ห้ามถือว่า row ล่าสุดที่ยังไม่มี row ถัดไปเป็น boundary
- ห้ามขีดเส้นใต้ `Cell 120` จาก `mission.status === END_OF_MISSION` อย่างเดียว
- EOM boundary ต้องมาจาก record sequence เช่น `corrections.fireType === 'จบภารกิจ'`
- ถ้าสั่ง `จภ.` ทันทีหลัง Fire Order และไม่มี record row กระสุนก่อนหน้าให้ขีดเส้นใต้ ให้ใช้ `Cell 120` เป็น fallback boundary ทุกกรณี: แสดงจำนวนจริงแบบวงกลมพร้อม `Shell + Fuze` เช่น `④/รบ.ช.ไว` และขีดเส้นใต้ `Cell 120`

## Gun Record Expenditure Projection

- `แผ่นบันทึกการยิง` ฝั่ง Gun แสดงยอดจำหน่ายของปืนกระบอกปัจจุบันเท่านั้น โดยนับจาก `GunlineCommand.commandData.shotStatuses[actualShot].status === "FIRED"` ที่ยืนยันแล้ว; `RECEIVED`, `NOT_READY`, `READY`, `HOLD` และค่าว่างไม่เพิ่มยอด.
- Record ที่มี `shotSpan` หลายนัดนับแยกทุก actual shot ใน span; ถ้า FIRE เพียงบางนัดให้บวกเฉพาะนัดที่เป็น `FIRED`.
- แยกยอดสะสมและยอดสรุปด้วย canonical `Shell + Fuze`; alias เช่น `HE/รบ.` และ `Q/QUICK/ช.ไว` ต้อง normalize เป็นกลุ่มเดียวกัน แต่ห้ามรวมชนวนต่างชนิด; `Charge/Lot` ยังไม่ใช้เป็นกุญแจแบ่งกลุ่มในรอบนี้.
- ข้อมูล legacy ที่ขาด per-shot status ต้องขึ้นคำเตือนว่าประวัติ FIRE ไม่ครบ และห้ามเดายอดจาก command status หรือจำนวนที่สั่ง.
- per-shot `FIRED` ที่ไม่มี Record `Shell + Fuze` ครอบอยู่เป็น unmatched/stale state: ให้แจ้งจำนวนนัดที่จับคู่ไม่ได้ และห้ามเอาไปรวมกับชนิดกระสุนล่าสุด. EOM/no-fire row ที่ไม่มี ammo identity ไม่เพิ่มยอด.
- Projection นี้เป็น read-only display/accounting ของ Gun; ไม่สร้าง schema/API ใหม่ ไม่แก้ canonical Firing Sheet และไม่หัก inventory จริง.

## Future Inventory Rule
- การจำหน่ายกระสุน / ammo distribution จะบันทึกตาม `Shell`, `Fuze`, `Charge/Lot`, Firing Unit และจำนวนจริง
- รอบนี้ยังไม่สร้าง schema ใหม่, ไม่เปลี่ยน backend API, และไม่หัก inventory จริง

## Mass Fire Count Rule

- Fire For Effect: จำนวนเริ่มต้นของแต่ละ Lower Unit = `methodOfFireEffect × gunCount` จาก Unit Detail.
- Mass Fire `ADJUST FIRE` เลือก Adjusting Element เพียง 1 กระบอกจากสมาชิกทั้งสองหน่วย: initial `adjustRounds` และ `ยิงซ้ำ N` ก่อน `ยิงหาผล` เพิ่มกระสุนเฉพาะ Unit ของปืนที่เลือกเท่ากับจำนวนต่อปืน และ Unit standby เพิ่ม `0`.
- เมื่อมี Record `ยิงหาผล`, สมาชิกแต่ละหน่วยเพิ่ม `ammo.count × gunCount` แยกกัน. `ยิงซ้ำ N` หลัง transition นี้เพิ่ม `N × gunCount` ให้ทั้งสองหน่วย; Higher summary เก็บ cumulative LEFT/RIGHT แยกกันและห้ามนำยอดข้าม Unit.
- Mass Fire legacy ที่ไม่มี `massFire.adjustingContext` ใช้กฎเดิมเพื่อรักษา Record/Firing Sheet ที่ออกแล้ว.
- Higher initial count ใช้ Cell 158/174 และ ammo type ใช้ 159/175; Cell 121 แสดงยอดแยก เช่น `⑥ / ⑥`. Lower แสดงเฉพาะ count/history ของตนเอง.
- EOM และ lifecycle-only companion มี `ammo.count=0` และห้ามเพิ่มยอด; ammo boundary สุดท้ายคำนวณแยก Unit และ Shell+Fuze.

## Fire Order Execution Boundary (`#N`) — 2026-11-27

- Ammo ledger ต้อง scope ด้วย `Mission + Firing Unit + Firing Point + executionId`. การออก Fire Order ใหม่ `#N+1` เริ่ม running total ของ execution ใหม่จากศูนย์และห้าม carry จำนวนจาก `#N` ก่อนหน้า.
- Gunline, Firing Sheet และ summary ที่เลือก `#N` ต้องนับเฉพาะ confirmed FIRE/rounds ของ execution นั้น. Target Number, Unit และ FP เหมือนกันไม่อนุญาตให้รวมยอดหาก `executionId` ต่างกัน.
- Aggregate ระดับภารกิจหรือ inventory ในอนาคตอาจรวมหลาย executions ได้เฉพาะเมื่อแสดง breakdown ต่อ `#N` และ Shell+Fuze ชัดเจน; ห้ามใช้ aggregate กลับไปเปิด READY/FIRE หรือ evidence ของ execution ใด execution หนึ่ง.
