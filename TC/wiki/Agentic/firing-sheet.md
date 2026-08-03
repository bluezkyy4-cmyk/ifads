---
tags: [agentic, mirror, firing-sheet]
source: TC-3-09.81
---

# Firing Sheet Rule (Mirror)

> **Root source-of-truth:** `firingsheet.md` — page นี้ mirror + cross-link

Rule hub สำหรับ behavior ของแผ่นบันทึกการยิง / Firing Sheet / Worksheet อ่านก่อนทุกครั้งเมื่อแก้ UI, cell mapping, worksheet display, underline behavior, snapshot display, หรือ logic ที่ทำให้ค่าบน Firing Sheet เปลี่ยน

## Core Rules (สรุป)

- **Source of truth**: หลังออก/เตรียมออก Fire Order → ใช้ `issueSnapshot` ชุดเดียวกับ Primary Computation; Firing Sheet เป็น display/format layer ก่อน fallback compute → [[shared/issue-snapshot|Issue Snapshot]]
- **Fire Data wording**: display term ของหลักฐานยิงคือ `Fire Data`; คำว่า `Firing Sheet` และ internal fields (`finalData`, `computedData`) ไม่เปลี่ยน
- **Cell 352**: แสดง `Unit - FP` จาก Fire Order snapshot เพื่อแยก worksheet ของ target เดียวกันที่ยิงจากหลาย FP; snapshot เก่า fallback เป็นชื่อหน่วยได้
- **Target number**: preserve `cff.targetNumber` / assign ตอน issue → [[shared/target-number|Target Number]]
- **Fire command line**: ห้ามแสดง `N/A`; non-adjust ใช้ Elements 6-9 → [[shared/element-discipline|Element Discipline]]
- **Adjust initial command**: `ADJUST FIRE` Cell 77 แสดง `Unit + Adjusting Element + circled adjustRounds + Projectile adj + Fuze adj` เช่น `ร้อย.472 #2 ① รบ. ช.ไว` และไม่แสดง `GFT`
- **ใน ยผ.**: ภารกิจปรับการยิงแสดง `methodOfFireEffect` เป็นเลขวงกลมต่อกระบอกในช่อง `ใน ยผ.`
- **Distribution display**: Fire Order summary แสดง label ไทยจาก mapping กลาง (`กรวยปกติ/กรวยปิด/กรวยเปิด/กรวยพิเศษ`) ไม่แสดง canonical raw value ถ้า map ได้
- **Cell 85**: Fire Order Element 5 แสดงไทยเต็มจาก canonical array; ถ้ามี `specialInstructionDetails` ให้ต่อท้ายค่า `mils`
- **Element 6 count**: Fire Order issue เก็บ `methodOfFireEffect` เป็นตัวเลข count ล้วน; Firing Sheet/display เติม `ROUND(S)` เอง
- **Projectile display**: command line/Cell 96 ใช้ไทยย่อจาก mapping กลาง เช่น `HE` -> `รบ.`, `WP` -> `คข.`, `ILLUM` -> `สส.`
- **Lot/Charge display**: command line ใช้ `lotChgEffect` จาก Element 8 DDL แยก `งวดงาน`/`ส่วนบรรจุ` เช่น `งวดงาน ก บจ. 4`; legacy snapshot text แสดงตามเดิม
- **Ammo count/identity/boundary** → [[shared/ammo-count|Ammo Count]]
- **Unit to Fire labels** → [[shared/unit-to-fire-mapping|Unit to Fire Mapping]]
- **Display control**: Firing Sheet modal header เปิด toggle `CELL NO` ข้างปุ่มปิดได้ เพื่อ show/hide ตัวเลขประจำ cell เท่านั้น; default เป็น `OFF`/ซ่อน; ห้ามเปลี่ยน `cellValues`, mapping, snapshot, หรือ persistence
- **Cell number remap**: ทุก cell ที่ render จริงต้องมีหมายเลขประจำจาก layout ที่ remap แล้ว; hidden spacer ไม่ render และไม่กินเลข; record rows ใช้ `16` visible cells ต่อแถว
- **Cell 133**: header แสดง `ทข` เท่านั้น; `ทข` หมายถึง Chart Deflection (`CHT DF`) ของ row นั้น และอธิบายผ่าน tooltip/detail
- **Worksheet typography**: label/value/badge ต้องย่อด้วย responsive clamp + ellipsis/nowrap เพื่อไม่ให้ตัวอักษรล้น cell

## Firing-Sheet-specific (เฉพาะที่นี่)

