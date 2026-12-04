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
- Record header cells (`Cell 128–143`, class `worksheet-header`) use the shared tactical-green worksheet surface instead of the yellow/brown family: deep green in Night and tonal green in Day. This presentation rule applies to Normal/Mass Fire sheets opened from HUB, DUAL, Classic, and shared responsive consumers; it must not change the A–U grid, cell numbering, data mapping, print geometry, or add glow.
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
- ค่า absolute mils ที่เป็น `DIR / CHT DF / ท ที่ใช้ยิง` ต้องแสดง 4 หลักด้วย zero-padding หลัง Round Half to Even และ normalize วงรอบ `0000–6399`: DIR ที่ Cell 30/46, Primary ที่ Cell 89/106 และทุก record row ที่ `base + 6 / base + 8`. กฎนี้ใช้กับ Normal, Mass Fire, M17, TPQ-36 และ Special Correction; ห้ามเติมศูนย์ให้ correction magnitude เช่น `base + 7`.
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
- ชื่อ `BATTERY` ใน Cell 67, Cell 77 และ Cell 118 ต้อง resolve จาก Firing Unit ใน issued Fire Order snapshot ชุดเดียวกัน โดยใช้ `firingUnitName` ก่อน Scenario/legacy fallback; ห้ามใช้ label default `ร้อย.472` เมื่อ snapshot ระบุ Unit อื่น
- Worksheet ที่บันทึกแล้วต้องเก็บชื่อหน่วยตาม issued snapshot แม้ current UI selection หรือชื่อ Unit ปัจจุบันเปลี่ยนภายหลัง; HUB, DUAL และ Classic ใช้ formatter กลางเดียวกัน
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
- ถ้า record row เป็น `ยิงซ้ำ` ให้ column `ภต/วิธียิง/กส./ชนวน` (`base + 4`) แสดง `ยซ.` ตามด้วยจำนวนที่สั่งต่อกระบอกแบบเลขวงกลม; ห้ามใช้ชื่อ `Unit To Fire` ในช่องนี้
- รูปแบบ display คือ:

```text
ยซ. ①
```

- `①` คือจำนวนที่สั่งต่อกระบอก ไม่ใช่จำนวนรวมทุกกระบอก
- จำนวนที่บวกใน cumulative count ต้องใช้ firing scope ของ correction Record ก่อนหน้า: `ปรับการยิง`/หลักฐานกะกำหนด = 1 กระบอก; `ยิงหาผล` = ทั้งกองร้อย (`gunCount`, fallback 4)
- ถ้าแถว `ยิงซ้ำ` เป็น correction แถวแรก ให้ใช้ firing scope จาก Initial Fire Order; เช่นยอดเริ่ม `④` จาก Direct FFE 4 ปืน แล้ว `ยิงซ้ำ ③` ต้องได้ cumulative `⑯`
- Correction Record ที่เป็น `ยิงหาผล` ใช้ `ammo.count` เป็นจำนวนต่อกระบอกและเพิ่ม cumulative count ด้วย `ammo.count × FiringUnit.gunCount`; actual-shot span ยังคงนับตามจำนวนต่อกระบอก ไม่แตก 4 กระบอกเป็น 4 shot records
- Initial Fire Order cell 121 เก็บยอดรวมทั้ง Unit เพื่อจำหน่ายกระสุน แต่ Gunline projection ต้องสร้าง initial `count/shotSpan` จากจำนวนต่อกระบอกใน Fire Order; ห้ามใช้ค่า `④` ของ 4 ปืน × 1 นัดเป็น 4 actual shots ของปืนหนึ่งกระบอก
- `ยิงซ้ำ` ต่อเนื่องต้องสืบ firing scope จาก non-repeat correction ล่าสุด; ข้าม observation-only และ EOM
- ตัวอย่าง: หลังปรับการยิง 1 กระบอก `ยซ. ①` บวก 1; หลังยิงหาผลด้วย 4 กระบอก `ยซ. ①` บวก 4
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
- Worksheet computation และ auto-sync ต้อง resolve Unit/FP ชุดเดียวกับ Fire Mission Processing: issued Fire Order/setup ก่อน, current HUB Unit + Active FP สำหรับ CFF ใหม่ที่ยังไม่ issued, แล้วจึง fallback `cff.firingUnit` สำหรับข้อมูลเก่า. ต้องใช้พิกัด/AOL/DF/Altitude จาก exact FP ที่ resolve ได้ และห้ามหยุดสร้าง DF/QE เพียงเพราะ CFF ใหม่ไม่มี `cff.firingUnit`.
- Firing Sheet / Worksheet และ Record of Fire preview ต้องใช้เฉพาะ Record ฝั่ง `ผลการแก้`
- Record ที่มี `corrections.recordKind = observation` เป็น `ผลการตรวจ-only` และไม่ต้องสร้าง row ใน Firing Sheet
- Record ที่มี `corrections.recordKind = correction` หรือ `combined` ให้เข้า Firing Sheet ได้ โดยเติมเฉพาะค่าผลการแก้ (`แก้ทางข้าง`, `แก้ทางระยะ`, `แก้ สกต.`)
- Record legacy ที่ไม่มี `recordKind` ให้ถือเป็น `combined` เพื่อไม่ทำข้อมูลเก่าหาย
- ค่าแก้ที่ว่าง, `0`, `ไม่แก้`, หรือ directional zero เช่น `สูงขึ้น 0` / `ต่ำลง 0` ให้แสดงเป็น `-` ใน Worksheet และ Record of Fire preview แต่ calculation fallback ต้องตีความเป็นศูนย์โดยไม่เขียน `-` กลับเข้า canonical `MissionRound`
- เมื่อชนวนของ Record ยิงจริงเปลี่ยนจาก ammo phase ก่อนหน้า ให้ column `ภต/วิธียิง/กส./ชนวน` (`base + 4`) แสดงชื่อชนวนใหม่เฉพาะแถวแรกของ phase เช่น `Cell 244 = ช.เวลา`; Record ถัดไปที่ใช้ชนวนเดิมไม่แสดงซ้ำ. `ยิงซ้ำ` ใช้ `ยซ. <จำนวนวงกลม>` และ EOM ใช้ label EOM เดิมเป็น precedence

