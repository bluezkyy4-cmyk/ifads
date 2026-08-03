# firingsheet.md - Firing Sheet Rule Hub

## Purpose
เอกสารนี้เป็น rule hub สำหรับ behavior ของแผ่นบันทึกการยิง / Firing Sheet / Worksheet ในโปรแกรม FDC

อ่านไฟล์นี้ก่อนทุกครั้งเมื่อแก้ UI, mapping cell, worksheet display, underline behavior, snapshot display, หรือ logic ที่ทำให้ค่าบน Firing Sheet เปลี่ยน

## Doctrine References
- `TC/wiki/TC-3-09.81/ch05-fire-mission-messages.md`
  - Fire Order ระบุ `UNIT TO FIRE`, `METHOD OF FIRE FOR EFFECT`, `PROJECTILE IN EFFECT`, และ `FUZE IN EFFECT`
- `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md`
  - Record of Fire และ worksheet ต้องบันทึก firing data, ammunition expenditure, และ type เมื่อยิง/เปลี่ยนชนิด/จบภารกิจ
- `TC/wiki/TC-3-09.81/ch16-ammunition.md`
  - Ammunition identity แยก `Shell/Projectile` และ `Fuze`
- Root `Ammocount.md`
  - Canonical rule สำหรับ ammo identity, ammo count, และ future inventory/distribution

## Source of Truth
- หลังออกหรือเตรียมออก Fire Order แล้ว Firing Sheet ต้องใช้ `issueSnapshot` ชุดเดียวกับ `PRIMARY COMPUTATION` และ `PRIMARY COMPUTATION DETAIL`
- Firing Sheet เป็น display/formatting layer ของ snapshot ก่อน แล้วค่อย fallback ไป compute logic เดิมเฉพาะ snapshot เก่าที่ยังไม่มี field นั้น
- ห้ามให้ Firing Sheet recompute แล้วได้ค่าขัดกับ Fire Order snapshot ที่ออกไปแล้ว
- คำ display ของหลักฐานยิงใน UI/docs คือ `Fire Data`; ห้ามเปลี่ยนคำว่า `Firing Sheet` และห้าม rename internal fields เช่น `finalData` หรือ `computedData`
- `Cell 6` ต้องแสดง warning order abbreviation เท่านั้น: `AF`, `FFE`, `SUP`, `IS`, `ISMK`, `FPF`
- `Cell 353` ต้องแสดง `Unit - FP` จาก Fire Order snapshot เช่น `ชื่อหน่วย - ชื่อที่ตั้งยิง`; ใช้เพื่อแยก worksheet ของ target เดียวกันที่ยิงจากหลาย FP
- ถ้า snapshot เก่ายังไม่มี FP ให้ fallback เป็นชื่อหน่วยเดิม แต่ข้อมูลใหม่ต้องเขียน `Unit - FP` เสมอ

