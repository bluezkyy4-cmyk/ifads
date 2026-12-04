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
- **Issued Unit label**: Cell 67, 77 และ 118 ที่ใช้ `BATTERY` ต้องแสดง Firing Unit จาก issued Fire Order snapshot; ถ้ามี snapshot ห้าม fallback เป็น `ร้อย.472` หรือ current UI Unit และ HUB/DUAL/Classic ต้องใช้ formatter เดียวกัน
- **Display control**: Firing Sheet modal header เปิด toggle `CELL NO` ข้างปุ่มปิดได้ เพื่อ show/hide ตัวเลขประจำ cell เท่านั้น; default เป็น `OFF`/ซ่อน; ห้ามเปลี่ยน `cellValues`, mapping, snapshot, หรือ persistence
- **Cell number remap**: ทุก cell ที่ render จริงต้องมีหมายเลขประจำจาก layout ที่ remap แล้ว; hidden spacer ไม่ render และไม่กินเลข; record rows ใช้ `16` visible cells ต่อแถว
- **Cell 133**: header แสดง `ทข` เท่านั้น; `ทข` หมายถึง Chart Deflection (`CHT DF`) ของ row นั้น และอธิบายผ่าน tooltip/detail
- **Absolute mil display**: `DIR / CHT DF / ท ที่ใช้ยิง` แสดง 4 หลักหลัง Round Half to Even และ normalize `0000–6399`: Cell 30/46, Cell 89/106 และ record `base + 6 / base + 8` ทุกประเภท Firing Sheet. Correction magnitude เช่น `base + 7` คงรูปแบบตัวเลขปกติ.
- **Worksheet typography**: label/value/badge ต้องย่อด้วย responsive clamp + ellipsis/nowrap เพื่อไม่ให้ตัวอักษรล้น cell
- **Record header surface**: Cell 128–143 (`worksheet-header`) ใช้ tactical-green surface แทน family เหลือง/น้ำตาล—Night เป็นเขียวเข้ม, Day เป็น tonal green—ร่วมกันใน HUB/DUAL/Classic และทุก responsive consumer โดยไม่เปลี่ยน A–U grid, cell number, mapping, print geometry หรือเพิ่ม glow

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
- Worksheet computation/auto-sync resolve Unit/FP จาก issued Fire Order/setup ก่อน, current HUB Unit + Active FP สำหรับ CFF ใหม่ก่อน issue, และ legacy `cff.firingUnit` เป็น fallback เท่านั้น. ใช้ firing data จาก exact FP และห้ามทำ DF/QE ว่างเพียงเพราะ CFF ใหม่ไม่มี Unit ฝังใน JSON.
- Firing Sheet / Worksheet และ Record of Fire preview ใช้เฉพาะ Record ฝั่ง `ผลการแก้`
- `recordKind = observation` เป็น `ผลการตรวจ-only` และไม่สร้าง row ใน Firing Sheet
- `recordKind = correction` หรือ `combined` เข้า Firing Sheet ได้ โดยเติมเฉพาะ `แก้ทางข้าง / แก้ทางระยะ / แก้ สกต.`
- legacy round ที่ไม่มี `recordKind` ถือเป็น `combined`
- ค่าแก้ว่าง, `0`, `ไม่แก้` หรือ directional zero เช่น `สูงขึ้น 0` / `ต่ำลง 0` แสดงเป็น `-`; calculation ใช้ zero fallback โดยไม่ persist `-`
- เมื่อชนวนเปลี่ยนจาก ammo phase ก่อนหน้า ให้ `base + 4` แสดงชนวนใหม่เฉพาะแถวแรก เช่น `Cell 244 = ช.เวลา`; ชนวนเดิมในแถวถัดไปไม่แสดงซ้ำ และ repeat/EOM label มี precedence

