---
tags: [agentic, mirror, fire-mission-processing]
source: TC-3-09.81
---

# Fire Mission Processing Rule (Mirror)

> **Root source-of-truth:** `FireMissionProcessing.md` — page นี้ mirror + cross-link

## Canonical Name

- ชื่ออังกฤษ canonical: **Fire Mission Processing**
- compact: **Mission Processing** | step label: `Mission Processing Step` | workflow label: `FDC Mission Workflow`
- ห้ามเปลี่ยนชื่อ UI/section หลักเป็น generic `Mission Flow`/`Processing Flow` เว้น user สั่งเฉพาะจุด

## Trigger

อ่านไฟล์นี้ก่อนเมื่อ task เกี่ยวกับ: ลำดับภารกิจยิงใน HUB/Classic, การรับ CFF/Fire Order/MTO/Fire Commands, workflow target location → chart data → firing data → corrections → FDO verification, UI checklist/status/timeline, การจัดลำดับ panel ใน HUB

## Core Rules (สรุป)

- ก่อนแก้ processing UI/logic → ตรวจ doctrine flow Ch.9 + [[shared/five-requirements|Five Requirements]] Ch.1
- HUB: รักษา real-time reactivity, input change cascade downstream ไม่ต้อง save
- Hub `CFF LIST` คือ inbox/source list ของคำขอ `Call For Fire` ทั้งหมด; CFF ต้องไม่หายจาก list นี้หลังออก `Fire Order`
- XO footer target selector ต้องอ่าน CFF mission ทุก record ใน Scenario ที่ map ให้ XO รวม CFF ที่ยังไม่มี Fire Order/Gunline command; selection เป็น transient display context เท่านั้น ถ้ามี command ตรง mapped Firing Unit + FP + Gun# ให้ bind อัตโนมัติ ถ้ายังไม่มีต้องคง CFF ที่เลือกและแสดงสถานะรอคำสั่งยิง
- เมื่อ CFF ถูกออก `Fire Order` สำหรับ Active FP แล้ว ให้เพิ่ม/แสดงใน Hub `TGT LIST` ของ Active FP นั้น โดยยังคงอยู่ใน `CFF LIST` เพื่อให้ FP อื่นเลือกไปออก Fire Order ได้
- CFF/TGT หนึ่งหมายเลขเป้าหมายยิงได้จากหลาย FP; ความสัมพันธ์ canonical คือ `missionId + firingPointId` ใน `MissionFiringPointSetup`
- เมื่อเลือก CFF จาก `CFF LIST` และ Active FP ยังไม่มี `issuedFireOrder` ของ CFF นั้น ให้เริ่ม Fire Order ใหม่ของ `Unit - FP` ปัจจุบัน ไม่ restore Fire Order ของ FP อื่น; ถ้า Active FP มี `issuedFireOrder` แล้ว ให้ restore active pair เดิม; manual target position row จาก Chart Preview เลือก/highlight ใน Chart Preview เท่านั้นและไม่เปลี่ยน active mission
- `mission.fireOrder` เป็น latest/legacy compatibility; Active FP workflow ต้องอ่าน `MissionFiringPointSetup.controls.issuedFireOrder` ก่อน
- Legacy `mission.fireOrder` ที่ไม่มี `firingPointId` ใช้เป็น fallback ได้เฉพาะเมื่อ mission มี firing-point setup เดียวและตรงกับ FP ที่ร้องขอ; ถ้ามีหลาย FP ห้าม reuse legacy order ที่ไม่ระบุ FP ข้ามฝั่ง
- ใน DUAL หน่วยยิงที่เลือกประจำฝั่งเป็น source ของ computation และ Fire Order defaults/SOP ของฝั่งนั้น แม้ CFF ร่วมจะระบุหน่วยอื่น; ownership ที่บันทึกยังเป็นคู่ `missionId + firingPointId` และห้ามเปลี่ยน firing-unit identity ของ CFF ต้นทาง
- DUAL เรียงส่วนต่อฝั่ง `FIRING UNIT DDL → FIRING POINT → CFF/TGT LIST → PRIMARY COMPUTATION → SAFETY-T`; unit selector เป็น DDL เปล่าเหนือ panel Firing Point ไม่ใช่การ์ด และ Chart ใช้พื้นที่กลางร่วมในสัดส่วน 30/40/30 บนจอกว้าง
- ใน DUAL `FIRING UNIT` เป็น DDL เปล่าเหนือ Firing Point ไม่ใช่การ์ด; LEFT/RIGHT เลือก Unit เดียวกันได้ และคงปุ่ม `+FP`/`Hip Shoot` ของฝั่ง
- DUAL ใช้รายการ FP ส่วนกลาง แต่ `ACTIVE` ของแถวเปลี่ยนเฉพาะ FP ของฝั่งนั้น ไม่เปลี่ยน Unit DDL, ไม่เรียก API เปลี่ยน active FP ของ HUB ปกติ; `EDIT` แก้ record เดิม และ modal จาก DUAL ไม่แสดง badge ACTIVE ของ HUB ปกติ
- DUAL แสดง FP records ทุกจุดตลอด ทั้งจุด inactive และจุดที่ยังมี `firingUnitId` แบบ legacy; Unit และ FP เป็นตัวเลือกอิสระ เปลี่ยนระหว่าง Unit ที่ใช้ได้แล้วคง FP เดิม และกด ACTIVE แล้วคง Unit เดิม โดยต้องเลือก Unit ก่อน ACTIVE; การล้าง Unit ล้างคู่ FP ที่ไม่สมบูรณ์ด้วย คู่ context ปัจจุบันคือ Unit ที่เลือก + FP ที่เลือก
- เลขแถว FP ของ DUAL คงลำดับทั้ง scenario เพื่อให้ตรงกับหมายเลข FP บน Chart
- Chart ของ DUAL แสดง FP ทุกจุดแต่ไม่แสดง FU marker/details จาก global HUB; การเน้น ACTIVE อิง FP ที่เลือกใน LEFT/RIGHT เท่านั้น ส่วน FP อื่นยังเห็นด้วยสีหน่วยปกติ
- Chart และรายการ FP ของ HUB ปกติใช้ display-active FP เพียงจุดเดียวจาก `hubActiveFiringPoint` ของ Unit/mission context ปัจจุบัน ห้ามเน้นทุก `activeFiringPointId` ที่ค้างอยู่ราย Unit; เมื่อสลับ DUAL → HUB ต้องเอาสี ป้าย และ ACTIVE styling เฉพาะ DUAL ออก โดยยังจำ DUAL selection ใน browser เพื่อกลับมาใช้เมื่อเข้า DUAL อีกครั้ง
- เมื่อ HUB ปกติส่ง display-active FP แบบ explicit จุด FP อื่นที่ idle ต้องใช้สี neutral แบบ dim ไม่ใช้สีส้ม/ครีมของ Unit; จุด active คงสีและป้าย Unit เดิม ส่วน hover/selection เน้นชั่วคราวได้ กฎนี้ไม่เปลี่ยนสีเขียว/ฟ้าของ DUAL
- Chart ของ HUB และ DUAL แสดงชื่อหน่วยที่มุมขวาบนของ crosshair เฉพาะ FP ที่ ACTIVE; DUAL ใช้ชื่อ Unit ที่เลือกของฝั่ง ไม่ใช้ `firingUnitId` legacy ของ FP. FP ที่ไม่ ACTIVE และหมายเลข FP มุมซ้ายบนคงเดิม เป็นเพียง label ไม่เพิ่มเส้นเชื่อมไปเป้าหมาย
- จำ `{unitId, firingPointId}` ของ LEFT/RIGHT ใน localStorage แยก scenario/user; ไม่มี user ID ให้เก็บใน memory เท่านั้น ตรวจการมีอยู่ของ Unit และ FP แยกกันเมื่อโหลด/refresh ไม่ล้างเพราะ ownership legacy ไม่ตรงหรือสองฝั่งเลือก Unit/FP ซ้ำ เปลี่ยน Unit แล้วไม่เปลี่ยน FP; ปุ่ม ACTIVE กับ Chart FP เปลี่ยนเฉพาะ FP ของฝั่ง
- การแยก selection ของ DUAL รอบนี้เป็น runtime/browser context เท่านั้น; persisted Mission Firing Point Setup ยังใช้ identity `missionId + firingPointId` ดังนั้นสองฝั่งที่เลือก Mission+FP เดียวกันยังไม่ได้มีผลบันทึกแยกตาม workspace และห้ามอ้างว่าแยกกันแล้ว
- แถว FP/CFF/TGT และ placeholder ใช้เต็มความกว้างการ์ด; ไม่แสดง side-context footer แย่งพื้นที่ CFF/TGT
- DUAL `Firing Sheet` ต้องโหลดจาก mission + FP ของฝั่งที่กด ไม่ใช้ global active mission และห้าม fallback ไป sheet ของ FP อื่น; saved cells ของ sheet ต้องไม่ถูก overlay ด้วย correction ของ global mission
- เอา Chart focus toggle LEFT/RIGHT ออก; ฝั่งที่ผู้ใช้โต้ตอบล่าสุดเป็น context สำหรับคลิก Chart และ Conduct Safety Area, ค่าเริ่มต้น LEFT และแสดง `INPUT · LEFT/RIGHT` เป็นสถานะข้อความที่กดไม่ได้
- Primary Computation ซ่อนหัวข้อซ้ำเหนือ DDL แต่ให้ค่า option ที่เลือกแสดงใน control; ลดพื้นที่แนวตั้งของแถว DDL โดยไม่ลด touch target
- Safety-T แสดงชื่อ FP, Grid, Alt, CHG และ AOL บรรทัดเดียว; block ใช้ความกว้างตามข้อความและย่อภาพรวมให้พอดี โดยไม่มี ellipsis หรือ horizontal scroll ภายใน และต้องเห็น LEFT/RIGHT LIMIT ครบ
- ปุ่ม `+FP`/`Hip Shoot` ของแต่ละฝั่งส่ง unit และ CHG ของฝั่งนั้นเป็นค่าเริ่มต้น; หลังบันทึกรายการอัปเดตแต่ห้ามเลือก FP ใหม่แทนค่าที่ผู้ใช้เลือกอยู่
- Primary Computation ใน DUAL ใช้ control บรรทัดเดียวแบบกระชับ ไม่มี scrollbar ภายใน และ stack ตาม breakpoint โดยไม่ตัด control
- ปุ่ม `Initial Data` และ `Firing Sheet` ต้องยังเข้าถึงได้จาก footer ของ Primary Computation ใน DUAL แม้จัด selector ให้กระชับ
- Safety-T ใน DUAL ย้ายชื่อ FP, grid, Alt, CHG, AOL ไปไว้ header; diagram/verdict และ footer `LEFT LIMIT / RIGHT LIMIT` ต้องเห็นครบโดยไม่ scroll ภายใน
- Chart ร่วมแสดง FP ที่เลือกของ LEFT เป็นเขียวนีออนและ RIGHT เป็นฟ้า; target ทุกตัวใช้สีเดียวกัน และ FP อื่นคงสีหน่วยตามเดิม
- ซ่อน status footer `ONLINE / MET / NO MET` เฉพาะ DUAL; HUB/CLASSIC ไม่เปลี่ยน
- Hub CFF panel มี toggle `CFF LIST / TGT LIST`: `CFF LIST` เป็น inbox/source list ของ CFF requests ทั้งหมด, `TGT LIST` เป็น CFF targets ที่ผูก Fire Order กับ Active FP แล้วรวม manual target positions ที่ plot จาก Chart Preview (`scenario.positions`, `type=TARGET`) แบบ compact; manual target visibility persist ด้วย `Position.visible`
- Hub `TGT LIST` row ใช้ single-line compact เมื่อพื้นที่พอ; Desktop เมาส์ใช้ action 28px และจัดข้อมูลสองบรรทัดในรายการแคบ ส่วนจอสัมผัสใช้ action อย่างน้อย 44px และแยกแถว action เมื่อพื้นที่ไม่พอ แสดงเฉพาะ `ชื่อ/หมายเลขเป้าหมาย`, `พิกัด`, `ความสูง`, และ action ที่ใช้ได้; ไม่แสดง DTG, FP status, WO, METHOD หรือ linked status ใน row
- CFF row คงปุ่มซ่อน/แสดงและลบ; manual target position row คงการเลือก/highlight ปุ่มซ่อน/แสดง และปุ่มลบ position record เดิม
- HUB แสดง `TARGET & CFF SUMMARY` ใน Panel เดิมตาม CFF ที่เลือก โดยไม่มีปุ่มรายละเอียดในแถว CFF/TGT; โหมดแก้ไขใน Panel ต้องผูกกับ CFF เดียวกับร่าง และมีการยืนยันก่อนทิ้งร่างเมื่อเปลี่ยนรายการ
- ปุ่มลบของ CFF record ใน Hub `TGT LIST` reuse CFF delete cleanup เดิมของ mission นั้น; ปุ่มลบของ manual target position ลบ `scenario.positions` record เดิมผ่าน existing position endpoint ไม่ใช่ลบเฉพาะแถว UI; hidden manual target ต้องยังอยู่ใน `TGT LIST` เพื่อเปิดกลับได้
- เมื่อมี Active FP และเลือก manual target position จาก Hub `TGT LIST` หรือ Chart Preview ให้ panel กลางแสดง `CHART DATA` read-only แทน `PRIMARY COMPUTATION` โดยแสดงเฉพาะ `CHART RANGE`, `DIRECTION`, `DEFLECTION` จาก Active FP ไป target; ไม่สร้าง CFF/FireMission, ไม่ผูก `MissionFiringPointSetup`, และไม่เปลี่ยน active mission/computation
- Hub `Target List` เป็น read-only modal จาก `missions`/`cff` เดิมเท่านั้น, แสดงทุก CFF แยก row แม้ target number ซ้ำ, sort latest ก่อน, ใช้ `mission.targetNumber || mission.cff.targetNumber || missionDisplayName(mission)`, และ link/FP display จาก `scenario.missionFiringPointSetups` โดยห้ามสรุปว่า target มีเจ้าของ FP เดียวเมื่อมีหลาย setup
- การเลือก row ใน Hub `Target List` sync active mission กับ CFF LIST/preview โดยไม่ปิด modal; detail panel เป็น summary read-only ไม่มี edit/save/delete
- ปุ่ม `หมายเลข / ว.แล่น` ในหัว TARGET LIST เปิดรายงานอ่านอย่างเดียว แสดงหมายเลขเป้าหมาย / ที่ตั้งยิง / หน่วยที่จะยิง / ว.แล่น (วินาที) จากค่าที่บันทึกเดิม แยกแต่ละ mission-FP และคงเป้าหมายที่หมายเลขซ้ำ; ชื่อหน่วยอ้างอิง setup หรือเจ้าของที่ตั้งยิง พร้อมข้อมูล snapshot/หน่วยใน CFF เป็น fallback ที่ตรงบริบท ให้ snapshot ที่ออกแล้วมาก่อนข้อมูล draft ของ FP และไม่ใช้ค่า latest ของ mission แทน FP อื่น ค่าว่างรวมถึง manual target ที่ไม่มีค่าจะแสดง `—` ไม่มีการคำนวณใหม่ ปุ่มเลือกลงสเกล หรือการเปลี่ยน active mission ในรายงานนี้
- target number: assign ตอนออก Fire Order → [[shared/target-number|Target Number]]
- ammo count/phase boundary → [[shared/ammo-count|Ammo Count]]
- Firing Sheet/worksheet behavior → [[firing-sheet|Firing Sheet Rule]]
- Element 2 N/A + Elements 6-9 no-merge → [[shared/element-discipline|Element Discipline]]
- Element 2 `Rounds in adj` แสดงเลขวงกลมใน worksheet, `Fuze (adj)` จำกัด `ช.ไว/ช.เวลา/ช.วีที`, และ `ADJUST FIRE` Cell 120 นับ initial shot จากกระบอกปรับ 1 กระบอก
- Fire Order Element 4 Distribution DDL แสดงไทยเรียง `กรวยปกติ`, `กรวยปิด`, `กรวยเปิด`, `กรวยพิเศษ` แต่ payload ยังเป็น canonical
- Fire Order Element 5: Hub `Special Correction` ON auto-select/lock `ตัวแก้พิเศษ`; toggle นี้ต้อง scope ด้วยคู่ `missionId + activeFiringPointId` และ reset เป็น OFF เมื่อเปลี่ยน CFF/TGT, เลือก manual target position, หรือไม่มี active CFF เว้นแต่ issued Fire Order snapshot ของคู่ปัจจุบันระบุ `specialCorrectionEnabled=true`; `curve === "1"` auto-select/lock `มุมยิงใหญ่`; `มุมภาค/กวาด/เขต/กวาดเขต` รับ integer `mils`
- `OT Factor (ฟตม.)` จากระยะ OT เป็น กม. ปัด 1 ตำแหน่ง; ผลตรวจทางทิศแก้กลับด้าน × factor (เช่น `ซ้าย 50` → `ขวา 35`)
- M17 Adjust Firing Mode → [[m17adjustfiringmode|M17 Adjust Firing Mode Rule]]: backend owns OT direction/range/Factor, correction normalization, signed plot offsets, and `adjustmentTableRows[]` DF/QE; frontend ส่ง draft rows จาก M17 modal เพื่อ preview เท่านั้น
- AN/TPQ-36 Adjust Fire Mode → [[antpq36adjustfiringmode|AN/TPQ-36 Adjust Fire Mode Rule]]: backend owns burst-grid to target reverse correction by GTL; frontend ส่ง draft rows จาก TPQ modal เพื่อ preview เท่านั้น
- M17 Adjust แยกจาก Special Correction; saved rows persist ผ่าน `MissionRound`, draft preview ห้าม persist
- CFF Summary `บันทึกผลการยิง` คง legacy full modal; Hub `FIRING CHART PREVIEW` แสดง toggle `Chart / M17` เฉพาะเมื่อ DDL `เลือกวิธีปรับการยิง` เลือก `M17 Adjust Fire`
- เมื่อ DDL `เลือกวิธีปรับการยิง` เลือก `AN/TPQ-36`, ปุ่ม `บันทึกผลการยิง` เปิด TPQ-only modal ให้กรอกพิกัดตำบลระเบิด `E/N` และ optional `ALT`; modal นี้แยกจาก legacy Adjust Fire และ M17 modal
- TPQ correction คำนวณจาก `burst grid -> target grid` ใน GTL frame: burst ซ้าย GTL → `ขวา`, burst ขวา GTL → `ซ้าย`, burst เลย/หน้า target → `ลด`, burst สั้น/หลัง target → `เพิ่ม`; grid delta ใช้หน่วย repo × 10m และใช้ Round Half to Even เมื่อปัด correction
- TPQ saved rows persist ผ่าน `MissionRound` เดิมด้วย `corrections.adjustSource = "AN_TPQ_36"` และ metadata `burstGrid`, optional `burstAltitude`, `gtlDirection`, `tpq36`; ห้ามเพิ่ม schema/backend table ใหม่
- Chart Preview ใน TPQ mode ต้อง plot burst point จากพิกัดจริงและวาด relation line จาก target ไป burst; `ยิงซ้ำ` และ `จบภารกิจ` เป็น lifecycle rows จึงห้าม plot เป็น burst point
- Observer responsive `/observer` modal `บันทึกผลการยิง` เป็น field-use variant เฉพาะ Observer: Record rows เรียงแนวตั้งโดยนัดแรกอยู่บนสุด, แตะ row เพื่อโหลดค่าเข้า Input, ไม่มี action ในแต่ละ row, แสดง filled correction value เช่น `ซ้าย 20`, `เพิ่ม 100`, `สูงขึ้น 10`, และ footer locked มี `บันทึกผลการยิง`/`ลบ`/`END OF MISSION`; editor ใช้ read-only `ผลการแก้ นัดที่` ที่คำนวณ range ตามจำนวน `นัด`, `ประเภทการยิง` toggle, `นัด` stepper, `กส./ชนวน`, และ numeric correction controls `แก้ทางทิศ/ทางระยะ/สกต.`; persist ผ่าน `MissionRound` payload เดิมและไม่เปลี่ยน Hub/Classic legacy modal
- Hub `FIRING CHART PREVIEW` `Chart` mode มี action เฉพาะ `Full Screen`; ไม่มี `Detail`, `Conduct Safety Area`, หรือ `บันทึกผลการยิง`
- Hub `FIRING CHART PREVIEW` รองรับการเลือก plotted target entity แล้วมีปุ่ม `แก้ไข` และปุ่มลบใน overlay: CFF target edit CFF และลบจริงจาก DB ด้วย CFF delete cleanup เดิมของ mission นั้น, manual target position ที่มาจาก `scenario.positions` (`pos:*`, `type=TARGET`) ใช้ edit/delete position พร้อม confirmation และเลือกจาก Hub `TGT LIST` เพื่อเปิด comment box ได้; ถ้า `Position.visible=false` ห้ามวาด/hit-test บน canvas แต่ยังเปิดกลับจาก `TGT LIST` ได้; ห้ามลบ non-target position (`GP`/`OP`/`KP`) และห้ามลบ FP/FU/Observer โดยตรงจาก preview
- Hub `FIRING CHART PREVIEW` ต้อง derive FP origin ของ CFF target จาก issued Fire Order snapshot/setup ก่อน saved setup; legacy `mission.computedData.config.firingPointId` เป็น fallback สุดท้าย เพื่อให้ Chart Range/DF ตรงกับ `PRIMARY COMPUTATION DETAIL`
- Hub `FIRING CHART PREVIEW` `Full Screen` ต้องเปิด locked preview frame เดียวกับ panel preview: grid เต็ม modal width/height, pan/zoom เหมือน preview, และไม่ fallback ไป normal chart fit
- Hub `FIRING CHART PREVIEW` `M17` mode เท่านั้นที่แสดง `บันทึกผลการยิง` และเปิด M17-only 3-panel modal (ผลการแก้ / M17 / DF-QE table) โดยไม่ reuse `registrationMission`
- `จบภารกิจ` ใน modal `บันทึกผลการยิง` สร้าง record ทันที, highlight แดงทั้งแถว, EOM canonical = `corrections.fireType = "จบภารกิจ"` + status `END_OF_MISSION`, `จภ.` เป็น display-only
- M17-only modal Panel 1 ใช้ column `นัด` เป็นเลขวงกลม (`①`–`㊿`) พร้อม toggle `ยิงหาผล`; เมื่อ save ผ่าน `MissionRound` ให้ persist `corrections.fireType = "ยิงหาผล"`
- Footer ของ M17 Panel 1 มีปุ่ม `จบภารกิจ` ที่ create/save canonical EOM ทันที, guard ไม่ให้ซ้ำ, set `ammo.count = 0`, และ set mission status `END_OF_MISSION`
- Firing Sheet normal record flow คูณ `unitToFireGunCount` เฉพาะ `ยิงซ้ำ`; row `ยิงหาผล` ของ M17 ใช้ M17-only Panel 3 export overlay เท่านั้น
- `ยิงซ้ำ` และ `จบภารกิจ` ใน M17 Adjust ไม่ plot เป็น impact point
- `ผลการแก้ > แก้ทางทิศ` มี toggle `ไม่แก้` = explicit value, ห้าม auto-compute จนผู้ใช้เปลี่ยนผลตรวจใหม่