## Record of Fire EOM UX
- ใน modal `บันทึกผลการยิง` ปุ่ม `จบภารกิจ` ต้อง create/save Record `จบภารกิจ` ทันที ไม่เพิ่ม draft row ที่ต้องกดบันทึกอีกครั้ง
- ปุ่ม `จบภารกิจ` ของ legacy CFF Summary อยู่ใน Record/ผลการแก้ workflow เดิม; ฝั่ง `ผลการตรวจ` ไม่เพิ่ม footer EOM แยก
- เมื่อ Record `จบภารกิจ` ถูกแสดงในตาราง ต้อง highlight สีแดงทั้ง record เพื่อให้แยกจาก record ยิง/แก้ทั่วไปชัดเจน
- ถ้า EOM มาจาก Observer Record Evidence ให้ FDO Record of Fire แสดงชื่อเต็ม `บันทึกหลักฐานกะกำหนด จภ.` ส่วน worksheet ใช้คำย่อ `บันทึกหลักฐานฯ/จภ.` ทั้งช่องประเภทและ column `ภต/วิธียิง/กส./ชนวน` (`base + 4`; ตัวอย่าง Cell 292). Mirror ผลการแก้จาก `corrections.recordEvidenceResult` และคำนวณ CHT RG/ADJ RG/FS/TI/DRIFT/CHT DF/DF/20-R/SI/ELEV/QE ให้ครบ แต่เว้น `จำหน่ายกระสุน` และ `ชนิด` (`base + 14/+15`; ตัวอย่าง Cell 302–303) เพราะ EOM row ไม่มีการยิงและยอดถูกตัดที่แถวยิงก่อนหน้า. source shot/suffix ยังถูก rewind ออกจาก FIRE/Gun/ammo และ count คง 0.
- เฉพาะ Record `จบภารกิจ` แบบไม่มี Record Evidence จึงแสดงข้อความเฉพาะ column ประเภท / Cell 008 และเว้นรายละเอียดอื่น; EOM แบบมีหลักฐานต้องเติม full row ตามกฎข้างต้น
- กฎนับ/จำหน่ายกระสุนไม่เปลี่ยน: EOM record มี count 0 และไม่เพิ่มยอดกระสุน
- Record `ไม่ยิง` ยังคงแสดงผลตรวจ ผลแก้ และ computed firing data ใน Record of Fire/Firing Sheet แต่มี count 0, ไม่เพิ่มยอด, ไม่เปลี่ยน Shell+Fuze phase และไม่ส่ง Gun; แถว actual ถัดไปยัง map กับ worksheet row ของตนเอง
- เมื่อมี `ไม่ยิง` ก่อน `จภ.` ให้ข้ามแถวไม่ยิงในการหา ammo boundary และขีดเส้นใต้ยอดของแถวยิงจริงก่อนหน้า
- ห้ามสร้าง Record `จบภารกิจ` ซ้ำถ้ามี saved หรือ draft EOM record อยู่แล้ว
- `จภ.` เป็น display-only สำหรับ worksheet/Firing Sheet cell mapping ไม่ใช่ canonical stored value
- FDO และ Observer ต้องใช้ transaction EOM เดียวกัน: create canonical EOM count 0, set mission status, emit worksheet sync และห้าม duplicate เพื่อให้ ammo boundary/เส้นใต้ตรงกันทุก role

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
- M17 overlay ใช้ `UNIT TO FIRE` ตาม snapshot; Normal legacy CFF `ยิงหาผล` ใช้ทุกกระบอกของ Firing Unit และ `ยิงซ้ำ` ใช้ firing scope จาก correction ก่อนหน้าที่มีผลจริงตาม `Ammocount.md`
- Export นี้ persist เฉพาะ `FiringSheet.cellValues` ผ่าน flow worksheet เดิม และห้ามสร้าง M17 sheet model แยก