### Repeat Fire / ยซ.
- record `ยิงซ้ำ` → column `ภต/วิธียิง/กส./ชนวน` (`base + 4`) แสดง `ยซ. <จำนวนวงกลม>` และไม่แสดง Unit to Fire
- ตัวอย่าง: `ยซ. ①`, `ยซ. ③`; เลขวงกลมคือจำนวนต่อกระบอก ไม่ใช่ยอดรวม
- cumulative count ของ `ยิงซ้ำ` ใช้ firing scope จาก correction ก่อนหน้า: ปรับการยิง/หลักฐานกะกำหนด = 1 กระบอก, ยิงหาผล = ทั้งกองร้อย (`gunCount`, fallback 4), และยิงซ้ำต่อเนื่องสืบ scope เดิม
- ถ้า `ยิงซ้ำ` เป็น correction แถวแรก ให้ fallback ไปยัง Initial Fire Order scope; Direct FFE เริ่ม `④` และยิงซ้ำ `③` ด้วย 4 ปืนต้องสะสมเป็น `⑯`
- Correction Record `ยิงหาผล` เพิ่ม cumulative count ด้วย `ammo.count × FiringUnit.gunCount`; `ammo.count` และ actual-shot span ยังคงเป็นจำนวนต่อกระบอก
- Initial Fire Order cell 121 เป็นยอดรวมทั้ง Unit; Gunline initial `count/shotSpan` ต้องใช้จำนวนต่อกระบอกจาก Fire Order. ค่า `④` ของ 4 ปืน × 1 นัดจึง project เป็น 1 actual shot ต่อ Gun ไม่ใช่ 4 shots ต่อ Gun
- `ยซ.` ที่เปลี่ยน `Shell + Fuze` → ยอด cumulative `จำนวน` นับต่อจาก `Cell 120` ไม่ reset; เส้นใต้/ชนิดใช้ ammo boundary ตาม `Shell + Fuze`

### Record of Fire EOM UX
- ปุ่ม `จบภารกิจ` create/save ทันที (ไม่เป็น draft); record `จบภารกิจ` highlight แดงทั้งแถว
- EOM จาก Observer Record Evidence แสดงชื่อเต็ม `บันทึกหลักฐานกะกำหนด จภ.` ใน Record of Fire แต่ worksheet ใช้ `บันทึกหลักฐานฯ/จภ.` ที่ช่องประเภทและ column `ภต/วิธียิง/กส./ชนวน` (`base + 4`; เช่น Cell 292). เติมผลการแก้และ computed firing data จาก nested `recordEvidenceResult` ให้ครบ แต่เว้นช่อง `จำหน่ายกระสุน/ชนิด` (`base + 14/+15`; เช่น Cell 302–303) เพราะ EOM row ไม่ยิงและยอดถูกตัดที่แถวก่อนหน้า; source shot/suffix ยังถูก rewind, grouped row เก็บ prefix และ count 0
- ปุ่ม `จบภารกิจ` ของ legacy CFF Summary อยู่ใน Record/ผลการแก้ workflow เดิม; ฝั่ง `ผลการตรวจ` ไม่เพิ่ม footer EOM แยก
- record `จบภารกิจ` ที่ไม่มี Record Evidence แสดงเฉพาะ column ประเภท/Cell 008; EOM แบบมีหลักฐานเป็น full row ตามกฎข้างต้น โดยทั้งคู่ count 0 ไม่เพิ่มยอดและไม่ส่ง Gun
- record `ไม่ยิง` แสดงผลตรวจ ผลแก้ และ computed firing data ตามปกติ แต่ count 0, ไม่ส่ง Gun, ไม่เปลี่ยน Shell+Fuze phase/ยอด/เลข actual shot; worksheet-to-Gun mapping ต้องข้ามแถวนี้โดยไม่เลื่อนข้อมูลของแถวจริงถัดไป
- ammo underline ต้องข้าม record `ไม่ยิง` และลงที่แถวยิงจริงก่อน EOM หรือก่อนเปลี่ยน Shell+Fuze
- ห้ามสร้าง record `จบภารกิจ` ซ้ำถ้ามี saved/draft อยู่แล้ว
- FDO/Observer ใช้ EOM transaction เดียวกัน: canonical EOM count 0 + status + worksheet sync ในครั้งเดียว และ idempotent เพื่อให้ ammo underline ตรงกัน