## Primary Computation Correction State

- restore Correction เฉพาะจาก setup ของคู่ `missionId + activeFiringPointId` หรือ issued Fire Order snapshot
- `CHG` default ว่างสำหรับ CFF/setup ใหม่, ห้าม auto-select charge ตัวแรก; ตอนว่างต้อง glow/กระพริบเขียวและปุ่ม `Fire Order` disabled/guard จนเลือก CHG จริง
- `CHG` ใน `PRIMARY COMPUTATION` และ detail ต้องแสดง option เป็นชื่อ canonical สั้นเท่านั้น เช่น `CHG 1` ถึง `CHG 7`; ห้ามแสดง weapon type หรือ label รวมใน control นี้ แต่ค่า `tableKey`/`charge` จริงต้องคงเดิม
- CHG จาก issued Fire Order หรือ saved setup/computedData restore ได้ แต่ห้ามค้างข้าม CFF/FP อื่น
- หลังผู้ใช้เลือก `CHG` แล้ว local selection ต้องไม่ถูก stale `activeSetup/computedData` หรือ scenario silent refresh เขียนทับกลับ จนกว่า context `missionId + activeFiringPointId + setup/fireOrder` จะเปลี่ยนจริงหรือ save setup สำเร็จ
- ไม่มี setup/link → default `ไม่ใช้ตัวแก้` (valid state, แสดงเขียว); ห้าม fallback correction จาก FP อื่น/`mission.computedData`
- หลังลบ correction/cleanup → ห้ามดึง stale correction id กลับ; source หาย → clear เป็น `ไม่ใช้ตัวแก้`
- หลังผู้ใช้เลือก DDL Correction แล้ว local selection ต้องไม่ถูก stale `activeSetup/computedData` หรือ scenario reload เขียนทับกลับไป default จนกว่า context `missionId + activeFiringPointId + setup/fireOrder` จะเปลี่ยนจริง
- Synthetic Correction (`Met To Target`, `Met + VE`) ค้าง selection ระหว่าง pending/compute/reload
- Hub `CORRECTION` panel: `Met To Target` pending workflow ใช้ saved Concurrent Met เป็น `POS CORR` + raw `Met Message` สำหรับ Subsequent; ไม่คำนวณ CONC สดใน panel นี้ และ delete Met To Target ไม่ลบ POS CORR source
- CFF แบบ `Adjust Fire` สามารถพกค่า initial adjust-fire method ใน `cff.adjustFireMethod` ได้จากขั้นส่งคำขอยิง โดยใช้ชุดเดียวกับ `PRIMARY COMPUTATION`: `Precision Registration`, `M17 Adjust Fire`, `AN/TPQ-36`, และ `-`; ค่านี้เป็น seed เท่านั้นก่อนมี setup/fire order ของ Active FP และค่า setup/fire order snapshot ต้องชนะค่า seed จาก CFF
- CFF แบบ `Adjust Fire` ต้องใช้ DDL header `เลือกวิธีปรับการยิง` เป็นตัวแสดง workflow หลัก (`Precision Registration`, `M17 Adjust Fire`, `AN/TPQ-36`, `-`) โดยไม่แสดง badge แยก; หลัง Fire Order/EOM ให้ DDL disabled แต่ยังแสดงค่าที่เลือก และ `Precision Registration` ยังแสดงปุ่ม `Lazy Z`
- Frontend recognition ของวิธีปรับการยิงต้องใช้ shared resolver ลำดับ source: active pair Fire Order → active pair setup → mission setup list → mission `fireOrder` → mission `computedData` → `cff.adjustFireMethod`; alias `AN/TPQ-36`, `AN_TPQ_36`, `AN-TPQ-36`, `antpq`, และ `tpq36` ต้อง resolve เป็น `an-tpq-36`; fallback จาก text field ไป TPQ ทำได้เฉพาะ `ADJUST FIRE` ที่พบ `AN/TPQ` หรือ `ANTPQ` ชัดเจน
- `AN/TPQ-36` ไม่ใช้ M17 direct CHT rule และไม่เกี่ยวกับ Special Correction; Primary firing data ยังคงใช้ Primary Computation path ปกติ
- เมื่อ DDL วิธีปรับการยิงเลือก `M17 Adjust Fire` เฉพาะใน `PRIMARY COMPUTATION` ให้ใช้ `CHT DF` และ `ELEV @ CHT RG` ยิงตรง ไม่ใช้ Drift/DFT และ SI/SITE; ช่องเหล่านั้นต้อง blank พร้อม black inactive shade และ rule นี้ไม่กระทบ Special Correction
- Glow state ผูก action จริงของ Fire Order: ไม่มี `fireOrder` = เขียว, มีแล้วยังไม่ EOM = amber, `END_OF_MISSION` = แดง; Cancel ที่ลบ `fireOrder` → กลับเขียว
- output chip เน้น: `ENTRY RG`, direction correction, `DEFL ที่ใช้ยิง`, `QE`; direction correction อยู่ก่อน `DEFL ที่ใช้ยิง`
- Primary correction apply ใช้ `RK/TK/DK` เสมอทั้ง Precision, Met To Target, Met + VE; ไม่มีตัวแก้ = `DFT`, มีตัวแก้ = `DFT+DK`, ห้ามใช้ `DR`/`TOT DF` เป็น Primary firing output
- `TOT CORR` เป็น record data สำหรับ use case อื่นเท่านั้น; ห้ามแสดงใน Primary row หรือ Hub `CORRECTION` report และห้ามลบ field `totalCorrections` / `metVeTotals`
- `ช.เวลา`: `HOB CORR = 20 / CHT RG(km)`, `TOTAL SITE = SI + HOB CORR`, `QE = ELEV + TOTAL SITE`; `TI` จาก `TI @ ADJ ELEV` แล้ว apply `TK` เมื่อมี correction
- ปุ่มเปิด detail ของ `PRIMARY COMPUTATION` ใช้ label `INITIAL FIRE DATA` และวางในพื้นที่ว่างใต้แถว `RK/TK/DK` ของ correction selector ไม่ใช่ header `DETAIL`; หลังออก Fire Order หรือจบภารกิจแล้วปุ่มนี้ยังต้องเปิดดูได้แบบ read-only จาก issued snapshot
- Target gate ต้องมาก่อน CHG gate: ถ้าไม่มี active target/CFF ให้ `PRIMARY COMPUTATION` แสดงเฉพาะข้อความ `SELECT TARGET FOR FIRE MISSION PROCESSING` ทั้ง panel และห้ามแสดง controls/footer/chips
- Default CHG gate ก่อนเลือก `CHG`: enable เฉพาะ `Firing Unit` และ trigger `CHG`; glow เฉพาะ trigger `CHG` กับ `CHT RG/CHT RANGE`; หลังเลือก `CHG` จึงปล่อย controls/glow ตาม behavior ปกติ
- Trigger `CHG` ต้องเป็น compact button ที่กดได้ทั้งกล่องและไม่มีสัญลักษณ์พิเศษ; ก่อนเลือก charge แสดง `CHG` / `Select`, หลังเลือกแล้วแสดง `CHG` / `CHG X`; เมื่อกดให้เปิด modal `Select Chart | Chart Range : <CHT RANGE>` และแต่ละ row แสดง single line `CHG X | Low Angle: Min Range - Max Range | High Angle: Min Range - Max Range` จาก Table F curve 0/1 โดยจัด `Low Angle`/`High Angle` ให้ตรงคอลัมน์กันทุก record
- ใน modal เลือก `CHG`, record ที่ `CHT RANGE` อยู่ในระยะยิงของ Low Angle หรือ High Angle ห้าม highlight ทั้ง record และห้ามเพิ่ม text/column ใหม่; ให้ขีด underline บาง ๆ ภายใน record นั้นพร้อม tooltip/aria ความหมาย `RG Matched`; label/value ของ angle ที่ match ใช้สีเขียวอ่อน; ค่า `Chart Range` ใน header ต้อง highlight สีเขียวเมื่อมี chart ที่ครอบระยะนั้น
- `issueSnapshot` source-of-truth → [[shared/issue-snapshot|Issue Snapshot]]