### Cell Number Remap
- หมายเลข cell ต้องคำนวณจาก worksheet layout ที่ render จริง ไม่ใช้ counter ที่ไหลตาม JSX แบบแก้ยาก
- ทุก rendered cell รวม blank/header ต้องมีเลขประจำ cell ที่ stable สำหรับ QA และ source mapping
- `worksheet-hidden` เป็น spacer เท่านั้น: ไม่ render, ไม่แสดง badge, และไม่กินเลข visible cell
- Record rows มี `16` visible cells ต่อแถว เพราะมี hidden spacer 1 ช่อง; mapping ใช้ `base = recordStart + (rowIndex * 16)`
- Footer Unit/DTG merge ปัจจุบัน: `Cell 353` = merged `Unit - FP` value ที่ `C / E`, `Cell 354` = `วัน และ เวลา` ที่ `E / F`, `Cell 355` = DTG value ที่ `F / H`, `Cell 356` = `หลักฐานกรุยใหม่ พิกัด`, `Cell 357` = survey grid value, `Cell 358` = `ความสูง`, `Cell 359` = merged altitude value ที่ `M / O`, `Cell 360` = `หมายเลขเป้าหมาย`, และ `Cell 361` = target number value
- Legacy pre-Cell-119 global normalization (`>=120 +1`) ต้อง trigger จาก marker ต้น sheet/record เท่านั้น เช่น `Cell 120`, `Cell 143`, หรือ `Cell 147`; footer marker ห้าม trigger global shift เพราะจะเลื่อนค่าปัจจุบัน `Cell 121 -> 122` และ record values เช่น `Cell 159 -> 160`
- Legacy saved sheet จาก temporary footer layouts ที่ target number อยู่ `Cell 362` หรือ `Cell 363` ต้อง normalize โดย shift footer numeric keys ตั้งแต่ `Cell 354` ลงจน target number กลับมาอยู่ `Cell 361`
- Saved sheet ที่ถูก persist ตอน footer-marker bug ทำให้ body values เลื่อน `+1` ต้อง repair เฉพาะ body range โดยย้าย sources `Cell 122` ถึง `Cell 352` กลับหนึ่งช่อง; ห้ามแตะ footer `Cell 353+`
- ช่อง `ใน ยผ.` ใน layout remap ปัจจุบันคือ `Cell 118` และต้องใช้เลขนี้สำหรับ `methodOfFireEffect` ต่อกระบอกใน Adjust Fire

### Adjust Fire Record Count
- `Cell 001` = นัดที่ผ่านมา (ฐานของผลการตรวจ/ผลการแก้)
- `Cell 003` = จำนวน (นัดที่จะยิงใน record ปัจจุบัน)
- `Cell 006` = นัด (หลังรวมจำนวนยิง record ปัจจุบัน)
- สูตร phase เดิม: `Cell 001 + Cell 003 = Cell 006`
- `Cell 003 = 0` → ช่องว่าง, persist `ammo.count = 0`, `Cell 006` = `Cell 001`, ไม่ advance phase counter
- เปลี่ยน `Shell`/`Fuze` → phase ใหม่: `Cell 006` ของ record ใหม่ = `Cell 003` ของ record นั้น

### Adjust Fire FiringSheet Source
- Firing Sheet / Worksheet และ Record of Fire preview ใช้เฉพาะ Record ฝั่ง `ผลการแก้`
- `recordKind = observation` เป็น `ผลการตรวจ-only` และไม่สร้าง row ใน Firing Sheet
- `recordKind = correction` หรือ `combined` เข้า Firing Sheet ได้ โดยเติมเฉพาะ `แก้ทางข้าง / แก้ทางระยะ / แก้ สกต.`
- legacy round ที่ไม่มี `recordKind` ถือเป็น `combined`
- ค่าแก้ว่าง, `0`, หรือ `ไม่แก้` แสดงเป็น `-`

### Repeat Fire / ยซ.
- record `ยิงซ้ำ` → ดึง `Unit To Fire` จาก Fire Order มาแสดง (label ไทยจาก mapping กลาง)
- รูปแบบกองร้อย: `ร้อย.472 ①` (`①` = จำนวนต่อกระบอก ไม่ใช่รวม)
- cumulative count = จำนวนจริงหลังขยาย `unitToFireGunCount`; ตัวอย่าง `ยซ. ร้อย.472 ①` หลัง FFE 4 นัด → บวก `1×4=4`, cumulative `⑧`
- `ยซ.` ที่เปลี่ยน `Shell + Fuze` → ยอด cumulative `จำนวน` นับต่อจาก `Cell 120` ไม่ reset; เส้นใต้/ชนิดใช้ ammo boundary ตาม `Shell + Fuze`

### Record of Fire EOM UX
- ปุ่ม `จบภารกิจ` create/save ทันที (ไม่เป็น draft); record `จบภารกิจ` highlight แดงทั้งแถว
- ปุ่ม `จบภารกิจ` ของ legacy CFF Summary อยู่ใน Record/ผลการแก้ workflow เดิม; ฝั่ง `ผลการตรวจ` ไม่เพิ่ม footer EOM แยก
- record `จบภารกิจ` แสดงเฉพาะ column ประเภท/Cell 008; column อื่นว่าง แต่ Action ยังอยู่; count 0 ไม่เพิ่มยอด
- ห้ามสร้าง record `จบภารกิจ` ซ้ำถ้ามี saved/draft อยู่แล้ว