### M17 Panel 3 Evidence Overlay
- ปุ่ม `แผ่นบันทึกการยิง` ใน Panel 3 ของ M17 Adjust record modal export ทุก row ที่เห็นใน `adjustmentTableRows[]` เป็น Firing Sheet snapshot ของหลักฐานยิง `DF` และ vertical evidence ที่เลือกด้วย toggle `ELEV / QE`
- Toggle Panel 3 default = `ELEV`; ถ้าสลับเป็น `QE` ให้ export `QE` แทน โดยไม่เปลี่ยน `MissionRound` หรือ M17 projection
- เมื่อ Firing Sheet เปิดจากปุ่ม Panel 3 ของ M17 Adjust record modal ต้องเปิดซ้อนบน M17 modal ที่ยัง mounted อยู่ และเมื่อปิด Firing Sheet ต้องกลับไปยัง M17 modal เดิมพร้อม state/scroll/draft เดิม
- Mapping ใช้ 13 rows แรก โดย `base = 143 + (rowIndex * 16)`: label เติมที่ `base` เฉพาะเมื่อ cell เดิมว่าง, Panel 3 `DF` ไปที่ `base + 8` (`ท ที่ใช้ยิง`), และ selected vertical evidence (`ELEV` หรือ `QE`) ไปที่ `base + 13` (`ย`); snapshot เก่าที่ยังไม่มี selected field ให้ fallback เป็น `QE`
- `จำหน่ายกระสุน` ของ M17 overlay ใช้ M17 row ammo evidence ที่ `base + 14`; ถ้า row `fireType = "ยิงหาผล"` ให้คำนวณ `ammo.count * unitToFireGunCount` จาก Fire Order `UNIT TO FIRE`, ถ้าไม่ใช่ `ยิงหาผล` ให้ใช้ `ammo.count` ตาม row
- Saved และ draft rows export ได้ทั้งคู่ แต่ persist เฉพาะ `FiringSheet.cellValues`; ห้ามสร้าง/update `MissionRound` หรือสร้าง M17 sheet model แยกจาก action นี้
- M17 overlay ใช้ `UNIT TO FIRE` ตาม snapshot; Normal legacy CFF `ยิงหาผล` ใช้ทุกกระบอกของ Firing Unit และ `ยิงซ้ำ` ใช้ firing scope จาก correction ก่อนหน้าที่มีผลจริงตาม [[shared/ammo-count|Ammo Count]]

### Special Correction Fire Data Snapshot
- ค่า Table F `DRIFT` อาจ interpolate ได้ถึง 0.1 mil เพื่อเป็น raw audit แต่ Cell 63/`ตัวแก้ ท.` และค่า correction ที่ใช้สร้าง `ท ที่ใช้ยิง` ต้อง express เป็น nearest `1 mil` ด้วย Round Half to Even ตาม TC 3-09.81 Ch.9 Table 9-9; ห้ามเขียน raw decimal ลง firing evidence.
- เมื่อ `Special Correction` มี applied batch แล้ว Fire Order ต้อง freeze `computationSnapshot.specialCorrectionFireData` schema version 2 พร้อม exact `Unit + FP + CFF`, pair/batch identity, mode/source/geometry/firing conditions/inputs, correction policy/source evidence และ per-gun rows
- Per-gun row ต้องเก็บทั้ง compact Fire Data และ audit evidence เดิม: position/frame/adjust, total corrections, final data, worksheet cells, firing-sheet reference และ metadata. DUAL Mass Fire ให้ backend rebuild canonical issued snapshot จาก applied batch/results ในฐานข้อมูลและตรวจ roster ก่อน issue
- Firing Sheet อ่าน snapshot นี้เป็น source หลัก ไม่ recompute Special Correction ใหม่ตอนสร้าง/sync worksheet
- หลังออก Fire Order แล้ว snapshot นี้เป็น immutable evidence ของ exact `Unit + FP + CFF`; การเปลี่ยน DDL/source toggle หรือ compute candidate ใหม่ห้ามเปลี่ยนตัวเลข Fire Data ที่ worksheet ใช้
- Initial Fire Data ใช้ row ของ `primaryGunNumber`; ถ้าไม่มีให้ fallback เป็น row แรก
- Section `คำสั่งยิงขั้นต่อไป` วาง per-gun rows ติดกันโดยไม่เว้นบรรทัด: start cell Gun #1 = `148`, #2 = `164`, #3 = `180`, #4 = `196`; สูตร `148 + (gunIndex * 16)`
- Mapping ต่อ row: `start=#gun`, `start+2=CHT DF`, `start+3=TOT DF`, `start+4=DF`, `start+5=RG`, `start+7=SI`, `start+8=ELEV`, `start+9=QE`, `start+10=จำนวน`, `start+11=ชนิด`
- Ammo count เป็น cumulative per-gun จาก Fire Order `METHOD OF FIRE FOR EFFECT`: #1 = `roundsPerGun`, #2 = `roundsPerGun×2`, ไล่ต่อไปตาม gun rows ที่ใช้ยิง
- ชนิดกระสุนใช้ Fire Order `Projectile/Fuze in Effect` ก่อน แล้วค่อย fallback snapshot row `shell/fuze`