## Special Correction Fire Data Snapshot
- ค่า Table F `DRIFT` อาจ interpolate ได้ถึง 0.1 mil เพื่อเป็น raw audit แต่ Cell 63/`ตัวแก้ ท.` และค่า correction ที่ใช้สร้าง `ท ที่ใช้ยิง` ต้อง express เป็น nearest `1 mil` ด้วย Round Half to Even ตาม TC 3-09.81 Ch.9 Table 9-9; ห้ามเขียน raw decimal ลง firing evidence.
- เมื่อ Hub หรือ Classic `Special Correction` เปิดอยู่และมี batch ที่ `Apply` แล้ว ก่อนออก Fire Order ต้อง freeze applied batch ลง `FireOrder.computationSnapshot.specialCorrectionFireData`
- Snapshot ใช้ schema version 2 และต้องมี identity ของ exact `Unit + FP + CFF` (`batchId`, `dualPairId` เมื่อเป็น DUAL, `missionId`, `firingUnitId`, `firingPointId`), mode/source/geometry/firing-condition/input snapshot, correction policy/source evidence และ `rows[]` รายปืน
- แต่ละ per-gun row ต้องเก็บทั้ง compact Fire Data (`gun`, `range`, `site`, `elevation`, `chartDeflection`, `totalDfCorrection`, `deflection`, `qe`, `shell`, `fuze`) และ audit evidence เดิม (`gunPosition`, `currentFrame`, `aimpointFrame`, `adjust`, `specialSheafBurst`, `totalCorrections`, `finalData`, `worksheetCells`, `firingSheetId`, `metadata`)
- ตอนออก DUAL Mass Fire backend ต้องสร้าง canonical issued snapshot ใหม่จาก applied `SpecialCorrectionBatch + SpecialCorrectionGunResult` ในฐานข้อมูลและตรวจ gun roster ของทั้งสอง Unit; ห้ามเชื่อเฉพาะ compact client payload
- Firing Sheet หลักต้องอ่าน `specialCorrectionFireData` จาก Fire Order snapshot ก่อนเสมอ ไม่ recompute per-gun Special Correction ตอนสร้างหรือ sync worksheet
- หลังออก Fire Order แล้ว snapshot นี้เป็น immutable evidence ของ exact `Unit + FP + CFF`; ห้ามให้การเปลี่ยน DDL/source toggle, candidate compute, หรือ applied batch ใหม่เปลี่ยนตัวเลข Fire Data ที่ worksheet อ่านอยู่
- หลักฐานยิงเริ่มแรกใน header cells ใช้ Fire Data ของปืนหลัก (`primaryGunNumber`); ถ้าไม่พบปืนหลักให้ fallback เป็น row แรกใน snapshot
- Section `คำสั่งยิงขั้นต่อไป` บันทึกหลักฐานรายปืนติดกันโดยไม่เว้นบรรทัด:
  - Gun #1 start `Cell 148`
  - Gun #2 start `Cell 164`
  - Gun #3 start `Cell 180`
  - Gun #4 start `Cell 196`
  - สูตรทั่วไป: `start = 148 + (gunIndex * 16)`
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
- เมื่อลบ Normal Adjust Fire correction route ต้องคืน suffix ids และ `worksheetSyncRequired`; frontend reload mission/sheets แล้ว rebuild Normal Firing Sheet จาก correction ที่ยังเหลือ เพื่อไม่ให้ worksheet ค้าง record ที่ถูกย้อน. ห้ามใช้ behavior นี้ overwrite M17/TPQ36/Special snapshot.
- ถ้ายังมี Fire Order ของ FP อื่นอยู่ route ต้องคง `MissionRound` ไว้และ warning เพราะ worksheet/record rows ยังไม่รู้ owner ระดับ FP
- ข้อยกเว้นสำหรับ issued Mass Fire group cancel: หลัง destructive confirmation ให้ลบ Firing Sheet `LEFT/RIGHT/HIGHER` และ Record rows ของ canonical member Unit+FP ทั้งสองพร้อมกัน รวม dispatch ที่ cascade จาก round; response ต้องคืน deleted ids/counts และ `worksheetSyncRequired` เพื่อปิด modal/reload state ทุก surface. การมี Record of Fire อยู่แล้วห้ามเปลี่ยนเป็น 409 block.