### M17 Panel 3 Evidence Overlay
- ปุ่ม `แผ่นบันทึกการยิง` ใน Panel 3 ของ M17 Adjust record modal export ทุก row ที่เห็นใน `adjustmentTableRows[]` เป็น Firing Sheet snapshot ของหลักฐานยิง `DF` และ vertical evidence ที่เลือกด้วย toggle `ELEV / QE`
- Toggle Panel 3 default = `ELEV`; ถ้าสลับเป็น `QE` ให้ export `QE` แทน โดยไม่เปลี่ยน `MissionRound` หรือ M17 projection
- เมื่อ Firing Sheet เปิดจากปุ่ม Panel 3 ของ M17 Adjust record modal ต้องเปิดซ้อนบน M17 modal ที่ยัง mounted อยู่ และเมื่อปิด Firing Sheet ต้องกลับไปยัง M17 modal เดิมพร้อม state/scroll/draft เดิม
- Mapping ใช้ 13 rows แรก โดย `base = 143 + (rowIndex * 16)`: label เติมที่ `base` เฉพาะเมื่อ cell เดิมว่าง, Panel 3 `DF` ไปที่ `base + 8` (`ท ที่ใช้ยิง`), และ selected vertical evidence (`ELEV` หรือ `QE`) ไปที่ `base + 13` (`ย`); snapshot เก่าที่ยังไม่มี selected field ให้ fallback เป็น `QE`
- `จำหน่ายกระสุน` ของ M17 overlay ใช้ M17 row ammo evidence ที่ `base + 14`; ถ้า row `fireType = "ยิงหาผล"` ให้คำนวณ `ammo.count * unitToFireGunCount` จาก Fire Order `UNIT TO FIRE`, ถ้าไม่ใช่ `ยิงหาผล` ให้ใช้ `ammo.count` ตาม row
- Saved และ draft rows export ได้ทั้งคู่ แต่ persist เฉพาะ `FiringSheet.cellValues`; ห้ามสร้าง/update `MissionRound` หรือสร้าง M17 sheet model แยกจาก action นี้
- Rule `ยิงหาผล` นี้เป็น M17 overlay-only; normal legacy CFF worksheet record flow ยังคงคูณ `unitToFireGunCount` เฉพาะ `ยิงซ้ำ`

### Special Correction Fire Data Snapshot
- เมื่อ `Special Correction` มี applied batch แล้ว Fire Order ต้อง freeze `computationSnapshot.specialCorrectionFireData = { batchId, primaryGunNumber, rows }`
- Firing Sheet อ่าน snapshot นี้เป็น source หลัก ไม่ recompute Special Correction ใหม่ตอนสร้าง/sync worksheet
- หลังออก Fire Order แล้ว snapshot นี้เป็น immutable evidence ของคู่ `CFF + Firing Point`; การเปลี่ยน DDL/source toggle หรือ compute candidate ใหม่ห้ามเปลี่ยนตัวเลข Fire Data ที่ worksheet ใช้
- Initial Fire Data ใช้ row ของ `primaryGunNumber`; ถ้าไม่มีให้ fallback เป็น row แรก
- Section `คำสั่งยิงขั้นต่อไป` ใช้ per-gun start cell: Gun #1 = `147`, Gun #2 = `179`, Gun #3 = `211`, Gun #4 = `243`; สูตร `147 + (gunIndex * 32)`
- Mapping ต่อ row: `start=#gun`, `start+2=CHT DF`, `start+3=TOT DF`, `start+4=DF`, `start+5=RG`, `start+7=SI`, `start+8=ELEV`, `start+9=QE`, `start+10=จำนวน`, `start+11=ชนิด`
- Ammo count เป็น cumulative per-gun จาก Fire Order `METHOD OF FIRE FOR EFFECT`: #1 = `roundsPerGun`, #2 = `roundsPerGun×2`, ไล่ต่อไปตาม gun rows ที่ใช้ยิง
- ชนิดกระสุนใช้ Fire Order `Projectile/Fuze in Effect` ก่อน แล้วค่อย fallback snapshot row `shell/fuze`

### Round Delete Worksheet Rebuild
- `DELETE /missions/rounds/:roundId` ส่ง `worksheetSyncRequired: true`
- frontend reload mission/sheets แล้ว rebuild normal Fire Order worksheet จาก rounds ปัจจุบันผ่าน worksheet builder เดิม
- ห้ามใช้ partial row clear เป็น default เพราะ cumulative ammo, underline, และ ammo phase boundary ต้อง recompute ทั้งชุด
- rebuild นี้ไม่ overwrite Special Correction หรือ M17 snapshot sheets อัตโนมัติ
- Cancel Fire Order ที่ลบ `MissionRound` เพราะไม่เหลือ issued Fire Order อื่น ต้องส่ง `deletedRoundIds` และ `worksheetSyncRequired` เพื่อให้ frontend reload/sync record modal กับ worksheet state
- ถ้ายังมี Fire Order ของ FP อื่น route ต้องคง `MissionRound` และ warning เพราะ round ยังไม่มี owner ระดับ FP

## Doctrine References

- [[../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Record of Fire / worksheet]]
- [[../TC-3-09.81/ch16-ammunition|Ch.16 Ammunition (Shell/Fuze)]]

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[shared/ammo-count|Ammo Count]]
- [[shared/unit-to-fire-mapping|Unit to Fire Mapping]]
- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[fire-order|Fire Order Rule]]