## Cleanup Rules

- **Cancel Fire Order**: cleanup เฉพาะ `CFF + Active FP`; ลบ derived artifacts (setup/link, worksheet, Met CONC/SUBS/+VE, Special Correction ของ Active FP); ลบ `MissionRound` ได้เฉพาะเมื่อไม่เหลือ Fire Order ของ FP อื่นใน mission เพราะ round ยังไม่มี per-FP owner; response ส่ง `deletedCounts`, `deletedRoundIds`, deleted/skipped ids, orphan candidates, `worksheetSyncRequired`, และ warnings; **ห้ามลบ** `RegistrationCorrection`/Precision Registration และ Met Message ต้นทาง
- **CFF Delete**: cleanup ทั้ง CFF ทุก FP จาก `CFF LIST`, `TGT LIST`, หรือ CFF target ใน `FIRING CHART PREVIEW`; block ถ้า CFF เป็น source ของ Precision Registration; response ส่ง `deletedCounts`, deleted/skipped ids, orphan candidates, และ warnings; **ห้ามลบ** Met Message, Precision Registration, firing points/units, observers, fire stations, safety blocks, `scenario.safetyConfig`
- records ใหม่ต้องเก็บ ownership metadata (`missionId`, `firingPointId`, workflow) เพื่อ cleanup ตัดสินใจถูก
- **Link Action Placement**: destructive link cleanup (`Unlink`/`Reassign`) อยู่ใน panel header ข้าง `DETAIL` ห้ามแทรกใน computation body

## Doctrine References

- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]] (primary)
- [[../TC-3-09.81/ch01-gunnery-problem|Ch.1 Gunnery Problem]]
- [[../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[fire-order|Fire Order Rule]]
- [[firing-sheet|Firing Sheet Rule]]
- [[shared/issue-snapshot|Issue Snapshot]]