## Grid And Observer Direction In Cell 18

- Grid CFF แสดง Cell 18 เป็น `XXXX YYYY (ภต XXXX)` โดย `ภต` คือทิศ Observer → Target ที่ snapshot ใน CFF.
- Fire Order computation snapshot freeze ข้อความ Cell 18. ภารกิจเก่าที่ไม่มี `observerTargetDirection` คำนวณ fallback จาก Observer snapshot ใน CFF เท่านั้น; ถ้าพิกัดไม่ครบให้แสดงเฉพาะ Grid เดิม.

## Change Discipline
- ทุกครั้งที่แก้ Firing Sheet UI, worksheet cell mapping, record row count, ammo display, underline behavior, หรือ snapshot/fallback logic ต้องอัปเดตไฟล์นี้ใน change เดียวกัน
- ถ้า behavior เกี่ยวกับ ammo count หรือ inventory ให้ตรวจ root `Ammocount.md` ด้วย

## Gun Mobile Record Table

- `แผ่นบันทึกการยิง` ฝั่ง Gun เป็น read-only projection แยก 9 คอลัมน์ตามลำดับ: `บรรทัดที่ | ประเภทการยิง | กส. | ชนวน | จำนวน | ว. | DF | QE | จำหน่ายสะสม`; header และค่าทุกช่องจัดกึ่งกลางและมีเส้นแบ่งทุกวรรค.
- `บรรทัดที่` เป็นลำดับแถวที่แสดง `1, 2, 3, ...` ไม่ใช่ actual shot number; การแตะแถวยังเลือก active record เดิม.
- `จำนวน` คงรูปแบบต้นทาง/เลขวงกลม; `ว.` แสดงเฉพาะ Record `ช.เวลา`; ส่วน `จำหน่ายสะสม` และตารางสรุปใต้ Record ใช้เลขอารบิกแบบ tabular แยกตาม canonical `Shell + Fuze`.
- ยอดจำหน่ายใช้ confirmed per-gun actual-shot FIRE ตาม `Ammocount.md`; ไม่นับ pending/READY/HOLD และไม่นำไปเปลี่ยน worksheet cell mapping, ammo phase หรือ inventory.
- ถ้า command เข้า EOM ให้แสดง Record แถวสุดท้าย `จบภารกิจ` ด้วยลำดับบรรทัดต่อจากแถวเดิม (เช่น มี 8 แถวแล้ว EOM เป็นบรรทัดที่ 9); แถวนี้แสดงชื่อเท่านั้น ไม่มี กส./ชนวน/จำนวน/DF/QE และไม่เพิ่มยอดจำหน่าย.

## Precision Registration Source Cells