### Round Delete Worksheet Rebuild
- `DELETE /missions/rounds/:roundId` ส่ง `worksheetSyncRequired: true`
- frontend reload mission/sheets แล้ว rebuild normal Fire Order worksheet จาก rounds ปัจจุบันผ่าน worksheet builder เดิม
- ห้ามใช้ partial row clear เป็น default เพราะ cumulative ammo, underline, และ ammo phase boundary ต้อง recompute ทั้งชุด
- rebuild นี้ไม่ overwrite Special Correction หรือ M17 snapshot sheets อัตโนมัติ
- Cancel Fire Order ที่ลบ `MissionRound` เพราะไม่เหลือ issued Fire Order อื่น ต้องส่ง `deletedRoundIds` และ `worksheetSyncRequired` เพื่อให้ frontend reload/sync record modal กับ worksheet state
- Normal Adjust Fire correction delete ต้องคืน suffix ids และ `worksheetSyncRequired`; frontend reload mission/sheets แล้ว rebuild Normal Firing Sheet จาก correction ที่เหลือ โดยไม่ overwrite M17/TPQ36/Special snapshot.
- ถ้ายังมี Fire Order ของ FP อื่น route ต้องคง `MissionRound` และ warning เพราะ round ยังไม่มี owner ระดับ FP
- Issued Mass Fire group cancel เป็นข้อยกเว้นแบบ destructive: หลังยืนยันให้ลบ sheet `LEFT/RIGHT/HIGHER` กับ exact member Unit+FP record rows/dispatch พร้อมกัน, คืน deleted ids/counts + `worksheetSyncRequired`, และห้าม 409 เพียงเพราะมี Record of Fire.

## Grid And Observer Direction In Cell 18

- Grid CFF แสดง Cell 18 เป็น `XXXX YYYY (ภต XXXX)` โดย `ภต` คือทิศ Observer → Target ที่ snapshot ใน CFF.
- Fire Order computation snapshot freeze ข้อความ Cell 18. ภารกิจเก่าที่ไม่มี `observerTargetDirection` คำนวณ fallback จาก Observer snapshot ใน CFF เท่านั้น; ถ้าพิกัดไม่ครบให้แสดงเฉพาะ Grid เดิม.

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

## ส่งหลักฐานไป Gun