## Display Controls
- Firing Sheet modal header may expose a right-side `CELL NO` toggle beside the close button.
- The toggle controls only visibility of the worksheet cell-number badges. It must not change `cellValues`, worksheet mapping, Fire Order snapshot data, or persistence.
- Default state is hidden/off so the worksheet opens clean for reading/inspection; the operator can turn `CELL NO` on for QA.
- Worksheet cell numbers are assigned from the rendered worksheet layout, not by ad hoc counters inside render.
- Every rendered worksheet cell, including blank cells and header cells, must have a stable remapped cell number badge. Hidden spacer cells marked `worksheet-hidden` do not render and do not consume a visible cell number.
- `Cell 119` is a visible value cell at row 11 `P / Q`, inserted between `Cell 118` and the `ใช้กระสุน` header. In Adjust Fire it displays the literal text `ใน ยผ.`.
- Record rows use `16` rendered cells per row because the layout contains one hidden spacer column. The first record row starts at `Cell 144`; downstream mappings must use `base = 144 + rowIndex * 16`.
- Footer Unit/DTG merge: `Cell 353` = merged `Unit - FP` value at `C / E`, `Cell 354` = `วัน และ เวลา` at `E / F`, `Cell 355` = DTG value at `F / H`, `Cell 356` = `หลักฐานกรุยใหม่ พิกัด`, `Cell 357` = survey grid value, `Cell 358` = `ความสูง`, `Cell 359` = merged altitude value at `M / O`, `Cell 360` = `หมายเลขเป้าหมาย`, and `Cell 361` = target number value.
- `Cell 134` ใน header ของ section `คำสั่งยิงขั้นต่อไป` แสดง `ทข`; `ทข` คือ Chart Deflection (`CHT DF`) ของ row นั้น และอธิบายด้วย tooltip/detail ไม่เพิ่มข้อความในช่อง
- `Cell 137` ใน header ของ section `คำสั่งยิงขั้นต่อไป` แสดง `รข.`; `รข.` คือ Chart Range (`CHT RG`). หากมี range correction ค่าที่อยู่ใต้ column นี้ต้องแสดงรูปแบบ `CHT RG(ENTRY RG)`.
- In Adjust Fire, `Cell 118` displays only the literal text `ร้อย.472 ①`; the `ใน ยผ.` label must not also appear inside Cell 118.
- In Adjust Fire, `Cell 119` displays only the literal text `ใน ยผ.`.
- In Adjust Fire, Cell 118 and Cell 119 swap their normal background colors: Cell 118 uses the command-space background, and Cell 119 uses the heading background.
- In Adjust Fire, Cell 119 text color matches the `ใช้กระสุน` heading color.
- `Cell 120` is the `ใช้กระสุน` header for the initial fire order. `Cell 121` is the actual initial ammo count/value cell.
- Column width rule: the `Q / S` span used by Cell 12 is reduced to `5.2fr`; the `S / U` span used by Cell 13 is increased to `7.8fr`.
- Worksheet label, value, and cell-number badge text must use responsive `clamp()` sizing with ellipsis/nowrap so Thai labels and long values shrink inside their cell instead of overflowing into adjacent cells.
- Legacy saved `FiringSheet.cellValues` from the pre-Cell-119 layout are display-normalized by shifting numeric keys `>=120` by `+1` only when early sheet/record markers prove the old layout (`Cell 120`, `Cell 143`, or `Cell 147`). Footer markers must never trigger this global shift because they would move current values such as `Cell 121` to `Cell 122` and record values such as `Cell 159` to `Cell 160`. Saved sheets from temporary footer layouts with target number at `Cell 362` or `Cell 363` are normalized by shifting only footer numeric keys from `Cell 354` downward until the target number lands at `Cell 361`. If a saved sheet was already persisted with this footer-marker bug, repair display/write normalization by shifting only worksheet body sources `Cell 122` through `Cell 352` back one cell so `Cell 121` and record cells through `Cell 351` return to the current layout; do not shift footer cells `Cell 353+`. Newly generated/synced worksheets write only the new numbering.

## Target Number Preservation
- ถ้า CFF ถูกสร้างจาก `หมายเลขเป้าหมาย` เดิมและมี `cff.targetNumber` ให้ Firing Sheet ใช้หมายเลขเป้าหมายนั้นเสมอ
- ถ้า CFF ไม่ได้ขอด้วยหมายเลขเป้าหมายเดิม ให้ backend assign `targetNumber` ตอนออก Fire Order จาก `scenario.targetPrefix + scenario.missionCounter` และ Firing Sheet ต้องใช้เลขนั้น
- เมื่อจบภารกิจ (`จภ.` / `END_OF_MISSION`) ห้ามออกหมายเลขเป้าหมายใหม่ถ้า `mission.targetNumber` หรือ `cff.targetNumber` มีค่าอยู่แล้ว
- กรณี CFF หลายใบอ้างหมายเลขเป้าหมายเดียวกัน ให้แยกภารกิจด้วย `DTG / หมู่วันเวลา` และ `CFF number` ไม่ใช่การเปลี่ยน target number