- Precision Registration ใช้ record สุดท้ายก่อน EOM ที่มี Fire Data ครบเป็น DHD reference สำหรับ `DHD DF`, `RG @ ELEV`, `DHD ELEV` และ `ADJ QE`; worksheet label `จภ.` และ `บันทึกหลักฐานฯ/จภ.` เป็น lifecycle boundary จึงไม่ใช่ firing solution row ปกติ
- Record row ใช้ `base = 144 + (rowIndex × 16)`: TI ที่ยิงใน record `base + 5`, DHD DF/ท ใช้ยิง `base + 8`, RG @ ELEV `base + 9`, DHD ELEV `base + 12`, ADJ QE/มุมยิง `base + 13`
- `DHD TI` คือค่าชนวนจริงหลัง registration. เมื่อมีแถว `บันทึกหลักฐานฯ/จภ.` ที่มี TI ให้ใช้ `base + 5` ของแถวนั้นเป็น DHD TI; ถ้าไม่มีหลักฐานดังกล่าวจึง fallback ไป TI ของ record ยิงสุดท้ายก่อน EOM
- `TI @ ELEV` คือค่ามาตรฐานจาก Table F ที่ interpolate ด้วย DHD ELEV และต้องไม่คัดลอก DHD TI หรือ TI ของ record มาใช้แทน. ใช้ `TOT TI CORR = DHD TI − TI @ ELEV` และ `TK = DHD TI ÷ TI @ ELEV`
- `null`, ช่องว่าง, `-` และ `—` ห้ามถูกแปลงเป็นศูนย์; ถ้า Table F ไม่มีช่วง DHD ELEV ให้แสดง `—` สำหรับ TI @ ELEV/TK แทนการสร้าง fallback ปลอม
- Modal และ saved Registration Correction ต้องแยก source audit: DHD TI แสดง Firing Sheet Cell จริง ส่วน TI @ ELEV แสดง `TABLE F · EL <DHD ELEV>` พร้อม Cell ต้นทางของ DHD ELEV ใน tooltip โดยไม่เปลี่ยน canonical worksheet cell mapping

## ส่งหลักฐานไป Gun