- Initial Fire Order เป็นหลักฐานของนัดแรกโดยตัวมันเองและต้องถูก freeze ใน Gunline command ตอนออกคำสั่ง; initial row จึงไม่มีปุ่ม `ส่งหลักฐาน`. Firing Sheet ที่สร้างตามมามีหน้าที่ enrich การแสดงผลเท่านั้น และห้าม overwrite exact Unit/FP/Gun, DF/QE หรือจำนวนต่อกระบอกของหลักฐานเริ่มแรก.
- Normal Adjust Fire Firing Sheet ใช้ screen-only action column ต่อจาก `ชนิด`; action cell อยู่ใน CSS Grid เดียวกับ record row แต่ห้ามเปลี่ยน A–U/cell number, persist ลง `cellValues` หรือพิมพ์ action.
- Desktop action column ใช้ row track เดียวกับ worksheet โดยตรงและกว้างคงที่ `42px` เพื่อให้ปุ่มตรงกึ่งกลาง record row ทุกแถวโดยไม่ใช้ overlay หรือ row offset แยก. ปุ่มบน desktop แสดงเฉพาะไอคอน Lucide ขนาดเล็ก; สถานะเต็มต้องอยู่ใน `title`/`aria-label` และห้ามให้ข้อความขยายความกว้างคอลัมน์. Mobile action dock ยังคงแสดงข้อความเต็ม.
- ADMIN/FDO ส่งได้เฉพาะ saved correction/combined row ที่พร้อมยิง: record ปกติต้องมี correction และ DF/QE ส่วน repeat ต้อง reuse immutable evidence snapshot กับ recipient Gun set จาก dispatch ก่อนหน้าแบบ exact; ไม่รวม draft, observation-only, EOM, M17, TPQ-36 และ Special Correction.
- DUAL MIRROR เปิด Firing Sheet ของ exact Mission+Unit+FP ได้จากปุ่ม `ดู Firing Sheet` เพื่อตรวจสอบเท่านั้น. Surface ต้องเป็น read-only โดยไม่ render action column/mobile dock ส่งหลักฐาน และห้ามเรียก gun-dispatch GET/POST; CONTROL คงพฤติกรรมเดิม.
- Correction record ที่ `ammo.count=N` แสดงหนึ่ง worksheet row และ dispatch snapshot เดียวพร้อม `shotSpan`; actual shot ทุกนัดทำ READY/FIRE แยกกันโดย reuse snapshot เดิม. FIRE แต่ละรอบสร้าง event เฉพาะนัดปัจจุบันและตั้งนัดถัดไปเป็น NOT READY; observation-only ยังคงแยกหนึ่ง record ต่อ event และไม่สร้าง worksheet row.
- Dispatch snapshot ผูก `MissionRound + FiringSheet + FP`, ส่ง final fire data และค่าแก้ไปทุก Gun ใน Unit to Fire, แล้วตั้ง shot เป็น NOT READY. Edit หลังส่งต้องส่ง version ใหม่; confirmed FIRE ห้ามส่งซ้ำ.
- Dispatch record เก็บ `shell`, `fuze` และ `fuzeSetting` จากช่อง `ว.` (`base + 5`) ของแถวเดียวกับ DF/QE. Snapshot ใหม่ที่มีค่าแล้วต้องชนะ Sheet ปัจจุบัน; snapshot เก่าที่ไม่มี `fuzeSetting` fallback จาก exact row ของ linked Firing Sheet เท่านั้น และห้ามใช้ `ใน ยผ.` หรือ initial Fire Order แทน.
- Dispatch refresh เป็น `mission-round-gun-dispatch` ไม่ใช่การแก้ `firing-sheet`; UI ต้องรักษา Sheet/FP/Record ที่กำลังเปิดและห้ามล้างข้อมูลจาก transient refresh failure.
- หลัง POST `gun-dispatch` สำเร็จ Firing Sheet ต้องแจ้ง mutation ภายใน browser ให้ HUB/DUAL CONTROL ของ Mission เดียวกัน refresh `GUNLINE STATUS` ทันทีผ่าน refresh queue เดิม เพื่อเปิด READY จาก canonical dispatch โดยไม่รอ Socket/polling; ห้ามกระทบ panel ของ Mission อื่นหรือ reset worksheet selection.
- Record id ใหม่ที่ชนกับ FireEvent ของหมายเลขนัดเดิมต้องแสดง `ตรวจใหม่และส่งหลักฐาน` แทน FIRED; เมื่อส่งให้ rewind เฉพาะ shot นั้นทุก FP เป็น NOT READY โดยคงนัดอื่นไว้. Legacy round ที่ `gunDispatchRequired=false` ยังคงล็อกจาก FireEvent เดิม.

