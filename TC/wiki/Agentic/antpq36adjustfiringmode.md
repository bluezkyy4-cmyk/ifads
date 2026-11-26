---
tags: [agentic, mirror, an-tpq-36, adjust-fire, backend]
source: TC-3-09.81 Ch.10 radar registration notes
---

# AN/TPQ-36 Adjust Fire Mode Rule (Mirror)

> **Root source-of-truth:** `antpq36adjustfiringmode.md` — page นี้ mirror + cross-link

## Trigger

อ่านไฟล์นี้ก่อนเมื่อ task แตะ `PRIMARY COMPUTATION` DDL `เลือกวิธีปรับการยิง` option `AN/TPQ-36`, Modal `บันทึกผลการยิง` แบบกรอกพิกัดตำบลระเบิด, backend projection จาก burst grid → target ด้วย GTL, Chart Preview TPQ burst plotting, หรือ `MissionRound.corrections.adjustSource = "AN_TPQ_36"`.

## Core Rules

- `AN/TPQ-36` เป็น Adjust Fire method แยกจาก Primary Correction selector และแยกจาก Special Correction
- DDL label ใช้ `AN/TPQ-36`; persist เป็น `adjustFireMethod = "an-tpq-36"` ใน setup/computedData/snapshot
- Frontend recognition ต้องผ่าน shared Adjust Fire resolver และรับ canonical `an-tpq-36` รวมถึง alias เดิม `AN/TPQ-36`, `AN_TPQ_36`, `AN-TPQ-36`, `antpq`, และ `tpq36`
- ไม่แสดง `Lazy Z`
- Primary firing data ใช้ path ปกติของ Primary Computation; ห้ามใช้ M17 direct CHT rule กับ TPQ
- Modal TPQ แสดงช่องกรอกพิกัดตำบลระเบิดให้ผู้ใช้เฉพาะ `E` และ `N`
- ค่า `ALT` เดิมใน saved JSON/projection ยัง preserve ได้เพื่อ backward compatibility แต่ compact TPQ modal ไม่เปิดให้แก้ `ALT`
- Modal TPQ ต้องมีปุ่มเลือกประเภท record ครบ `ปรับการยิง`, `ยิงหาผล`, `ยิงซ้ำ`, `จบภารกิจ`; `ปรับการยิง` และ `ยิงหาผล` เป็น row ที่กรอกพิกัด/คำนวณ/plot ได้
- Backend คำนวณ reverse correction จาก burst grid กลับเข้า target โดยใช้ GTL และยังเก็บผลคำนวณใน projection/save payload แต่ compact TPQ modal ไม่แสดง column ผลการแก้ `ทางทิศ / ทางระยะ / สกต.`:
  - burst ซ้าย GTL → `ขวา`
  - burst ขวา GTL → `ซ้าย`
  - burst เลย/หน้า target ตาม GTL → `ลด`
  - burst สั้น/หลัง target ตาม GTL → `เพิ่ม`
- Grid coordinate ใน repo เป็นหน่วย 10 เมตรสำหรับ range math; target/burst delta ต้องคูณ `10m`
- ข้อมูลไม่ครบ เช่น target grid, active FP, หรือ GTL geometry ต้องคืน warning และห้ามเดา correction เงียบ ๆ
- `ยิงซ้ำ` และ `จบภารกิจ` เป็น lifecycle rows; save ได้ใน `MissionRound` แต่ห้าม plot เป็น burst point; การ save `จบภารกิจ` ต้อง set mission status เป็น `END_OF_MISSION`
- TPQ correction ที่บันทึกด้วย `ammo.count=N` คงเป็นหนึ่ง `MissionRound`/Firing Sheet row พร้อม `shotSpan` เดียว; Gun READY/FIRE แยกทุก actual shot และผลการตรวจแยก observation-only ราย actual shot

## Backend Contract

- Service owner: `backend/src/services/tpq36AdjustFiring.js`
- API:
  - `GET /api/missions/:id/tpq36-adjust-firing`
  - `POST /api/missions/:id/tpq36-adjust-firing/preview`
- ห้ามเพิ่ม table เฉพาะ AN/TPQ-36; persistence ผ่าน existing `MissionRound` และ shared owner `firingPointId + firingUnitId`
- TPQ projection/save ต้องส่ง exact pair ที่เลือก; คู่ใหม่เริ่ม record/FIRE gate ของตนเอง และเมื่อกลับคู่เดิมต้อง restore rows เดิม
- JSON metadata สำคัญ:
  - `corrections.adjustSource = "AN_TPQ_36"`
  - `corrections.burstGrid`
  - optional `corrections.burstAltitude`
  - `corrections.gtlDirection`
  - `corrections.tpq36.alongMeters`
  - `corrections.tpq36.rightMeters`
  - `computed.adjustSource = "AN_TPQ_36"`
- EOM ใช้ canonical `corrections.fireType = "จบภารกิจ"` และ mission status `END_OF_MISSION`

## Frontend Contract

- Hub `บันทึกผลการยิง` เปิด TPQ modal เมื่อ method ปัจจุบันเป็น `an-tpq-36`
- Resolver precedence คือ active pair Fire Order, active pair setup, mission setup list, mission `fireOrder`, mission `computedData`, แล้วค่อย `cff.adjustFireMethod`; text fallback ไป TPQ ใช้ได้เฉพาะ `ADJUST FIRE` ที่ text field มี `AN/TPQ` หรือ `ANTPQ` ชัดเจน
- AA1023 และ CFF TPQ ที่ persist method แล้วต้อง resolve เป็น `AN/TPQ-36` จาก setup/fire-order/computed/CFF data ก่อน text fallback
- Legacy Adjust Fire modal และ M17 modal ยังเป็น workflow แยก
- TPQ modal ส่ง draft rows ไป preview endpoint ระหว่างกรอก และ save ผ่าน `/api/missions/:id/rounds`
- Modal TPQ ใช้ layout compact ไม่แสดง summary block `CFF TGT / FP / GTL / RG` ใน record surface เว้นแต่สั่งเพิ่ม; backend projection target ยังเป็น reference ในการคำนวณย้อนกลับ
- Record surface ของ Modal TPQ แสดงพิกัดเป็น 2 ช่อง `E | N` เท่านั้น ไม่แสดง `ALT` และไม่แสดงผลการแก้ใน modal
- Mobile browser ของ Modal TPQ ใช้ 2 block เท่านั้น: `Block 1 Record` เป็น vertical record list และ `Block 2 Input` มี upper line `ประเภท` + stepper-only `จำนวนนัด`, lower line เป็น numeric input `E | N`, upper footer `แก้ไข / บันทึก / ยกเลิก`, และ footer ปุ่มเต็มกว้าง `บันทึกผลการยิง`
- Chart Preview plot TPQ burst จากพิกัดจริงและวาด relation line จาก target ไป burst
- TPQ ใช้ Chart Preview ปกติ ไม่แสดง toggle `Chart / M17`

## Doctrine References

- [[../TC-3-09.81/ch10-registration|Ch.10 Registration]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
- [[rounding-rule|Rounding Rule]]

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[m17adjustfiringmode|M17 Adjust Firing Mode Rule]]
- [[00-overview|Agentic — Standing Rules Overview]]