- Initial Fire Order เป็นหลักฐานของนัดแรกโดยตัวมันเองและต้องถูก freeze ใน Gunline command ตอนออกคำสั่ง; initial row จึงไม่มีปุ่ม `ส่งหลักฐาน`. Firing Sheet ที่สร้างตามมามีหน้าที่ enrich การแสดงผลเท่านั้น และห้าม overwrite exact Unit/FP/Gun, DF/QE หรือจำนวนต่อกระบอกของหลักฐานเริ่มแรก.
- Firing Sheet ปกติของ Adjust Fire แสดง screen-only action column ต่อจากคอลัมน์ `ชนิด`; action cell อยู่ใน CSS Grid เดียวกับ record row แต่ไม่ใช่ worksheet cell, ไม่เปลี่ยน A–U/cell number, ไม่ persist ใน `cellValues` และไม่พิมพ์ออกไปกับแบบ.
- Desktop action column ใช้ row track เดียวกับ worksheet โดยตรงและกว้างคงที่ `42px` เพื่อให้ปุ่มตรงกึ่งกลาง record row ทุกแถวโดยไม่ใช้ overlay หรือ row offset แยก. ปุ่มบน desktop แสดงเฉพาะไอคอน Lucide ขนาดเล็ก; สถานะเต็มต้องอยู่ใน `title`/`aria-label` และห้ามให้ข้อความขยายความกว้างคอลัมน์. Mobile action dock ยังคงแสดงข้อความเต็ม.
- ปุ่มมีเฉพาะ saved correction/combined row ที่พร้อมยิง: record ปกติต้องมีค่าการแก้และ DF/QE ส่วน `ยิงซ้ำ` ต้อง reuse immutable evidence snapshot กับ recipient Gun set จาก dispatch ก่อนหน้าแบบ exact; ไม่แสดงกับ draft, observation-only, `จบภารกิจ`, M17, TPQ-36 หรือ Special Correction.
- แถว `ยิงซ้ำ` ต้องคัดลอก Fire Data ที่คำนวณสำเร็จของแถวก่อนหน้าแบบ exact (`CHT RG / ADJ RG / CHT DF / DF / ELEV / QE / ว. / ชนวนตั้ง` ตามที่มี) และแสดงช่องผลการแก้เป็นว่าง; ห้าม apply `correctionDeflection`, `correctionRange*` หรือ `correctionBurst*` ซ้ำ. Record เก่าที่เคย persist ตัวแก้ไว้ต้อง normalize ตอนแสดง/คำนวณโดยไม่ใช้ค่าเหล่านั้น.
- Correction record ที่ `ammo.count=N` แสดงเป็น Firing Sheet หนึ่งแถวและ dispatch snapshot เดียวพร้อม `shotSpan`; actual shot ทุกนัดทำ READY/FIRE แยกกันโดย reuse snapshot เดิม. FIRE แต่ละรอบสร้าง event เฉพาะนัดปัจจุบันและตั้งนัดถัดไปเป็น NOT READY; observation-only ยังคงแยกหนึ่ง record ต่อ event และไม่สร้าง worksheet row.
- ADMIN/FDO ส่งได้; COMPUTER/HCO อ่าน sheet ได้ตามเดิมแต่ส่งไม่ได้. สถานะบนแถวคือ `ส่ง`, `ส่งแล้ว`, `ส่งใหม่`, หรือ `FIRED` และบน mobile/coarse pointer ใช้ action dock ที่มี touch target อย่างน้อย 44px.
- DUAL MIRROR เปิด Firing Sheet ของ exact Mission+Unit+FP ได้จากปุ่ม `ดู Firing Sheet` เพื่อตรวจสอบเท่านั้น. Surface ต้องเป็น read-only โดยไม่ render action column/mobile dock ส่งหลักฐาน และห้ามเรียก gun-dispatch GET/POST; CONTROL คงพฤติกรรมเดิม.
- Payload เป็น immutable `MissionRoundGunDispatch` snapshot ต่อ `roundId + firingUnitId + firingPointId + sourceSignature` และรวม final fire data กับค่าแก้. การแก้ worksheet/round หลังส่งไม่แก้ snapshot ที่ Gun จนกดส่งใหม่.
- Dispatch record ต้องเก็บ `shell`, `fuze` และค่า `fuzeSetting` จากช่อง `ว.` (`base + 5`) ของแถวเดียวกับ DF/QE. Snapshot ใหม่ที่มี `fuzeSetting` เป็น immutable source; snapshot เก่าที่ยังไม่มี field นี้ fallback จาก `base + 5` ของ Firing Sheet ที่ผูกอยู่เท่านั้น และห้าม fallback ไปค่า `ใน ยผ.` หรือค่า initial Fire Order.
- Dispatch refresh เป็น `mission-round-gun-dispatch` ไม่ใช่การแก้ `firing-sheet`; UI ต้องรักษา Sheet/FP/Record ที่กำลังเปิดและห้ามล้างข้อมูลจาก transient refresh failure.
- หลัง POST `gun-dispatch` สำเร็จ Firing Sheet ต้องแจ้ง mutation ภายใน browser ให้ HUB/DUAL CONTROL ของ Mission เดียวกัน refresh `GUNLINE STATUS` ทันทีผ่าน refresh queue เดิม เพื่อเปิด READY จาก canonical dispatch โดยไม่รอ Socket/polling; ห้ามกระทบ panel ของ Mission อื่นหรือ reset worksheet selection.
- Record id ใหม่ที่ชนกับ FireEvent ของหมายเลขนัดเดิมต้องแสดง `ตรวจใหม่และส่งหลักฐาน` แทน FIRED; เมื่อส่งให้ rewind เฉพาะ shot นั้นทุก FP เป็น NOT READY โดยคงนัดอื่นไว้. Legacy round ที่ `gunDispatchRequired=false` ยังคงล็อกจาก FireEvent เดิม.

## Mass Fire Firing Sheets