## Precision Registration Source Cells

- Precision Registration ใช้ record สุดท้ายก่อน EOM ที่มี Fire Data ครบเป็น DHD reference สำหรับ DHD DF/RG/ELEV/QE; `จภ.` และ `บันทึกหลักฐานฯ/จภ.` เป็น lifecycle boundary ไม่ใช่ firing solution row ปกติ
- Mapping ของ record row คือ `base = 144 + (rowIndex × 16)`: TI ที่ยิง `base + 5`, DHD DF/ท ใช้ยิง `base + 8`, RG @ ELEV `base + 9`, DHD ELEV `base + 12`, ADJ QE/มุมยิง `base + 13`
- DHD TI ใช้ TI จากแถว `บันทึกหลักฐานฯ/จภ.` เมื่อมีค่า; ถ้าไม่มีจึง fallback ไป TI ของ record ยิงสุดท้าย. TI @ ELEV ต้อง interpolate จาก Table F ด้วย DHD ELEV และห้ามคัดลอก DHD TI มาใช้
- ใช้ `TOT TI CORR = DHD TI − TI @ ELEV` และ `TK = DHD TI ÷ TI @ ELEV`; ค่าว่าง/นอกช่วง Table F ต้องเป็น `—` ไม่ normalize เป็นศูนย์หรือใช้ค่าอื่นแทน
- Modal/saved correction แสดง source Cell ของ DHD TI แยกจาก source `TABLE F · EL <DHD ELEV>` ของ TI @ ELEV เพื่อ audit ย้อนกลับได้

## Mass Fire Firing Sheets

