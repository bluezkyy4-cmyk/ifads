---
tags: [agentic, mirror, metsection]
source: TC-3-09.81
---

# Met Section Rule (Mirror)

> **Root source-of-truth:** `metsection.md` — page นี้ mirror + cross-link; แก้กฎจริงที่ root file แล้ว sync ที่นี่

Standing rule สำหรับ `Met Section` หรือปุ่ม `Met Correction` ของโปรแกรม FDC ครอบคลุม Met Message, Concurrent Met, Subsequent Met, Met+VE, Eight-Direction Met, DA Form 4200, saved Met records, dropdown label, worksheet, และ evidence restore ทุกการประเมินยึด [[shared/five-requirements|Five Requirements]]

## เมื่อแก้งาน Met Section ให้อ่านร่วมกับ

- [[../TC-3-09.81/ch11-meteorological-techniques|Ch.11 Meteorological Techniques]] — primary doctrine
- [[../TC-3-09.81/ch07-firing-tables|Ch.7 Firing Tables]] — Tables A/B/C/D/E/F/H/I/J
- [[../TC-3-09.81/ch10-registration|Ch.10 Registration]] — SHD/DHD, total corrections, GFT setting
- [[../TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] — saved correction names and identity
- [[../TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] — saved Concurrent source and per-gun Subsequent Met
- [[dtg|DTG Rule]] (`DTG.md`) — saved record time display
- [[correction-choice|Correction Choice Rule]] (`CorrectionChoice.md`) — L/R, H/T, D/I worksheet cells
- [[fire-mission-processing|Fire Mission Processing Rule]] (`FireMissionProcessing.md`) — cleanup and lifecycle
- [[rounding-rule|Rounding Rule]] (`ROUNDING_RULE.md`) — requested FDC rounding

## Core Rules (สรุป)

- **Met Section trigger:** อ่าน rule นี้ก่อนแก้ `Met Correction`, Met Message input/checking, Concurrent/Subsequent/Met+VE/Eight-Direction Met, DA Form 4200, `MetCorrectionRecord`, dropdown, worksheet, หรือ source provenance
- **Raw source preservation:** `MetMessage` เป็น source data; Fire Order cancel, CFF delete, หรือ derived cleanup ห้ามลบ raw met message
- **Direct Met Record delete guard:** saved `MetCorrectionRecord` delete ต้อง scan references ก่อน hard delete; ถ้า Fire Order, setup, Firing Sheet, หรือ Met record อื่นยังใช้ id นี้ ให้ return `409 MET_RECORD_IN_USE` พร้อม `referencedBy`; v1 ไม่มี force delete
- **Primary relationship:** `TOTAL CORR = MET CORR + POS CONSTANTS`; Concurrent Met หา `POS CONSTANTS = TOTAL CORR - MET CORR`; Subsequent Met หา `NEW TOTAL CORR = NEW MET CORR + POS CONSTANTS`
- **Record memory comment:** saved MET worksheet records เก็บ comment เตือนความจำใน `computeMeta.comment`; Met Message records เก็บใน `metData.comment`; แก้ inline ได้จาก record browser และห้ามกระทบ worksheet calculation/source provenance; DDL ที่เลือก Met Message ต้องคง value เป็น message id และแสดง `metData.comment` เป็น secondary text สีเทาอ่อนของแต่ละ record
- **MET record sequence:** ชื่อ saved MET worksheet ใช้ลำดับสร้างต่อ mode; record แรกของ mode เป็น `#1` แล้วไล่ `#2`, `#3`; DDL ทุกจุดรวมถึง Subsequent source dropdown ต้องใช้ sequence เดียวกับ record browser
- **Concurrent Met output:** isolate `POS DF CORR`, `POS VE`, และ `POS FUZE CORR` จาก registration + current met; `Compute` ของ standard Concurrent run สร้าง `MetCorrectionRecord` ใหม่ ไม่ทับ record เดิมด้วย label เดียวกัน
- **Concurrent POS FZ export:** `concurrentMetValues.posFuzeCorr` ต้อง export จาก DA4200 Cell 307 `POS FUZE CORRECTION`; ห้าม fallback ไปค่า stale จาก backend/result ถ้า Cell 307 ต่างกัน
- **Concurrent identity:** UCARET `RG/EL/TI` ใช้ DHD ของ source Registration ไม่ใช้ corrected entry range/elevation จาก Met worksheet; short worksheet label ใช้ `CONC #x Fire Unit / CHG N DDTTTTMMYY`
- **Registration CAS provenance:** saved Registration/Lazy Z corrections carry `siteData.cas`; Concurrent and downstream DA4200 Cell 85 read this carried CAS before falling back to mission `computedData`
- **MET live CAS fallback:** MET+VE/Subsequent worksheets compute CAS live from `VI`, worksheet range, and Table G `CSF+/CSF-` when selected CFF/target has no carried `siteData.cas`; precedence is carried CAS, computed live CAS, then Registration fallback
- **Hub Correction Met To Target:** pending workflow เลือก saved Concurrent record เป็น `POS CORR` และเลือก raw `Met Message` สำหรับ Subsequent เท่านั้น; ห้ามคำนวณ CONC สดจาก `CONC MET` message ใน `CORRECTION` panel; `POS CORR` และ `Met Message` DDL ต้องแสดง main value ซ้าย และ comment box value ขวาสุดสีเทาอ่อน (`POS CORR` = `computeMeta.comment`, `Met Message` = `metData.comment`); `POS CORR` format = `CONC#1 | DF R 8.9 | VE -33.2 | FZ +0.1` และตัวเลขใช้สีตัด
- **Subsequent Met:** ใช้ saved POS constants เดิมกับ met message ใหม่เพื่อ recompute total range/deflection/fuze corrections; source provenance ต้องคงอยู่กับ record
- **Subsequent selectors:** แถว selector ของ Subsequent Met แสดง `CONCURRENT MET`, `PROP TEMP`, `GAUGE POINT CFF`, `FP`, และ `MET MESSAGE` พร้อมกัน; `PROP TEMP` อยู่ขวา DDL Concurrent Met และใช้เป็น Table E propellant temperature input; ซ่อน output จนเลือก source Concurrent, Gauge Point CFF, และ FP ครบ; Gauge Point range ต้องคำนวณจาก `FP -> Gauge Point` เป็นหลัก และใช้ saved CHT RG เป็น fallback เฉพาะเมื่อ geometry ไม่ครบ
- **Subsequent VE cell 230:** DA4200 `TOTAL RG CORR` ใช้ `abs(Cell 226) x abs(Cell 228)` และยึดเครื่องหมายจาก filled value ของ Cell 228
- **Met+VE:** รวม measured VE กับ met corrections; เมื่อ VE/MVV/prop temp เปลี่ยน ต้อง recompute downstream total corrections, elevation, fuze, deflection, QE
- **Met+VE FP/TGT basis:** worksheet ใหม่ต้องเลือก `FIRING UNIT`, `FP`, `TGT LIST`, และ `MET MESSAGE`; `TGT LIST` คือ CFF target list และ range basis ต้องเป็น `selected FP -> selected TGT` เพื่อ feed DA4200 Cell `3`, Cell `87`, และ downstream Cell `89 ENTRY RG`; saved CHT RG ใช้ fallback เฉพาะ legacy/incomplete geometry เท่านั้น
- **Met+VE line no:** new compute หา line จาก `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE`; Table K interpolate ตาม curve, Table B ใช้ ceiling row แรกที่ `HEIGHT_TRAJECTORY_BASE_M >= ค่า K`; ห้ามใช้ hidden default `03` ถ้า Table B/K หายหรือ lookup ไม่ได้ต้อง stop ด้วย error ชัดเจน
- **Eight-Direction Met:** precompute สำหรับทิศ 0, 800, 1600, 2400, 3200, 4000, 4800, 5600 mils และ regenerate เมื่อ met message เปลี่ยนหรือ validity หมด
- **Special Correction source selector:** Hub Special Correction ใช้ `NO CORR / REG CORR / MET CORR`; `NO CORR` ไม่ apply Registration/Met range หรือ fuze correction แต่ยังต้องใช้ Table F drift ตาม TC 3-09.81 Ch.9 Table 9-9 และ Ch.12 Table 12-10. ค่า interpolate 0.1 mil เก็บเป็น raw audit เท่านั้น; firing evidence ต้อง express `DFT` nearest `1 mil` ด้วย Round Half to Even แล้วใช้ `TOT DF CORR = expressed DFT` และ `DF TO FIRE = CHT DF + TOT DF CORR`; `REG CORR` ใช้ Precision Registration `RK/TK/DK` โดย range evidence เป็น `ENTRY RG = round(CHT RG x RK, nearest 10m)` และ `TOT RG CORR = ENTRY RG - CHT RG` ซึ่งเป็น audit delta เท่านั้น ไม่ใช่ firing range source; Mission/Setup ใช้ tile label `ENTRY RG` แบบสั้น ไม่แสดง formula/audit lineรายปืน และต้องแตก deflection evidenceเป็น `DK / DRIFT / TOT DF CORR` โดยใช้ `L/ซ้าย = +`, `R/ขวา = -`, express `DRIFT`/`DK` เป็น whole mil ก่อนใช้ `TOT DF CORR = DRIFT + DK`; และ `MET CORR` แยกเป็น `MET + VE` หรือ `SUBS MET`
- **Special Correction MET+VE:** compute live จาก raw Met Message รายปืน โดยใช้ Primary Computation firing conditions (`weaponType`, `CHG`, curve) เป็น source ของ table แล้วหา line รายปืนจาก `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE`; ถ้า Table F/B/K/G หาย, CHT RG out-of-range, Table B ไม่มี ceiling row, หรือ Met Message ไม่มี line นั้น ต้องหยุดด้วย error รายปืนชัดเจน และห้ามใช้ hidden default met line; `/compute/concurrent-met` ใช้ได้เฉพาะ seed worksheet evidence แต่ final Fire Data ต้องใช้ DA4200 cell path: `TOTAL RG CORR = Cell 237`, `ENTRY RG = CHT RG + round(Cell 237, nearest 10m)`, `ELEV = Table F @ ENTRY RG`, `QE = ELEV + SI`, `TOTAL DF CORR = Cell 113`, และ `TOTAL FZ CORR = Cell 314`; ห้ามใช้ Step 9/Step 10 เป็น final firing source หรือ fallback `TOTAL RG CORR = 0` เมื่อ Cell 237 หาย
- **Met temperature normalization:** โปรแกรมต้อง normalize raw DA3677 temperature ก่อนส่ง `airTempPercent`; raw `>=1000` คือ Kelvin x10, raw `100-999` คือ Kelvin ดังนั้น `296` ต้องเป็นประมาณ `103%` ไม่ใช่ `10%`; snapshot เก่าที่มี raw `200-350` แต่ `airTempPercent <= 20` ถือว่า stale และต้องแสดง `NEED COMPUTE`
- **Special Correction SUBS MET:** เลือก saved `MetCorrectionRecord.mode = "concurrent"` เป็น common POS source และเลือก raw Met Message สำหรับ Subsequent รายปืน; ไม่คำนวณ Concurrent ใหม่จาก raw Met Message ใน Special Correction; Hub ต้องแสดง POS source แบบ compact single-line: `POS CORR` + DDL + `Met Worksheet`, และ `MET MESSAGE` + DDL + `Met Message` detail ในบรรทัดเดียว โดยไม่ซ้ำ selected summary นอก DDL; DDL `POS CORR` ใช้ label สั้น `CONC#x | DF ... | VE ... | FZ ...` และเปลี่ยน record แล้ว metrics ต้องอัปเดตทันที
- **Per-gun Subsequent:** Special Correction ใช้ common `POS DF/POS VE/POS FZ` กับ CHT/DF, MVV, และ propellant temperature รายปืนเพื่อออก total corrections และ firing data รายกระบอก; final `QE` ของ Special Correction `SUBS MET` ใช้ `ELEV + SI` แล้ว round nearest `1 mil` ตาม [[rounding-rule|Rounding Rule]]
- **Special Correction Compute persistence:** ปุ่ม `Compute` ของ Classic และ Hub เป็น compute+save snapshot เสมอ; หลังคำนวณสำเร็จต้องบันทึก dedicated Special Correction tables (`tb_spc_correction_batches`, source detail table, `tb_spc_correction_gun_results`) และ firing sheets แล้วแสดง `To Fire` จาก saved batch เท่านั้น; legacy `MetCorrectionRecord.mode startsWith("special-")` เป็น fallback/backfill เท่านั้น; stale evidence ให้แสดง `NEED COMPUTE` แทนเลข `RG/DF/QE` เก่า
- **Special Correction Apply:** Hub ใช้ `Apply` เพื่อ activate saved dedicated batch ที่ match กับ `missionId + firingPointId + specialMode + sourceKey`; source toggle ที่ apply ต้อง highlight เหลืองนีออน, canonical apply record อยู่ใน `tb_spc_correction_applications`, และ Primary Computation ต้องแสดง per-gun `To Fire DF/QE` จาก applied batch. เมื่อสลับกลับ source policy ที่เคย compute แล้ว ต้อง restore batch นั้นแทนการขึ้น `NEED COMPUTE`
- **Special Correction Fire Data modal:** ปุ่ม `Fire Data` รายปืนเปิด `MISSION / SETUP · #gun` พร้อม toggle `FIRE DATA / MET WORKSHEET`; worksheet toggle เปิด DA4200 ของปืนนั้นสำหรับ `MET + VE`/`SUBS MET` และ disabled ใน `NO CORR`/`REG CORR`
- **Worksheet signs:** Crosswind/drift/rotation/met deflection ใช้ L/R แยกจากตัวเลข; range wind ใช้ H/T; variations ใช้ D/I; label-only cells ไม่มี filled value ตาม [[correction-choice|Correction Choice Rule]]
- **Table J fuze mapping:** DA4200 `MET FUZE CORRECTION` ใช้ Table J CSV header order โดยตรง; columns 6-7 คือ Air Density D/I, columns 8-9 คือ Air Temperature D/I, และห้ามสลับ value columns ตอน import
- **Cell 245 Table J entry:** DA4200 Cell 245 แสดง `ADJ TI` เป็นทศนิยมได้ แต่ entry สำหรับ Table J ต้องตัดเศษลงเป็นจำนวนเต็มเสมอ เช่น `25.8(25)`, `25.9 -> 25`, `26.1 -> 26`; product cells ใน MET FUZE CORRECTION แสดง 3 decimal places
- **Cell 89 Entry RG:** DA4200 Cell 89 แสดง raw และ table entry พร้อมกัน เช่น `6870(6900)`; raw คือ `Cell 85 + Cell 87` ส่วนค่าในวงเล็บใช้ `roundHalfToEvenStep(raw, 100)` และ Table F/Table I lookup จาก Entry RG ต้องใช้ค่าในวงเล็บเท่านั้น
- **Reactivity:** upstream change เช่น target altitude, VI, QE, adjusted QE, met line number, met message, charge, projectile weight, MVV, prop temp, หรือ selected source record ต้อง cascade recompute สดตาม [[schema|Frontend SOP]]
- **MET workspace modal:** Hub และ Classic ใช้ modal/state เดียวกัน; left index คือ `CONC`, `MET+VE`, `SUB`, และ `MET MESSAGE`; worksheet modes แสดง saved records ใหม่สุดอยู่บนสุดและทุก row ต้องแสดง `CHG`, `MET MESSAGE` แสดง DA Form 3677 records ใหม่สุดอยู่บนสุด, และ `สร้าง Worksheet` เข้า calculator ของ mode ที่เลือกทันทีโดยไม่เปิด mode picker ซ้ำ
- **MET worksheet record view:** การกด saved worksheet record ใน MET workspace ต้องเปิดผ่าน Correction Detail modal layout และ `MetCorrectionDetail` renderer เดียวกับปุ่ม Detail ของ Correction; DA4200 detail header มี `CELL NO` toggle default `OFF` เพื่อ show/hide cell-number badges เท่านั้น ไม่แตะ calculation/mapping/payload/evidence; หลัง `Compute`/save สำเร็จต้องเปิด worksheet detail ของ record ที่เพิ่งคำนวณทันที; ปิด modal แล้วกลับ list/filter เดิม ห้ามแทนที่ record browser ด้วย inline sheet view หรือ wrapper เฉพาะ MET
- **MET workspace headers:** ฝั่งซ้ายห้ามมี `MET INDEX`, record list ห้ามมี per-mode header/`RECORDS n`, และ sheet detail ห้ามมี duplicate record header ข้างใน; row hover ต้องสว่างพอให้เห็น record ที่ hover ชัดเจนบน dark grid; mode index ใช้ underline toggle สีเดิมพร้อม active transition ยื่นขวา, CONC ใช้สี lime และ SUB/SUBS ใช้สี sky รวมถึง detail toggle `CONC MET / SUBS MET`; modal title ใช้รูปแบบ `CORRECTION DETAIL — MET TO TARGET : SUBS MET <DTG>`
- **MET MESSAGE index:** DA Form 3677 records ต้องเป็น single-line rows ใหม่สุดอยู่บนสุด; main workspace ห้ามแสดง duplicate header `MET MESSAGE INDEX`/`DA FORM 3677`; แบ่ง 70/30 โดยซ้ายเป็น record list พร้อม comment/edit/delete และขวาเป็น selected `COMPUTER MET MESSAGE` detail; detail แสดงเฉพาะ group label + packed value ด้วยสีตัดกัน ห้ามแสดงคำอธิบายซ้ำใต้ label
- **Met Message button:** ปุ่มแดง `Met Message` อยู่ล่างสุดใน launcher panel เดียวกับ `CONCURRENT MET`, `MET + VE`, และ `SUBSEQUENT MET`; เมื่อกดแล้วห้ามเปิด modal แต่แสดง inline workspace สอง panel: ซ้าย `Record`, ขวา DA Form 3677 `Input`
- **Met Message form actions:** `Record`/`Input` headers ต้องเว้นระยะเท่ากัน; modal path ใช้โทนแดงอ่อน และ action แยกตาม panel footer: `COMPUTER MET MESSAGE` footer มี `Copy`, ส่วน `LINE DETAIL` footer มี `ล้าง`, `สุ่มค่า`, `บันทึก`; `สุ่มค่า` เติม line detail เฉพาะ line no `00`-`06` และ copy output เป็น packed rows `xxxxxx xxxxxx` สำหรับ A/B, C/D, แล้วตามด้วย lines `00`-`06`
- **MET MESSAGE workspace footers:** footer ต้องแยกตาม panel; left record-list panel มี `เพิ่ม Met Message`, right `COMPUTER MET MESSAGE` detail panel มี `Copy` และใช้ packed row format เดียวกับ DA Form 3677 form
- **MET+VE save:** DA4200 total-correction reporter ห้ามใช้ volatile timestamp/svg เป็น change signature เพราะจะทำให้ save/re-render loop; null save response ต้องถือว่า save failed ไม่ใช่ success; MET workspace modal ต้อง keep `Compute`/save footer visible ใน bounded panel, record list ใหม่สุดอยู่บนสุด, และ save สำเร็จต้องเปิด worksheet detail ของ record ที่เพิ่งสร้างทันที
- **MET record payload size:** saved `MetCorrectionRecord` ฝัง `computeResult` + `computeMeta` เต็ม และ MET+VE/Subsequent ฝัง Lazy Z `diagramSvg` ใน `computeMeta` (ซ้ำใน `totalCorrections`/`metVeTotals`/`lazyZSnapshot`) ทำให้ body เกิน 100kb (วัด: subsequent ~110kb, concurrent ~99kb, metVE ~72kb); backend ต้องไม่ใช้ Express default 100kb limit — `backend/src/index.js` ตั้ง `express.json({ limit: '10mb' })` + `express.urlencoded({ limit: '10mb' })`; ถ้า body เกิน limit จะได้ `413 PayloadTooLargeError` (HTML body ไม่มี `.error`) ซึ่ง UI แสดงเป็น generic toast `บันทึก Met Record ไม่สำเร็จ` เท่านั้น ให้ debug ด้วย network status code ไม่ใช่ข้อความ toast

## Met Message Checking

- Computer Met Message body ใช้ format `ZZdddFFF TTTTPPPP`
- `ZZ` = zone number; `ddd` = wind direction in tens of mils true azimuth; `FFF` = wind speed knots; `TTTT` = air temperature in 0.1 K; `PPPP` = pressure millibars
- Line-to-line suspect checks: wind direction change > 1,000 mils, wind speed change > 10 knots, temperature change > 20 K, pressure increasing with altitude
- Request/flag new met when first occupying position, moving > 4 km, direction of fire changes > 800 mils, significant weather shift, dawn/dusk transition, or normal 2-4 hour refresh interval

## Computation Path

- Table A: adjusted QE to ballistic line for Concurrent Met where applicable
- Table B: chart range + VI for complementary range and line number, especially Subsequent Met
- MET+VE line number: `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE`; Table B mapping is ceiling, and `computeMeta.metLineSource` must be `tableK-tableB`
- Computer-to-ballistic conversion:

```text
Air Temp % = (CM Air Temp / Std Air Temp @ ballistic line) * 100
Air Density % =
  ((CM Pressure * 0.34836764) / CM Temp)
  / Std Air Density @ ballistic line * 100
Weighted AD % = Air Density % * Density Weighting Factor
```

- Wind frame:

```text
CHART DIR OF WIND = DIR OF WIND - DIR OF FIRE
if negative, add 6400
```

- DA Form 4200 evidence must preserve known data, line number, AT/AD conversion, `delta h = BTRY ALT - MDP ALT`, Table C wind components, Table D AT/AD corrections, Table E prop temp to MV, Table F unit corrections, Table H/I rotation, and Table J fuze correction when time fuze applies

## Doctrine References

- [[../TC-3-09.81/ch01-gunnery-problem|Ch.1 Gunnery Problem]]
- [[../TC-3-09.81/ch07-firing-tables|Ch.7 Firing Tables]]
- [[../TC-3-09.81/ch10-registration|Ch.10 Registration]]
- [[../TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]]
- [[../TC-3-09.81/ch11-meteorological-techniques|Ch.11 Meteorological Techniques]]
- [[../TC-3-09.81/ch17-digital-fire-control|Ch.17 Digital Fire Control]]
- [[../TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]]
- [[../FM 6-40/ch03-preparation-of-fire|FM 6-40 Ch.3 Preparation of Fire]]

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[schema|Agentic Schema]]
- [[correction-choice|Correction Choice Rule]]
- [[dtg|DTG Rule]]
- [[fire-mission-processing|Fire Mission Processing Rule]]

## ADMIN Target Clear MET Ownership (2026-11-30)

- Scenario target clear ห้ามลบ `MetMessage` ต้นทางหรือ `MetCorrectionRecord` ที่ reusable/shared/ownerless.
- ลบ derived Met/Special record ได้เฉพาะเมื่อ `computeMeta.cleanupOwner.missionId` หรือ `computeMeta.specialCorrection.missionId` ระบุ mission ที่ถูกเคลียอย่างชัดเจน.
- Record ที่ ownership ไม่ชัดต้องคงไว้และรายงาน warning ใน Audit Log; ห้าม infer จาก active UI, newest mission, Unit หรือ FP ปัจจุบัน.
- หลัง commit backend emit `met:record:deleted` แยกราย record เพื่อให้ client อื่นล้างเฉพาะ derived record ที่ถูกลบ โดยไม่ reload/reset MET workspace ที่เหลือ.