- Lower member sheet ต้องคำนวณ correction row จาก issued computation snapshot ของ exact `Unit + FP` และ persist ค่า Fire Data ลง `MissionRound.computed` แบบมี source signature. เมื่อ correction, ammo, issued snapshot หรือ exact context เปลี่ยน signature เดิมต้องหมดอายุและห้ามนำ DF/QE เก่ามาแสดงหรือส่งหลักฐาน.
- แผ่นสมาชิกที่แก้ไขได้ต้องคง action column ไว้เสมอ. Saved correction ที่ยังไม่มี DF/QE แสดงปุ่ม `ส่งหลักฐาน` แบบ disabled พร้อมเหตุผล; background computation สำเร็จแล้วให้ refresh แถวนั้นและ enable ปุ่มทันทีโดยไม่ต้องปิด/เปิด modal. Initial row, observation-only, EOM, separator และแถวว่างไม่แสดงปุ่ม; Higher summary เป็น read-only.
- เมื่อส่งหลักฐานแล้ว immutable `gunEvidenceRows[roundId].record` เป็น canonical evidence ของ actual shot แม้ stored Mass Fire worksheet projection ยังมีเพียง initial row. Gunline presentation ต้อง merge record นี้เข้า `recordRows` และ READY gate ต้อง fallback จาก dispatch record ตาม `shotSpan`; ห้ามแสดง ✓ ใน Firing Sheet แต่ยังตอบว่า `รอส่งหลักฐาน`.
- Record body ของ Mass Fire ต้องวาดอย่างน้อย 13 tracks ความสูงเท่ากัน รวม blank/separator rows เพื่อรักษารูปแบบแผ่นยิงเดิม; เมื่อมีมากกว่า 13 แถวจึงเลื่อนภายใน body โดย header/footer ไม่ขยับ.
- Issue หนึ่ง group สร้าง 3 แผ่นและเรียง `LEFT member → RIGHT member → Higher summary`.
- Lower member sheet เป็นแผ่นของกองร้อยนั้นเพียงหน่วยเดียว: Primary, footer Unit+FP, initial row, correction, repeat และ EOM ต้องมาจาก exact `Mission + firingUnitId + firingPointId` ของสมาชิกนั้น ห้ามแสดง placeholder หรือยอดของอีกหน่วย.
- Higher summary แสดง initial LEFT/RIGHT เป็น 2 record rows ติดกัน เริ่ม Cell 144: ชื่อหน่วย/บจ. ที่ Cell 148/164, fire data ที่ Cell 150–157/166–173, จำนวนของหน่วยตนเองที่ Cell 158/174 และชนิดที่ Cell 159/175. จำนวนใช้ cumulative ของแต่ละ Unit แยกกัน; ห้ามสะสม LEFT เข้า RIGHT. Cell 121 แสดงยอดแยก เช่น `⑥ / ⑥`.
- ข้อยกเว้นเมื่อเป็น DUAL Special Correction: member sheet ต้องใช้ initial evidence 1 แถวต่อปืน เรียง `#1…#N` ติดกันโดยไม่มี blank row; Higher summary เรียง per-gun rows ของ Unit แรกทั้งหมด แล้วคั่น blank/separator exactly 1 แถว ก่อน per-gun rows ของ Unit ที่สองทั้งหมด. สำหรับ `6 + 6` ต้องได้ `6 rows + 1 blank + 6 rows = 13 tracks` และ cumulative ammo reset แยกต่อ Unit.
- `ยิงซ้ำ` ของ Mass Fire เป็น group action และสร้าง/แก้/ลบ `MissionRound` คู่ exact-context ใน transaction เดียว. แผ่นรวมแสดง LEFT/RIGHT ติดกัน แล้วเว้นหนึ่ง record row ก่อน action pair ถัดไป; แผ่นสมาชิกแสดงเฉพาะแถวของตนต่อเนื่อง.
- EOM แสดงคู่ตาม lifecycle ของ group แต่ไม่เพิ่มกระสุน. จุดจำหน่าย/เส้นใต้สุดท้ายคำนวณแยกตาม Shell+Fuze history ของแต่ละ Unit.
- Fire For Effect จำหน่าย `rounds per gun × gunCount` ต่อหน่วย; Adjust Fire ใช้ adjusting rounds ของหน่วย. การ project record rows เกิดตอนอ่านจาก canonical rounds จึงอัปเดต sheet เก่าได้โดยไม่ migration และ normal worksheet auto-sync ห้าม overwrite frozen initial computation. Legacy one-sided repeat แสดง companion เป็น virtual read-only row สำหรับบัญชี/การมองเห็นเท่านั้นและห้ามสร้าง Gun dispatch ปลอม.
- ปุ่มส่งหลักฐานของ member sheet ต้องผูก `roundId` canonical ของ exact `Unit + FP` เท่านั้น. ถ้า Mass Fire `ยิงซ้ำ` เก่ามี Record เพียงฝั่งเดียว ให้ backfill สร้าง companion round ของสมาชิกที่ขาดและเติม `massFireGroupId + massFireActionId` ชุดเดียวกันก่อน จึงเปิด action ได้; ห้ามนำ `roundId` ของอีกหน่วยมาใช้แทน.
- เฉพาะ Mass Fire: Cell 1–143 และ footer Cell 352–361 ต้องตรึง; record body เริ่ม Cell 144 เป็น internal vertical scroll. Cell 128–143 ซึ่งเป็นหัว record ต้องตรึงอยู่เหนือ scroll. 13 แถวแรกคงหมายเลข Cell ปกติ; แถวเกินพื้นที่ใช้ badge `R14+` เพื่อไม่ชนหมายเลข footer. Firing Sheet ปกติคง layout เดิม.
- ปุ่ม `เปิด Firing Sheet รวม` ต้อง resolve จาก exact `Mission + Mass Fire groupId` แล้วเปิด modal เดียวพร้อมแท็บเรียง `LEFT / RIGHT / HIGHER`; ห้ามพึ่ง cache ของ active Mission และ socket refresh ต้องรักษาแท็บที่กำลังดู. แผ่น Higher เป็น read-only เสมอ ส่วนแผ่น Lower member อนุญาตส่งหลักฐานได้เฉพาะ ADMIN, Owner ของ Higher FDC หรือ Owner ของ Direct FDC ของ member นั้น; backend ต้องตรวจสิทธิ์ซ้ำก่อนสร้าง `MissionRoundGunDispatch`.