- Lower member sheet คำนวณ correction row จาก issued computation snapshot ของ exact `Unit + FP` และ persist Fire Data ลง `MissionRound.computed` พร้อม source signature; เมื่อ correction, ammo, issued snapshot หรือ exact context เปลี่ยน ต้อง invalidate DF/QE เก่า.
- Member sheet ที่เขียนได้คง action column เสมอ. Correction ที่ยังไม่มี DF/QE แสดง `ส่งหลักฐาน` แบบ disabled พร้อมเหตุผล แล้ว enable หลัง background computation/realtime refresh โดยไม่ปิด modal. Initial/observation/EOM/separator/blank ไม่มีปุ่ม; Higher read-only.
- หลัง dispatch ให้ `gunEvidenceRows[roundId].record` เป็น canonical evidence ของ actual shot แม้ stored Mass Fire projection ยังไม่เพิ่ม correction row. Gunline ต้อง merge/fallback record ตาม `shotSpan`; สถานะ ✓ และ READY gate ต้องตรงกัน.
- Mass Fire record body วาดอย่างน้อย 13 tracks ความสูงเท่ากัน รวม blank/separator; มากกว่า 13 จึง scroll ภายในโดย header/footer คงที่.
- หนึ่ง group สร้าง 3 แผ่น เรียง `LEFT member → RIGHT member → Higher summary`.
- Lower member sheet แสดง exact Unit+FP ของตนเท่านั้นทั้ง Primary, footer และ record history; ห้ามมี placeholder/yield ของสมาชิกอีกหน่วย.
- Higher วาง initial LEFT/RIGHT ติดกันตั้งแต่ Cell 144: label Cell 148/164, fire data 150–157/166–173, count 158/174 และ ammo type 159/175. Cell 121 แสดงยอดแยก เช่น `⑥ / ⑥`; ห้ามสะสมข้าม Unit.
- DUAL Special Correction เป็นข้อยกเว้นแบบ per-gun: member sheet เรียง `#1…#N` ติดกันโดยไม่มี blank row; Higher เรียง per-gun rows ของ Unit แรกทั้งหมด แล้ว blank/separator exactly 1 แถว ก่อน Unit ที่สองทั้งหมด. แบบ `6 + 6` ต้องเต็ม 13 tracks เป็น `6 + 1 + 6` และ reset cumulative ammo ต่อ Unit.
- `ยิงซ้ำ` เป็น group action แบบ atomic สอง exact contexts. Higher แสดงสมาชิกสองแถวติดกันและเว้นหนึ่งแถวก่อนคู่ถัดไป; member sheet แสดงเฉพาะแถวของตนต่อเนื่อง. EOM ไม่เพิ่มกระสุนและปิด boundary แยกตาม Unit.
- Record rows project จาก canonical rounds ตอนอ่านเพื่อรองรับ sheet เก่าโดยไม่ migration; frozen initial computation คงเดิมและ normal worksheet auto-sync ห้าม overwrite. Legacy one-sided repeat แสดง companion เป็น virtual read-only row เท่านั้นและไม่มี Gun dispatch ปลอม.
- ปุ่มส่งหลักฐานของ member sheet ต้องผูก `roundId` canonical ของ exact `Unit + FP` เท่านั้น. ถ้า Mass Fire `ยิงซ้ำ` เก่ามี Record เพียงฝั่งเดียว ให้ backfill สร้าง companion round ของสมาชิกที่ขาดและเติม `massFireGroupId + massFireActionId` ชุดเดียวกันก่อน จึงเปิด action ได้; ห้ามนำ `roundId` ของอีกหน่วยมาใช้แทน.
- เฉพาะ Mass Fire ให้ตรึง Cell 1–143, record header 128–143 และ footer 352–361; body ตั้งแต่ Cell 144 เลื่อนแนวตั้งภายใน. แถวเกิน 13 ใช้ badge `R14+`; Normal sheet ไม่เปลี่ยน.
- `เปิด Firing Sheet รวม` resolve exact `Mission + Mass Fire groupId` และเปิด modal เดียวพร้อมแท็บ `LEFT / RIGHT / HIGHER` โดยไม่พึ่ง active-Mission cache; socket refresh ต้องรักษาแท็บปัจจุบัน. Higher เป็น read-only เสมอ; Lower member ส่งหลักฐานได้เฉพาะ ADMIN, Owner ของ Higher FDC หรือ Owner ของ Direct FDC ของ member โดย backend ตรวจซ้ำก่อน dispatch.

## Canonical Sheet and Dispatch Identity (2026-11-26)

- Sheet persist relational `Mission + Unit + FP`, immutable kind/context key และ optional Mass Fire group; relational identity ชนะชื่อ/JSON/current selection.
- Target เดียวกันแยก worksheet ตาม exact context เสมอ: `ร้อย.ป.473 มว.2 + FP 473 + AA1050` และ `ร้อย.ป.473 มว.2 + FP 472 + AA1050` คือคนละ sheet/record; Unit ต่างกันบน FP/Target เดียวกันก็แยกเช่นกัน. ห้ามรวม cells, correction rows, ammo, dispatch state หรือเลือก latest sheet ข้าม context.
- Server สร้าง sheet ใน Fire Order transaction; frontend sync เฉพาะ presentation. Placeholder ที่ `cellValues={}` ยังไม่ finalize: DUAL CONTROL ต้อง background-hydrate จาก issued snapshot/rounds ของ exact Unit+FP และ MIRROR read-only. UI อาจแสดง live exact projection ระหว่างรอ sync แต่ห้าม fallback ไป sheet ของ Unit/FP อื่น. Legacy identity ไม่ครบเป็น read-only และห้าม latest-sheet fallback เพื่อ dispatch.
- Evidence ต้องตรง `Round + Sheet + Unit + FP`; shot 1 ใช้ Initial Fire Order ส่วน shot หลังต้องมี versioned dispatch ครอบ shot span. Higher/ancestor ส่ง member evidence ได้หลัง backend revalidate; MIRROR read-only และ UI ต้องแสดง disabled reason/error/retry.

## Execution selector (`#N`) — 2026-11-27