## Fire Command Line Display
- Firing Sheet ห้ามบันทึกหรือแสดง `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้`
- ถ้า Fire Order Element 2 ไม่ใช้กับ mission นั้น ให้ worksheet command line ไปใช้ Fire Order Elements 6-9 แทน
- รูปแบบ non-adjust command line คือ `Unit to Fire + Method of Fire for Effect count แบบเลขวงกลม + Projectile + Lot/Charge + Fuze`
- สำหรับ `ADJUST FIRE`, คำสั่งยิงเริ่มแรกใน Cell 77 ต้องใช้ `Unit to Fire + Adjusting Element + Adjust rounds แบบเลขวงกลม + Projectile adj + Fuze adj` เช่น `ร้อย.472 #2 ① รบ. ช.ไว`
- Cell 77 ห้ามแสดง `basisForCorrections` เช่น `GFT`; รายละเอียด firing data อยู่ใน cells 92-121 แล้ว
- ช่อง `ใน ยผ.` ในภารกิจปรับการยิงคือ `Cell 119`; ต้องแสดงคำว่า `ใน ยผ.` เท่านั้น
- Fire Order summary ใน Firing Sheet ต้องแสดง `Distribution` ด้วย label ไทยจาก mapping กลาง: `PARALLEL` -> `กรวยปกติ`, `CONVERGED` -> `กรวยปิด`, `OPEN` -> `กรวยเปิด`, `SPECIAL` -> `กรวยพิเศษ`; ห้ามแสดง canonical raw value ถ้า map ได้
- Projectile ใน command line/Cell 96 ต้องใช้ไทยย่อจาก mapping กลาง: `HE` -> `รบ.`, `WP` -> `คข.`, `ICM` -> `ICM`, `ILLUM` -> `สส.`, `SMOKE` -> `ค.`, `RAP` -> `ต่อระยะ`
- `Lot/Charge` ใน command line ต้องมาจาก Fire Order Element 8 ที่เลือกจาก DDL แยก `งวดงาน` และ `ส่วนบรรจุ` แล้ว persist เป็น `lotChgEffect`; legacy text ให้แสดงตาม snapshot เดิม
- ตัวอย่าง: `ร้อย.472 ① รบ. งวดงาน ก บจ. 4 ช.ไว`
- Cell 97 label ต้องใช้ `งวดงาน`.
- Cell 98 value ต้องแสดงเฉพาะอักษรงวดงาน เช่น `งวดงาน ก`, `ก`, หรือ legacy `LOT A/H ...` ต้องแสดงเป็น `ก`.
- Cell 100 value ต้องแสดงเฉพาะเลขส่วนบรรจุ เช่น `CHG 7`, `บจ. 7`, หรือ `7` ต้องแสดงเป็น `7`.
- เลขวงกลมใน command line คือจำนวนที่สั่งต่อกระบอก; `Cell 121` ยังคงเป็นจำนวนจำหน่ายจริงรวมทุกกระบอกตามกฎด้านล่าง
- เลขวงกลมต้องรองรับอย่างน้อย `①` ถึง `㊿`; เช่น `30 ROUNDS` ต้องแสดง `㉚`
- `Cell 85` แสดง Fire Order Element 5 จาก canonical array ด้วยไทยเต็ม joined ด้วย ` / ` เช่น `อย่าบรรจุ / ยิงกวาด`
- ถ้า Element 5 มี `specialInstructionDetails` ให้แสดงค่า `mils` ต่อท้ายไทยเต็ม เช่น `มุมภาค 3200 mils / ยิงกวาด 40 mils`
- ถ้า Element 5 ไม่เลือกไว้ (`[]`) ให้ `Cell 85` ว่างหรือใช้ fallback เดิมจาก CFF method/control ตาม safe display behavior

## Initial Fire Order Ammo Count
- จำนวนกระสุนจริงใน Firing Sheet ต้องคำนวณจากคำสั่งยิงเริ่มแรก:

```text
Cell121 actualAmmoCount = Cell67 roundsPerGun * unitToFireGunCount
```