## Canonical Sheet and Dispatch Identity (2026-11-26)

- Normal/member sheet ต้อง persist relational `missionId + firingUnitId + firingPointId`, immutable `sheetKind`, `contextKey` และ optional Mass Fire group id. Exact relational identity มีสิทธิ์เหนือชื่อ sheet, JSON cells และ current UI selection.
- Target เดียวกันแยก worksheet ตาม exact context เสมอ: `ร้อย.ป.473 มว.2 + FP 473 + AA1050` และ `ร้อย.ป.473 มว.2 + FP 472 + AA1050` คือคนละ sheet/record; Unit ต่างกันบน FP/Target เดียวกันก็แยกเช่นกัน. ห้ามรวม cells, correction rows, ammo, dispatch state หรือเลือก latest sheet ข้าม context.
- Server สร้าง canonical sheet พร้อม Fire Order transaction; frontend sync เติม/ปรับเฉพาะ presentation cells. Canonical placeholder ที่ `cellValues={}` ยังไม่ถือว่า finalize: DUAL CONTROL ต้อง background-hydrate จาก issued snapshot และ rounds ของ exact Unit+FP; MIRROR read-only. ตอนเปิดแผ่นว่าง UI ใช้ live projection ของ exact context ได้ แต่ห้าม fallback ไป cells ของ Unit/FP อื่น. Legacy sheet ที่ identity ไม่ครบแสดง read-only และห้ามเลือกเป็น evidence source ด้วย latest-sheet fallback.
- ปุ่มส่งหลักฐาน resolve exact `MissionRound + FiringSheet + Unit + FP`; round, sheet, setup และ commands ต้องตรงกันก่อนสร้าง versioned dispatch. Shot 1 ไม่ต้องกดส่งซ้ำเพราะ Initial Fire Order เป็นหลักฐาน canonical; shot ภายหลังต้องมี dispatch snapshot ที่ครอบ shot span.
- Higher/ancestor FDC เปิด member sheet ได้ตาม authority subtree และส่งหลักฐานได้เมื่อ backend revalidate exact member context; MIRROR ยังคง read-only. Failure ต้องคงปุ่มพร้อม disabled reason/error/retry ไม่หายไปเงียบ ๆ.

## Execution selector (`#N`) — 2026-11-27

- Normal Firing Sheet ต้องมี header selector เมื่อ sheet มี persisted `FireOrderExecution` อย่างน้อยหนึ่งรายการ; exact `Mission + Firing Unit + Firing Point` ที่มีหลายรายการให้เรียง `#1`, `#2`, ... ตาม sequence.
- แต่ละ tab เปิด sheet ด้วย `executionId` จริง รวม rounds, evidence action, dispatch state และ ammo projection; ห้ามเปลี่ยนเฉพาะ label หรือ fallback ไป execution อื่น.
- แสดง `Target Number #N` โดย `#N` เป็นข้อความสีตัด ไม่มี badge/กรอบ. จอแคบให้ tabs เลื่อนแนวนอนภายใน header และ realtime refresh ต้องรักษา selection เดิมถ้า record ยังอยู่.
- Mass Fire คง LEFT/RIGHT/HIGHER tabs และ group lifecycle เดิม. DUAL MIRROR ดู sheet ได้แต่ไม่มี dispatch/reissue action.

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