- Normal Firing Sheet แสดง header selector เมื่อมี persisted execution อย่างน้อยหนึ่งรายการ; exact `Mission + Firing Unit + Firing Point` ที่มีหลายรายการให้เรียง `#1`, `#2`, ... และเปิด sheet ด้วย `executionId` จริง.
- Rounds, evidence dispatch, action state และ ammo projection ต้องตาม execution ที่เลือก ห้าม fallback/merge ข้าม `#N`. `#N` เป็นข้อความสีตัด ไม่มี badge/กรอบ และ selection ต้องคงอยู่ระหว่าง socket refresh.
- จอแคบให้ selector เลื่อนแนวนอนภายใน header. Mass Fire คง LEFT/RIGHT/HIGHER tabs; DUAL MIRROR ไม่มี dispatch/reissue action.

## Cell 110 — ข่าวถึงผู้ตรวจการณ์

- Cell 110 เป็น optional communication action จาก Firing Sheet ไปยัง Observer ของ Fire Mission เดียวกัน ไม่ใช่ safety, readiness, Fire Order หรือ firing gate.
- สถานะ canonical เก็บที่ `FiringSheet.observerMessage` แยกจาก `cellValues`; Cell 110 ใช้ปุ่มปากกาและ marker `✎` จึงไม่ถูก worksheet auto-sync ลบ.
- Composer เป็น single surface ตามลำดับ `หน่วยที่จะยิง`, `สิ่งที่ FDO ต้องการเปลี่ยนจากคำขอยิง`, `จำนวนนัด`, `หมายเลขเป้าหมาย`. Target read-only, change request ไม่บังคับ, rounds 1–99.
- Normal sheet ส่งตาม exact `Mission + Unit + FP`. Mass Fire ส่งครั้งเดียวและเขียน message id เดียวกันแบบ transaction ไป Higher/LEFT/RIGHT โดย member Unit+FP ทั้งสองต้องครบ.
- ยังไม่ส่งใช้ soft neon red เพื่อเตือนเท่านั้น; ส่งแล้วใช้ olive/neon green. HUB และ DUAL CONTROL ส่งได้ตาม authority เดิม; DUAL MIRROR อ่าน marker อย่างเดียว.
- Observer projection เปิดเผยเฉพาะ normalized message ไม่เปิดเผย worksheet และแสดงใต้ Fuze ของ target/execution ที่ตรงกัน. Mass Fire deduplicate message id จากสามแผ่น.
- `หน่วยที่จะยิง` ต้องเป็น DDL เสมอ. Normal ใช้ `FiringUnit.shortName → unitName → callSign`; Mass Fire ใช้ `FireStation.massFireUnitName` (`นามหน่วยยิง *`) ของ Higher FDC โดยยังเก็บ member Unit+FP จริงเพื่อ routing.
- หลังส่ง Cell 110 และหน้า Observer แสดง compact summary แบบ `นามหน่วยยิง + จำนวนนัดเลขวงกลม + หมายเลขเป้าหมาย` เช่น `พัน.ป.47 ① AA1059`; Observer ใช้ข้อความสองบรรทัดไม่มีกรอบ.

## Registration Source Freeze Before ADMIN Target Clear (2026-11-30)

- ก่อนลบ source mission ของ `RegistrationCorrection` ต้อง freeze หลักฐานที่ใช้สร้างตัวแก้ลง `RegistrationCorrection.sourceSnapshot`; FK `sourceMissionId` จึงค่อยเปลี่ยนเป็น `NULL`.
- Snapshot ต้องเก็บ exact source cells/cell values, computation snapshot/factors/worksheet/diagram, Fire Order, Firing Sheet identity, `missionId + firingUnitId + firingPointId + executionId`, setup, rounds, Gun evidence dispatch และ FIRE events ที่เกี่ยวข้อง. ห้ามเลือก newest sheet หรือ fallback ข้าม Unit/FP.
- Snapshot เป็น read-only provenance สำหรับตัวแก้ที่ยังใช้งานหลังเคลียเป้าหมาย; worksheet auto-sync, socket refresh และการสร้าง target ใหม่ห้ามเขียนทับ snapshot นี้.