- ถ้าเป็น Adjust Fire ให้ `Cell121` มาจาก `adjustRounds x 1 กระบอกปรับ` เพราะ `Adjusting Element` เป็นปืนรายกระบอก เช่น `#2 ①` -> `Cell 121 = ①`
- ถ้าเป็น non-adjust ให้ `Cell67 roundsPerGun` มาจาก `methodOfFireEffect` / `methodOfFFE`; Fire Order issue UI เก็บเป็นตัวเลข count ล้วน และ display เติม `ROUND(S)` เอง
- `unitToFireGunCount` ต้องมาจาก mapping กลางใน root `Ammocount.md`
- ถ้า `Unit to Fire` เป็น `BATTERY` / `ร้อย.472` และไม่มี `gunCount` จริง ให้ใช้ default `4`
- `1ST_PLT` / `มว.1`, `2ND_PLT` / `มว.2`, `LEFT` / `คู่ซ้าย`, `CENTER` / `คู่กลาง`, และ `RIGHT` / `คู่ขวา` นับ `2 กระบอก`
- `#1` ถึง `#4` นับ `1 กระบอก`
- ข้อความ Fire Order แสดง label ไทย เช่น `ร้อย.472 1 นัด` แต่ค่าใน Firing Sheet / record count ต้องขยายเป็นจำนวนจริง เช่น `1 ROUND x 4 กระบอก = 4`
- ไม่มีเงื่อนไขจำกัดว่าเป็น `FIRE FOR EFFECT`, `SUPPRESSION`, หรือ `IMMEDIATE SUPPRESSION`; เมื่อเป็น non-adjust mission และมีคำสั่งยิงแล้ว `Cell 121` ต้องใช้กฎ `Cell 67 x จำนวนกระบอก` เสมอ

## Ammo Identity and Boundary
- Ammo phase key คือ `Shell + Fuze`
- `Shell` และ `Fuze` ต้องแยกเป็นข้อมูลคนละ field
- `ประเภทการยิง` ไม่ใช่ ammo boundary
- ขีดเส้นใต้ช่อง `จำนวน` และ `ชนิด` เฉพาะเมื่อปิด ammo phase จริง:
  - row ถัดไปมี `Shell + Fuze` ต่างจาก row ปัจจุบัน
  - row ถัดไปเป็น `จภ.`
- ห้ามถือว่า row ล่าสุดที่ยังไม่มี row ถัดไปเป็น boundary
- ห้ามขีดเส้นใต้จาก `mission.status === END_OF_MISSION` อย่างเดียว

## Cell 121 Immediate EOM Rule
- `Cell 121` (`ใช้กระสุน` value ใน ยผ.) แสดงจำนวนกระสุนจริงของ initial Fire Order count ตามกฎด้านบน
- ค่าปกติใน `Cell 121` ต้องแสดงเป็นเลขวงกลม เช่น `④`
- ปกติ `Cell 121` ไม่ใช่ตัวตัดสิน underline จาก mission status
- ถ้าสั่ง `จภ.` ทันทีหลังคำสั่งยิงและไม่มี record row กระสุนก่อนหน้าให้ปิด phase ให้ใช้ `Cell 121` เป็น fallback boundary ทุกกรณี
- กรณี fallback นี้ `Cell 121` ต้องแสดงจำนวนจริงแบบวงกลมพร้อม `Shell + Fuze` เช่น:

```text
④/รบ.ช.ไว
```

- ในกรณี fallback นี้ให้ขีดเส้นใต้ `Cell 121`

## Repeat Fire / ยซ.
- ถ้า record row เป็น `ยิงซ้ำ` ให้ดึง `Unit To Fire` จาก Fire Order มาแสดงในช่องวิธียิง
- ต้องแสดง label ไทยจาก mapping กลาง:
  - `BATTERY` -> `ร้อย.472`
  - `1ST_PLT` -> `มว.1`
  - `2ND_PLT` -> `มว.2`
  - `LEFT` -> `คู่ซ้าย`
  - `CENTER` -> `คู่กลาง`
  - `RIGHT` -> `คู่ขวา`
  - `#1` ถึง `#4` -> label เดิม
- รูปแบบ display สำหรับกองร้อยคือ:

```text
ร้อย.472 ①
```

- `①` คือจำนวนที่สั่งต่อกระบอก ไม่ใช่จำนวนรวมทุกกระบอก
- จำนวนที่บวกใน cumulative count ต้องเป็นจำนวนจริงหลังขยายด้วย `unitToFireGunCount`
- ถ้าไม่มี `gunCount` และเป็น `ร้อย.472` ให้ใช้ default `4`
- ตัวอย่าง: Fire For Effect เดิมใช้ `4` นัดจริงแล้วมี `ยซ.` เป็น `ร้อย.472 ①` ให้บวก `1 x 4 = 4`; cumulative count ของ row นั้นเป็น `⑧`
- ตัวอย่าง: `ยซ.` เป็น `มว.1 ①` หรือ `คู่กลาง ①` ให้บวก `1 x 2 = 2`; ถ้าเป็น `#1 ①` ให้บวก `1`
- ถ้า `ยซ.` หลัง Fire For Effect เปลี่ยน `Shell + Fuze` จากคำสั่งยิงเดิม ยอด cumulative ยังต้องนับต่อจาก `Cell 121` ไม่ reset เป็น phase ใหม่สำหรับช่อง `จำนวน`; เส้นใต้/ชนิดยังใช้ ammo boundary ตาม `Shell + Fuze`

## Adjust Fire Record Count
- `Cell 001` คือ `นัดที่ผ่านมา` หรือเลขนัดที่ยิงไปแล้วและใช้เป็นฐานของ `ผลการตรวจ` / `ผลการแก้`
- `Cell 003` คือ `จำนวน` หรือจำนวนนัดที่จะยิงใน record ปัจจุบัน
- `Cell 006` คือ `นัด` หรือเลขนัดหลังนำจำนวนยิงของ record ปัจจุบันไปรวมแล้ว
- สูตรปกติของ phase เดิม:

```text
Cell 001 + Cell 003 = Cell 006
```

- ถ้า `Cell 003 = 0` ให้แสดงช่อง `Cell 003` เป็นช่องว่าง, persist เป็น `ammo.count = 0`, ให้ `Cell 006` แสดงค่าเดียวกับ `Cell 001`, และไม่ advance phase counter
- เมื่อเปลี่ยน `Shell` หรือ `Fuze` ให้เริ่ม phase ใหม่: `Cell 001` ยังยึดนัดที่ผ่านมา แต่ `Cell 006` ของ record ใหม่แสดงเท่ากับ `Cell 003` ของ record นั้น
- Record ถัดไปที่ใช้ `Shell + Fuze` เดียวกับ phase ใหม่ให้กลับไปใช้สูตรปกติ

## Adjust Fire FiringSheet Source
- Firing Sheet / Worksheet และ Record of Fire preview ต้องใช้เฉพาะ Record ฝั่ง `ผลการแก้`
- Record ที่มี `corrections.recordKind = observation` เป็น `ผลการตรวจ-only` และไม่ต้องสร้าง row ใน Firing Sheet
- Record ที่มี `corrections.recordKind = correction` หรือ `combined` ให้เข้า Firing Sheet ได้ โดยเติมเฉพาะค่าผลการแก้ (`แก้ทางข้าง`, `แก้ทางระยะ`, `แก้ สกต.`)
- Record legacy ที่ไม่มี `recordKind` ให้ถือเป็น `combined` เพื่อไม่ทำข้อมูลเก่าหาย
- ค่าแก้ที่ว่าง, `0`, หรือ `ไม่แก้` ให้แสดงเป็น `-` ใน Worksheet และ Record of Fire preview

## Record of Fire EOM UX
- ใน modal `บันทึกผลการยิง` ปุ่ม `จบภารกิจ` ต้อง create/save Record `จบภารกิจ` ทันที ไม่เพิ่ม draft row ที่ต้องกดบันทึกอีกครั้ง
- ปุ่ม `จบภารกิจ` ของ legacy CFF Summary อยู่ใน Record/ผลการแก้ workflow เดิม; ฝั่ง `ผลการตรวจ` ไม่เพิ่ม footer EOM แยก
- เมื่อ Record `จบภารกิจ` ถูกแสดงในตาราง ต้อง highlight สีแดงทั้ง record เพื่อให้แยกจาก record ยิง/แก้ทั่วไปชัดเจน
- Record `จบภารกิจ` ใน modal นี้แสดงข้อความเฉพาะ column ประเภท / Cell 008; column กระสุน, ชนวน, จำนวน, ผลการตรวจ, ผลการแก้, และนัดต้องว่าง แต่ column Action ยังอยู่
- กฎนับ/จำหน่ายกระสุนไม่เปลี่ยน: EOM record มี count 0 และไม่เพิ่มยอดกระสุน
- ห้ามสร้าง Record `จบภารกิจ` ซ้ำถ้ามี saved หรือ draft EOM record อยู่แล้ว
- `จภ.` เป็น display-only สำหรับ worksheet/Firing Sheet cell mapping ไม่ใช่ canonical stored value

## M17 Panel 3 Evidence Overlay
- ปุ่ม `แผ่นบันทึกการยิง` ใน Panel 3 ของ M17 Adjust record modal ส่งทุก row ที่เห็นใน `adjustmentTableRows[]` เข้า Firing Sheet เป็น snapshot ของหลักฐานยิง `DF` และ vertical evidence ที่เลือกด้วย toggle `ELEV / QE`
- Toggle ใน Panel 3 default = `ELEV`; ถ้าผู้ใช้สลับเป็น `QE` ให้ export `QE` แทน โดยไม่เปลี่ยน `MissionRound` หรือ M17 projection
- เมื่อ Firing Sheet เปิดจากปุ่ม Panel 3 ของ M17 Adjust record modal ต้องเปิดซ้อนบน M17 modal ที่ยัง mounted อยู่ และเมื่อปิด Firing Sheet ต้องกลับไปยัง M17 modal เดิมพร้อม state/scroll/draft เดิม
- Overlay นี้ทำหลัง build worksheet record rows ปกติ และใช้ได้สูงสุด 13 rows แรก
- Mapping ต่อ row ใช้ `base = 144 + (rowIndex * 16)`:
  - record row label cell (`base`) เติม label จาก Panel 3 เฉพาะเมื่อ cell เดิมว่าง
  - `ท ที่ใช้ยิง` ใช้ Panel 3 `DF` ที่ `base + 8`
  - `ย` ใช้ Panel 3 selected vertical evidence (`ELEV` หรือ `QE`) ที่ `base + 13`; snapshot เก่าที่ยังไม่มี selected field ให้ fallback เป็น `QE`
  - `จำหน่ายกระสุน` ใช้ M17 row ammo evidence ที่ `base + 14`; ถ้า row `fireType = "ยิงหาผล"` ให้คำนวณ `ammo.count * unitToFireGunCount` โดยใช้ Fire Order `UNIT TO FIRE` เดียวกับ worksheet, ถ้าไม่ใช่ `ยิงหาผล` ให้ใช้ `ammo.count` ของ row ตามตรง
- Saved rows และ draft rows ที่เห็นใน Panel 3 export ได้ทั้งคู่ แต่ draft rows ต้องเป็น Firing Sheet snapshot เท่านั้น; ห้ามสร้างหรือ update `MissionRound` จากการ export นี้
- Rule `ยิงหาผล` นี้เป็น M17 overlay-only; normal legacy CFF worksheet record flow ยังคงคูณ `unitToFireGunCount` เฉพาะ `ยิงซ้ำ`
- Export นี้ persist เฉพาะ `FiringSheet.cellValues` ผ่าน flow worksheet เดิม และห้ามสร้าง M17 sheet model แยก

## Special Correction Fire Data Snapshot
- เมื่อ Hub หรือ Classic `Special Correction` เปิดอยู่และมี batch ที่ `Apply` แล้ว ก่อนออก Fire Order ต้อง freeze applied batch ลง `FireOrder.computationSnapshot.specialCorrectionFireData`
- Snapshot ต้องมี `batchId`, `primaryGunNumber`, และ `rows[]` รายปืน โดยแต่ละ row เก็บ `gun`, `range`, `site`, `elevation`, `chartDeflection`, `totalDfCorrection`, `deflection`, `qe`, `shell`, และ `fuze`
- Firing Sheet หลักต้องอ่าน `specialCorrectionFireData` จาก Fire Order snapshot ก่อนเสมอ ไม่ recompute per-gun Special Correction ตอนสร้างหรือ sync worksheet
- หลังออก Fire Order แล้ว snapshot นี้เป็น immutable evidence ของคู่ `CFF + Firing Point`; ห้ามให้การเปลี่ยน DDL/source toggle, candidate compute, หรือ applied batch ใหม่เปลี่ยนตัวเลข Fire Data ที่ worksheet อ่านอยู่
- หลักฐานยิงเริ่มแรกใน header cells ใช้ Fire Data ของปืนหลัก (`primaryGunNumber`); ถ้าไม่พบปืนหลักให้ fallback เป็น row แรกใน snapshot
- Section `คำสั่งยิงขั้นต่อไป` ใช้ start cell แบบเว้นหนึ่งบรรทัดต่อปืน:
  - Gun #1 start `Cell 148`
  - Gun #2 start `Cell 180`
  - Gun #3 start `Cell 212`
  - Gun #4 start `Cell 244`
  - สูตรทั่วไป: `start = 148 + (gunIndex * 32)`
- Mapping ต่อ gun row:
  - `Cell start` = `#gun`
  - `start + 2` = `CHT DF`
  - `start + 3` = `TOT DF`
  - `start + 4` = `DF`
  - `start + 5` = `RG`
  - `start + 7` = `SI`
  - `start + 8` = `ELEV`
  - `start + 9` = `QE`
  - `start + 10` = `จำนวน`
  - `start + 11` = `ชนิด`
- Ammo count ใน Special Correction per-gun export ใช้ cumulative per-gun จาก Fire Order `METHOD OF FIRE FOR EFFECT`: Gun #1 = `roundsPerGun`, Gun #2 = `roundsPerGun × 2`, ไล่ต่อไปตามจำนวน gun rows ที่ใช้ยิง
- ชนิดกระสุนใน row ใช้ `Projectile/Fuze in Effect` จาก Fire Order ก่อน ถ้าไม่มีจึง fallback เป็น `shell/fuze` ใน Special Correction snapshot
- Normal Fire Order, M17 overlay, Record of Fire, และ non-Special Correction worksheet behavior ไม่เปลี่ยน

## Round Delete Worksheet Rebuild
- เมื่อลบ saved `MissionRound` ผ่าน `DELETE /missions/rounds/:roundId` backend ต้องส่ง `worksheetSyncRequired: true`
- frontend ต้อง reload mission/sheets แล้วใช้ worksheet builder เดิม rebuild normal Fire Order `FiringSheet.cellValues` จาก rounds ปัจจุบัน
- ห้ามใช้ partial row clear เป็น default เพราะการลบแถวกลางต้อง recompute cumulative ammo, underline, และ ammo phase boundary ทั้งชุด
- rebuild นี้ใช้กับ normal Fire Order worksheet เท่านั้น; ห้าม overwrite Special Correction หรือ M17 snapshot sheet อัตโนมัติ
- เมื่อลบ/ยกเลิก Fire Order ผ่าน `DELETE /missions/:id/fire-order` และ route ลบ `MissionRound` เพราะไม่เหลือ issued Fire Order อื่น response ต้องส่ง `deletedRoundIds` และ `worksheetSyncRequired` เพื่อให้ frontend reload/sync record modal กับ worksheet state
- ถ้ายังมี Fire Order ของ FP อื่นอยู่ route ต้องคง `MissionRound` ไว้และ warning เพราะ worksheet/record rows ยังไม่รู้ owner ระดับ FP

## Change Discipline
- ทุกครั้งที่แก้ Firing Sheet UI, worksheet cell mapping, record row count, ammo display, underline behavior, หรือ snapshot/fallback logic ต้องอัปเดตไฟล์นี้ใน change เดียวกัน
- ถ้า behavior เกี่ยวกับ ammo count หรือ inventory ให้ตรวจ root `Ammocount.md` ด้วย
