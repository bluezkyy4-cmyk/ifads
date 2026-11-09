# Fire Mission Processing Rule

## Canonical Name
- ใช้ชื่อภาษาอังกฤษว่า **Fire Mission Processing**
- ห้ามเปลี่ยนชื่อ UI/section หลักเป็นคำอื่น เช่น generic `Mission Flow` หรือ `Processing Flow` เว้นแต่ user สั่งเฉพาะจุด
- ถ้าต้องใช้ชื่อสั้นในพื้นที่ UI จำกัด ให้ใช้ **Mission Processing**

## Trigger
อ่านไฟล์นี้ก่อนเมื่อ task หรือ discussion เกี่ยวกับ:
- ลำดับการทำภารกิจยิงใน HUB หรือ Classic
- การรับ CFF, Fire Order, MTO, Fire Commands
- workflow จาก target location → chart data → firing data → met/other corrections → FDO verification
- UI ที่แสดงขั้นตอน, checklist, status, timeline, หรือ mission progression
- การจัดลำดับ panel ใน HUB ที่สัมพันธ์กับการประมวลผลภารกิจยิง

## Doctrine References
- Primary wiki page: `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md`
- Supporting pages:
  - `TC/wiki/TC-3-09.81/ch01-gunnery-problem.md`
  - `TC/wiki/TC-3-09.81/ch05-fire-mission-messages.md`

## UI Language
- Header หลัก: `Fire Mission Processing`
- Compact header: `Mission Processing`
- Step label: `Mission Processing Step`
- Workflow label: `FDC Mission Workflow`

## Operating Rule
- ก่อนแก้ UI หรือ logic ที่เกี่ยวกับ processing ให้ตรวจ doctrine flow จาก Ch.9 และ Five Requirements จาก Ch.1
- ถ้าเป็น HUB ให้รักษา real-time reactivity: input change ต้อง cascade ไปยัง downstream computation โดยไม่ต้องกด save
- Processing UI ต้องแสดงสถานะที่ตรวจสอบได้ตาม FDO discipline: source, selected firing unit, ammunition/charge/fuze, met/corrections, and verification state
- ทุกครั้งที่แก้ เพิ่ม หรือลบ behavior ของ Fire Mission Processing ต้องอัปเดตไฟล์นี้ใน change เดียวกัน
- HUB `CFF LIST` คือ inbox/source list ของคำขอ `Call For Fire` ทั้งหมด; CFF ต้องไม่หายจาก list นี้หลังออก `Fire Order`
- XO footer target selector must read every CFF mission in the XO user's mapped Scenario, including CFFs that do not yet have a Fire Order or Gunline command. Selecting a CFF is transient display context only; if a command exists for the current mapped Firing Unit + FP + Gun#, the XO command surface may bind to it automatically, otherwise it must retain the selected CFF and show that it is awaiting a fire command.
- เมื่อ CFF ถูกออก `Fire Order` สำหรับ Active FP แล้ว ให้เพิ่ม/แสดงใน HUB `TGT LIST` ของ Active FP นั้น โดยยังคงอยู่ใน `CFF LIST` เพื่อให้ FP อื่นเลือกไปออก Fire Order ได้
- CFF/TGT หนึ่งหมายเลขเป้าหมายสามารถมี Fire Order หลายที่ตั้งยิงได้; source of truth คือ pair `missionId + firingPointId` ใน `MissionFiringPointSetup`
- ถ้าเลือก CFF record จาก `CFF LIST` และ Active FP ยังไม่มี `issuedFireOrder` ของ CFF นั้น ให้ถือเป็นการเตรียมออก Fire Order ใหม่ของ `Unit - FP` ปัจจุบัน ห้าม restore หรือ reuse Fire Order ของ FP อื่น; ถ้า Active FP มี `issuedFireOrder` แล้ว ให้ restore active pair เดิม; manual target position row จาก Chart Preview เลือก/highlight ใน Chart Preview เท่านั้นและไม่เปลี่ยน active mission
- `mission.fireOrder` เป็น latest/legacy compatibility เท่านั้น; UI และ cleanup ที่อิง Active FP ต้องอ่าน `MissionFiringPointSetup.controls.issuedFireOrder` ก่อนเสมอ
- `mission.fireOrder` แบบ legacy ที่ไม่มี `firingPointId` ใช้เป็น fallback ได้เฉพาะเมื่อ mission มี firing-point setup เดียวและตรงกับ FP ที่ร้องขอ; หากมีหลาย FP ห้ามนำ legacy order ที่ไม่ระบุ FP ไปใช้ข้ามฝั่ง
- In DUAL, the firing unit selected for a side is authoritative for that side's computation and Fire Order defaults/SOP, even when the shared CFF was originally submitted for another unit. Persisted ownership remains the side's `missionId + firingPointId`; do not change the shared CFF's firing-unit identity.
- In DUAL, each side presents an unframed `FIRING UNIT` DDL directly above the `FIRING POINT` panel; do not render a separate unit card or repeat the selected-unit summary. The DDL owns side-local unit selection; Primary Computation must not repeat the firing-unit selector.
- DUAL Firing Point rows read shared `scenario.firingPoints` records, occupy the full card width, and expose separate `EDIT` and `ACTIVE` actions. `EDIT` updates the shared record; `ACTIVE` changes only that DUAL side's selected FP and never changes its Unit DDL, calls the normal HUB firing-unit activation API, or displays its global ACTIVE badge.
- The DUAL FP card always lists every scenario Firing Point, including inactive points and legacy points associated with other units. Unit and FP selection are independent: changing between valid Units preserves the selected FP, and activating a point preserves the selected Unit. ACTIVE requires a selected Unit; clearing Unit also clears the incomplete FP selection. The current side context is the selected `Unit + FP` pair; LEFT and RIGHT may select the same Unit and/or FP.
- DUAL FP row numbers remain scenario-wide so each row number matches the corresponding shared Chart FP marker.
- The DUAL Chart displays all FP markers but not the global FU entity marker/details. Marker ACTIVE emphasis comes only from each DUAL side's selected FP; never inherit `firingUnit.activeFiringPointId` from normal HUB. Unselected FP markers remain visible in their normal unit colors.
- Normal HUB uses exactly one explicit display-active FP: the resolved `hubActiveFiringPoint` of the current HUB Unit/mission context. Do not emphasize every Unit's persisted `activeFiringPointId`; switching from DUAL to HUB must remove DUAL-only colors, labels, and ACTIVE styling while preserving DUAL browser-scoped selections for the next DUAL visit.
- While normal HUB supplies an explicit display-active FP, all other idle FP markers use one neutral dim color rather than their Unit orange/cream color. The active point keeps its Unit color and label; hover/selection may temporarily restore visible interaction emphasis. This rule does not change DUAL green/cyan overrides.
- In HUB and DUAL Chart previews, an ACTIVE FP crosshair shows its active context's firing-unit name at the upper right; DUAL uses the side-selected Unit rather than the FP record's legacy `firingUnitId`. Inactive FP labels and the upper-left FP index stay unchanged. This is a label only, not a FP-to-target connector.
- DUAL stores LEFT/RIGHT `{unitId, firingPointId}` selections in browser localStorage scoped to scenario and user, with memory-only behavior when no user ID exists. Validate Unit and FP existence independently on restore and data refresh; do not clear a valid pair because legacy FP ownership differs or because both sides use the same Unit/FP. Changing Unit does not auto-select its global active or first FP; Chart FP selection and row `ACTIVE` change only that side's FP.
- DUAL side selection independence is currently runtime/browser context only. Persisted Mission Firing Point Setup identity remains `missionId + firingPointId`; selecting the same Mission+FP on both sides does not yet create workspace-isolated setup records and must not be represented as independent persisted results.
- DUAL FP and CFF/TGT list rows and Primary/Safety-T placeholders fill their card bodies. Do not render an extra side-context footer row after Safety-T.
- DUAL `Firing Sheet` opens the selected side's mission and FP pair, not the page-global active mission's sheet; if that pair has no sheet, show an empty worksheet state rather than falling back to another FP. When saved sheet cells exist, render those cells without overlaying correction rows from the page-global mission.
- DUAL `FIRING POINT` header actions `+FP` and `Hip Shoot` receive the side's selected unit and charge as initial context. Saving a point refreshes the list but never changes the DUAL side's selected firing point automatically.
- DUAL Primary Computation controls remain available without an internal scrollbar; use compact single-line controls and stack the panel at narrow breakpoints rather than clipping fields.
- Keep `Initial Data` and `Firing Sheet` reachable in the DUAL Primary Computation footer; compact selector layout must not hide workflow actions.
- DUAL side panels follow `FIRING UNIT → FIRING POINT → CFF/TGT LIST → PRIMARY COMPUTATION → SAFETY-T`; the shared Chart remains the center section in the 30/40/30 wide layout.
- In the DUAL side layout, `FIRING UNIT` is an unframed selector only, directly above the Firing Point panel; allow the same Unit on both sides and keep the `+FP`/`Hip Shoot` actions.
- Remove the Chart LEFT/RIGHT focus toggle. The last side the operator interacts with controls Chart clicks and Conduct Safety Area context; initialize to LEFT and show a non-interactive `INPUT · LEFT/RIGHT` indicator.
- DUAL Primary Computation hides duplicate captions above selectors while keeping the selected option visible in the control; allocate less vertical space to this control row without reducing touch-target size.
- DUAL Safety-T presents point name, grid, Alt, CHG, and AOL on one line. Size its blocks to measured content and scale the whole diagram to fit, without ellipses or an internal horizontal scroll; keep both limit values visible.
- In DUAL the shared Chart shows both selected side firing points simultaneously, colored green for LEFT and cyan for RIGHT; target markers remain one shared color, and unselected firing points retain normal colors.
- DUAL Safety-T puts that side's firing-point name, grid, altitude, CHG, and AOL in its panel header. The diagram and `LEFT LIMIT / RIGHT LIMIT` footer remain visible in the same panel without internal scrolling.
- Hide the `ONLINE / MET / NO MET` status footer only while DUAL is active; HUB and CLASSIC retain the existing status footer.
- The shared DUAL Chart shows both selected side firing points at once (LEFT green, RIGHT cyan); all targets use the same target color. Other firing points keep their normal colors.
- Hide the global `ONLINE / MET / NO MET` status footer only in DUAL; HUB and CLASSIC retain it.
- HUB panel เดียวกันต้องมี toggle `CFF LIST / TGT LIST`: `CFF LIST` คือ inbox/source list ของ CFF requests ทั้งหมด, `TGT LIST` คือ CFF targets ที่ผูก Fire Order กับ Active FP แล้วรวม manual target positions ที่ plot จาก Chart Preview (`scenario.positions`, `type=TARGET`) แบบ compact; manual target visibility persist ด้วย `Position.visible`
- HUB `TGT LIST` row ใช้ single-line compact เมื่อพื้นที่พอ; Desktop เมาส์ใช้ action 28px และจัดข้อมูลสองบรรทัดในรายการแคบ ส่วนจอสัมผัสใช้ action อย่างน้อย 44px และแยกแถว action เมื่อพื้นที่ไม่พอ โดยแสดงเฉพาะ `ชื่อ/หมายเลขเป้าหมาย`, `พิกัด`, `ความสูง`, และ action ที่ใช้ได้; ห้ามแสดง DTG, FP status, WO, METHOD หรือ linked status ใน row นี้
- CFF row คงปุ่มซ่อน/แสดงและลบ; manual target position row คงการเลือก/highlight ปุ่มซ่อน/แสดง และปุ่มลบ position record เดิม
- HUB แสดง `TARGET & CFF SUMMARY` ใน Panel เดิมตาม CFF ที่เลือก โดยไม่มีปุ่มรายละเอียดในแถว CFF/TGT; โหมดแก้ไขใน Panel ต้องผูกกับ CFF เดียวกับร่าง และมีการยืนยันก่อนทิ้งร่างเมื่อเปลี่ยนรายการ
- ปุ่มลบของ CFF record ใน HUB `TGT LIST` ต้อง reuse CFF delete cleanup เดิมของ mission นั้น; ปุ่มลบของ manual target position ต้องลบ `scenario.positions` record เดิมผ่าน existing position endpoint ไม่ใช่ลบเฉพาะแถว UI; hidden manual target ต้องยังอยู่ใน `TGT LIST` เพื่อเปิดกลับได้
- เมื่อมี Active FP และเลือก manual target position จาก HUB `TGT LIST` หรือ Chart Preview ให้ panel กลางแสดง `CHART DATA` read-only แทน `PRIMARY COMPUTATION` โดยแสดงเฉพาะ `CHART RANGE`, `DIRECTION`, `DEFLECTION` จาก Active FP ไป target; ห้ามสร้าง CFF/FireMission, ห้ามผูก `MissionFiringPointSetup`, และห้ามเปลี่ยน active mission/computation
- HUB `Target List` เป็น read-only modal ที่ derive จาก `missions`/`cff` เดิมเท่านั้น ห้ามเพิ่ม backend schema/API ใน v1; แสดงทุก CFF แยก row แม้ target number ซ้ำ และ sort ตาม DTG/createdAt ล่าสุดอยู่บน
- HUB `Target List` label ต้องใช้ `mission.targetNumber || mission.cff.targetNumber || missionDisplayName(mission)`; FP/link display ต้องอ่านจาก `scenario.missionFiringPointSetups` ของ mission นั้น และต้องไม่สรุปว่า target มีเจ้าของ FP เดียวเมื่อมีหลาย setup
- การเลือก row ใน HUB `Target List` อัปเดต active mission เพื่อ sync กับ CFF LIST/preview แต่ modal ต้องไม่ปิด และ detail panel เป็น read-only summary ไม่มี edit/save/delete
- ปุ่ม `หมายเลข / ว.แล่น` ในหัว TARGET LIST เปิดรายงานอ่านอย่างเดียว แสดงหมายเลขเป้าหมาย / ที่ตั้งยิง / หน่วยที่จะยิง / ว.แล่น (วินาที) จากค่าที่บันทึกเดิม แยกแต่ละ mission-FP และคงเป้าหมายที่หมายเลขซ้ำ; ชื่อหน่วยอ้างอิง setup หรือเจ้าของที่ตั้งยิง พร้อมข้อมูล snapshot/หน่วยใน CFF เป็น fallback ที่ตรงบริบท ให้ snapshot ที่ออกแล้วมาก่อนข้อมูล draft ของ FP และไม่ใช้ค่า latest ของ mission แทน FP อื่น ค่าว่างรวมถึง manual target ที่ไม่มีค่าจะแสดง `—` ไม่มีการคำนวณใหม่ ปุ่มเลือกลงสเกล หรือการเปลี่ยน active mission ในรายงานนี้
- หลังส่ง `CALL FOR FIRE` สำเร็จจาก modal ต้องปิด modal กลับหน้าปกติและ refresh scenario แบบ silent; ถ้า submit fail ห้ามปิด confirmation modal อัตโนมัติ
- Firing Sheet / Worksheet behavior ต้องยึด root `firingsheet.md`; ammo identity/count ยังยึด root `Ammocount.md`
- Firing Sheet `Cell 6` ต้องใช้คำย่อ warning order แบบ canonical: `AF`, `FFE`, `SUP`, `IS`, `ISMK`, `FPF`
- เมื่อออก Fire Order ต้อง assign `targetNumber` ทันที: preserve `cff.targetNumber` ถ้า CFF ขอด้วยหมายเลขเป้าหมายเดิม; ถ้าไม่มีให้ใช้ `scenario.targetPrefix + scenario.missionCounter`, increment counter, และ persist ลง `mission.targetNumber` กับ `fireOrder.targetNumber`
- เมื่อ CFF ถูกส่งจากหมายเลขเป้าหมายเดิม (`cff.targetNumber`) การจบภารกิจต้อง preserve target number เดิมไว้ใน mission/Firing Sheet และห้ามออกหมายเลขเป้าหมายใหม่; ใช้ `DTG / หมู่วันเวลา` และ `CFF number` แยกภารกิจแทน
- Modal `บันทึกผลการยิง` ต้องคำนวณ `OT Factor (ฟตม.)` จากระยะ Observer-Target เป็นกิโลเมตรปัด 1 ตำแหน่ง เช่น 700 m = `0.7`; ผลการตรวจทางทิศต้องแก้กลับด้านและคูณ factor นี้ เช่น `ซ้าย 50` → `ขวา 35`
- M17 Adjust Firing Mode ใช้ root `m17adjustfiringmode.md`: backend เป็นเจ้าของ OT direction/range/Factor, correction normalization, signed plot offsets, และ `adjustmentTableRows[]` สำหรับ DF/QE; frontend ส่ง draft rows จาก M17 modal เพื่อ preview เท่านั้น
- AN/TPQ-36 Adjust Fire Mode ใช้ root `antpq36adjustfiringmode.md`: backend เป็นเจ้าของ burst-grid to target reverse correction โดยใช้ GTL, frontend ส่ง draft rows จาก TPQ modal เพื่อ preview เท่านั้น
- M17 Adjust ต้องแยกจาก Special Correction โดยเด็ดขาด; `MissionRound` เป็น persistence canonical สำหรับ saved adjustment rows และ draft preview ห้าม persist
- Modal `บันทึกผลการยิง` ของ CFF Summary ต้องคง legacy full modal; `FIRING CHART PREVIEW` แสดง toggle `Chart / M17` เฉพาะเมื่อ DDL `เลือกวิธีปรับการยิง` เลือก `M17 Adjust Fire`
- เมื่อ DDL `เลือกวิธีปรับการยิง` เลือก `AN/TPQ-36`, ปุ่ม `บันทึกผลการยิง` ต้องเปิด TPQ-only modal ให้กรอกพิกัดตำบลระเบิด `E/N` และ optional `ALT`; modal นี้ต้องไม่ reuse legacy `registrationMission` หรือ M17 modal state
- TPQ correction record ต้องคำนวณจาก `burst grid -> target grid` ใน GTL frame: burst ซ้าย GTL → `ขวา`, burst ขวา GTL → `ซ้าย`, burst เลย/หน้า target → `ลด`, burst สั้น/หลัง target → `เพิ่ม`; grid delta ใช้หน่วย repo × 10m และใช้ Round Half to Even เมื่อปัดค่า correction
- TPQ saved rows persist ผ่าน `MissionRound` เดิม โดยตั้ง `corrections.adjustSource = "AN_TPQ_36"` พร้อม `burstGrid`, optional `burstAltitude`, `gtlDirection`, และ `tpq36` metadata; ห้ามเพิ่ม schema/backend table ใหม่
- Chart Preview ใน TPQ mode ต้อง plot burst point จากพิกัดจริงและวาด relation line จาก target ไป burst; `ยิงซ้ำ` และ `จบภารกิจ` เป็น lifecycle rows จึงห้าม plot เป็น burst point
- Observer responsive `/observer` modal `บันทึกผลการยิง` เป็น field-use variant เฉพาะ Observer: Record rows เรียงแนวตั้งโดยนัดแรกอยู่บนสุด, แตะ row เพื่อโหลดค่าเข้า Input, ไม่มี action ในแต่ละ row, แสดง filled correction value เช่น `ซ้าย 20`, `เพิ่ม 100`, `สูงขึ้น 10`, และ footer locked มี `บันทึกผลการยิง`/`ลบ`/`END OF MISSION`; editor ใช้ read-only `ผลการแก้ นัดที่` ที่คำนวณ range ตามจำนวน `นัด`, `ประเภทการยิง` toggle, `นัด` stepper, `กส./ชนวน`, และ numeric correction controls `แก้ทางทิศ/ทางระยะ/สกต.`; ยังคง persist ผ่าน `MissionRound` payload เดิมและไม่เปลี่ยน Hub/Classic legacy modal
- `FIRING CHART PREVIEW` ใน `Chart` mode มี action header เฉพาะ `Full Screen` และใช้ preview pan/zoom/interaction เดิม; ไม่มี `Detail`, `Conduct Safety Area`, หรือ `บันทึกผลการยิง`
- `FIRING CHART PREVIEW` ต้องรองรับการเลือก plotted target entity แล้วมีปุ่ม `แก้ไข` และปุ่มลบใน overlay: สำหรับ CFF target ให้ edit CFF และลบจริงจาก DB ด้วย CFF delete cleanup เดิมของ mission นั้น; สำหรับ manual target position ที่มาจาก `scenario.positions` (`pos:*`, `type=TARGET`) ให้ edit/delete position เดิมพร้อม confirmation และเลือกจาก HUB `TGT LIST` เพื่อเปิด comment box ได้; ถ้า `Position.visible=false` ห้ามวาด/hit-test บน canvas แต่ยังเปิดกลับจาก `TGT LIST` ได้; ห้ามลบ non-target position (`GP`/`OP`/`KP`) และห้ามลบ FP/FU/Observer โดยตรงจาก chart preview
- `FIRING CHART PREVIEW` ต้อง derive FP origin ของ CFF target จาก issued Fire Order snapshot/setup ก่อน saved setup และต้องใช้ legacy `mission.computedData.config.firingPointId` เป็น fallback สุดท้ายเท่านั้น เพื่อให้ Chart Range/DF ใน preview ตรงกับ `PRIMARY COMPUTATION DETAIL` หลังออกคำสั่งยิงเริ่มแรก
- ปุ่ม `Full Screen` ของ Hub `FIRING CHART PREVIEW` ต้องเปิด chart fullscreen ด้วย locked preview frame เดียวกับ panel preview: grid เต็ม modal width/height, pan/zoom เหมือน preview, และไม่ fallback ไป normal chart fit
- `FIRING CHART PREVIEW` ใน `M17` mode เท่านั้นที่แสดง `บันทึกผลการยิง` และต้องเปิด M17-only modal 3 panel (ผลการแก้ / M17 / DF-QE table) โดยไม่ reuse `registrationMission`
- ใน Modal `บันทึกผลการยิง` ปุ่ม `จบภารกิจ` ต้องสร้างและบันทึก Record `จบภารกิจ` ทันที ไม่เพิ่มเป็น draft ที่ต้องกดบันทึกซ้ำ; แถวนั้นต้อง highlight สีแดงทั้งแถว, แสดงข้อความเฉพาะ column ประเภท / Cell 008, ช่องข้อมูลอื่นว่าง, และยังคงปุ่ม Action ตามเดิม
- M17-only modal Panel 1 ใช้ column 1 header `นัด`; body แสดงเลขนัดเป็นเลขวงกลม (`①`–`㊿`) และมี toggle `ยิงหาผล` ใน cell เดียวกันเพื่อ persist `corrections.fireType = "ยิงหาผล"` เมื่อบันทึกผ่าน `MissionRound`
- ปุ่ม `จบภารกิจ` ใน footer ของ M17 Panel 1 ใช้ canonical EOM: create/save ทันที, guard ไม่ให้ซ้ำ, set `corrections.fireType = "จบภารกิจ"`, `ammo.count = 0`, และ mission status `END_OF_MISSION`
- EOM storage canonical คือ `corrections.fireType = "จบภารกิจ"` และ mission status `END_OF_MISSION`; `จภ.` เป็น worksheet display-only และกฎนับ/จำหน่ายกระสุนต้องคงเดิม
- `ยิงซ้ำ` และ `จบภารกิจ` ใน M17 Adjust เป็น lifecycle rows ไม่ใช่ impact points จึงห้าม plot ลง M17 board
- ช่อง `ผลการแก้ > แก้ทางทิศ` ต้องมี toggle `ไม่แก้`; เมื่อเปิดไว้ต้องบันทึกเป็น explicit value `ไม่แก้` และห้าม auto-compute ทางทิศจากผลการตรวจจนกว่าผู้ใช้เปลี่ยนผลการตรวจทางทิศใหม่
- หลักการนับกระสุนและ ammo phase boundary ให้ยึด root `Ammocount.md`: `Shell + Fuze` เป็น identity key, จำนวนจริงคำนวณจาก Fire Order `UNIT TO FIRE` และจำนวน `rounds` โดยใช้ mapping กลาง `ร้อย.472 = 4 กระบอกหรือ firingUnit.gunCount`, `มว.1/มว.2/คู่ซ้าย/คู่กลาง/คู่ขวา = 2 กระบอก`, และ `#1` ถึง `#4` = `1 กระบอก`
- Firing Sheet normal record flow คูณ `unitToFireGunCount` เฉพาะ `ยิงซ้ำ`; M17 Panel 3 export มี M17-only overlay สำหรับ row `ยิงหาผล` ตาม root `m17adjustfiringmode.md` และ `firingsheet.md`
- ในแผ่นบันทึกการยิง Cell 120 (`ใช้กระสุน` ใน ยผ.) ต้องแสดงจำนวนกระสุนจริงทุกกรณีจากจำนวนที่แสดงใน `Cell 67` คูณ `unitToFireGunCount` เช่น `ร้อย.472 1 ROUND x 4 กระบอก = ④`; ห้ามขีดเส้นใต้ Cell 120 จาก mission status อย่างเดียว แต่ถ้าเป็น immediate `จภ.` ที่ไม่มี record row กระสุนก่อนหน้า ให้ Cell 120 แสดงรูปแบบ `④/รบ.ช.ไว` และขีดเส้นใต้ตาม `Ammocount.md`

## Primary Computation Correction State Rule
- `PRIMARY COMPUTATION` ต้อง restore ค่า Correction เฉพาะจาก setup ของคู่ `missionId + activeFiringPointId` หรือ issued Fire Order snapshot เท่านั้น
- `PRIMARY COMPUTATION` ช่อง `CHG` ต้อง default เป็นค่าว่างสำหรับ CFF/setup ใหม่ ห้าม auto-select charge ตัวแรก; เมื่อว่างต้อง glow/กระพริบสีเขียวเป็น required setup และปุ่ม `Fire Order` ต้อง disabled พร้อม guard ใน issue modal จนกว่าจะเลือก CHG จริง
- `CHG` ใน `PRIMARY COMPUTATION` และ detail ต้องแสดง option เป็นชื่อ canonical สั้นเท่านั้น เช่น `CHG 1` ถึง `CHG 7`; ห้ามแสดง weapon type หรือ label รวมใน control นี้ แต่ค่า `tableKey`/`charge` จริงต้องคงเดิม
- ค่า CHG ที่ออก Fire Order แล้วหรือมี saved setup/computedData เดิมสามารถ restore กลับมาได้ แต่ห้ามปล่อย CHG จาก CFF/FP อื่นค้างข้าม mission
- หลังผู้ใช้เลือก `CHG` แล้ว local selection ต้องไม่ถูก stale `activeSetup/computedData` หรือ scenario silent refresh เขียนทับกลับ จนกว่า context `missionId + activeFiringPointId + setup/fireOrder` จะเปลี่ยนจริงหรือ save setup สำเร็จ
- ถ้า Active FP ยังไม่มี setup/link ห้าม fallback ไปใช้ correction จาก FP อื่นหรือ `mission.computedData`; ให้ DDL Correction อยู่ที่ explicit option `ไม่ใช้ตัวแก้` ซึ่งเป็น valid state และแสดงสีเขียวได้
- หลังลบ correction หรือ cleanup setup แล้ว ต้องไม่ดึง stale correction id กลับมาใช้ หาก source record หายไปให้ clear กลับเป็น `ไม่ใช้ตัวแก้`
- หลังผู้ใช้เลือก DDL Correction แล้ว local selection ต้องไม่ถูก stale `activeSetup/computedData` หรือ scenario reload เขียนทับกลับไป default จนกว่า context `missionId + activeFiringPointId + setup/fireOrder` จะเปลี่ยนจริง
- Synthetic Correction mode (`Met To Target`, `Met + VE`) ต้องค้าง selection ไว้ระหว่าง pending/compute/reload และหลัง compute สำเร็จต้องกลับไปเลือก mode ที่เพิ่ง compute เสมอ
- ใน Hub `CORRECTION` panel เมื่อเลือก `Met To Target`, pending workflow ต้องเลือก saved Concurrent Met เป็น `POS CORR` และเลือก raw `Met Message` สำหรับ Subsequent; ห้ามคำนวณ Concurrent สดจาก `CONC MET` message ใน panel นี้ และการลบ Met To Target ต้องไม่ลบ POS CORR source
- CFF แบบ `Adjust Fire` สามารถพกค่า initial adjust-fire method ใน `cff.adjustFireMethod` ได้จากขั้นส่งคำขอยิง โดยใช้ชุดเดียวกับ `PRIMARY COMPUTATION`: `Precision Registration`, `M17 Adjust Fire`, `AN/TPQ-36`, และ `-`; ค่านี้เป็น seed เท่านั้นก่อนมี setup/fire order ของ Active FP
- สำหรับ CFF แบบ `Adjust Fire`, header ของ `PRIMARY COMPUTATION` ต้องมี DDL เลือกวิธีปรับการยิงโดยไม่ต้องแสดง visible caption `Registration Type`; placeholder คือ `เลือกวิธีปรับการยิง` และ option คือ `Precision Registration`, `M17 Adjust Fire`, `AN/TPQ-36`, และ `-`
- การเลือกวิธีปรับการยิงต้องบันทึก setup ทันทีและค่า setup ต้องชนะค่า seed จาก CFF: `Precision Registration` ตั้ง `isPrecisionRegistration = true` และแสดงปุ่ม `Lazy Z`; `M17 Adjust Fire` บันทึก `adjustFireMethod = "m17-adjust-fire"` โดยไม่แสดง `Lazy Z`; `AN/TPQ-36` บันทึก `adjustFireMethod = "an-tpq-36"`; `-` บันทึกว่าไม่มี workflow โดยต้อง clear precision flag
- Frontend recognition ของวิธีปรับการยิงต้องใช้ shared resolver ลำดับ source: active pair Fire Order → active pair setup → mission setup list → mission `fireOrder` → mission `computedData` → `cff.adjustFireMethod`; alias `AN/TPQ-36`, `AN_TPQ_36`, `AN-TPQ-36`, `antpq`, และ `tpq36` ต้อง resolve เป็น `an-tpq-36`; fallback จาก text field ไป TPQ ทำได้เฉพาะ `ADJUST FIRE` ที่พบ `AN/TPQ` หรือ `ANTPQ` ชัดเจน
- `AN/TPQ-36` ไม่ใช้ M17 direct CHT rule และไม่เกี่ยวกับ Special Correction; Primary firing data ยังคงใช้ Primary Computation path ปกติ
- ห้ามแสดง badge แยกสำหรับวิธีปรับการยิงที่เลือกแล้ว ให้ DDL เป็นตัวแสดงสถานะหลักเพียงจุดเดียว; หลังออก Fire Order หรือ `END_OF_MISSION` แล้ว DDL ต้องยังแสดงค่าที่เลือกแต่ disabled ห้ามแก้ไข และถ้าเป็น `Precision Registration` ต้องแสดงปุ่ม `Lazy Z` ข้าง `DETAIL` เสมอ
- เมื่อ DDL วิธีปรับการยิงเลือก `M17 Adjust Fire` เฉพาะใน `PRIMARY COMPUTATION` ให้ใช้ firing data จาก CHT โดยตรง: `DEFL ที่ใช้ยิง = CHT DF`, `QE = ELEV @ CHT RG`, ไม่ apply Primary Correction selector, ไม่ใช้ Drift/DFT และไม่ใช้ SI/SITE; ช่อง Drift/DFT และ SI/SITE ต้อง blank พร้อม black inactive shade
- กล่อง `Correction` และ output สำคัญใน `PRIMARY COMPUTATION` ต้อง glow ตาม state สีของ panel เดียวกัน เพื่อให้เห็นว่า firing data ชุดนั้นอยู่ใน state setup/linked/EOM เดียวกัน
- Glow state ของ `PRIMARY COMPUTATION` ต้องผูกกับ action จริงของ Fire Order: ไม่มี `fireOrder` = เขียว, มี `fireOrder` แล้วแต่ยังไม่ EOM = amber, และมี `fireOrder` พร้อม `END_OF_MISSION` = แดง; หลัง Cancel ที่ลบ `fireOrder` แล้วต้องกลับเขียวแม้ mission status เดิมยังเป็น `END_OF_MISSION`
- Footer action หลักของ `PRIMARY COMPUTATION` ต้องเป็นปุ่มสลับ `Fire Order / Cancel` ปุ่มเดียวตาม `activeMission.fireOrder`; ห้ามแสดงปุ่ม `Record of Fire` ใน footer นี้
- Fire Order Element 2 (`Adjusting Element`) ใช้เฉพาะ `ADJUST FIRE`; warning order อื่นต้องแสดง `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` เป็นเฉดเทาและไม่ส่งค่า default ไปเป็น adjusting data
- ข้อความ `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` ห้าม persist ลง Firing Sheet; สำหรับ non-adjust mission ให้ worksheet command line ใช้ Fire Order Elements 6-9 แทน Element 2
- Fire Order Element 2 `Rounds in adj` ต้องเป็น positive integer และ worksheet แสดงเป็นเลขวงกลม; `Fuze (adj)` ต้องจำกัด DDL เป็น `ช.ไว`, `ช.เวลา`, `ช.วีที` เหมือน Element 9
- สำหรับ `ADJUST FIRE`, Cell 77 ต้องแสดงคำสั่งยิงเริ่มแรกเป็น `Unit to Fire + Adjusting Element + circled adjustRounds + Projectile adj + Fuze adj` โดยไม่ใส่ `GFT`; Cell 120 นับ initial adjust shot จากกระบอกปรับ 1 กระบอก
- Fire Order Element 5 (`Special Instructions`) เป็น checkbox หลายรายการและต้อง persist เป็น canonical array; ค่าเก่า `WHEN READY` normalize เป็น `[]`
- เมื่อ Hub `Special Correction` toggle เป็น ON ตอนเปิด Fire Order ต้อง auto-select และ lock `ตัวแก้พิเศษ`; เมื่อ `PRIMARY COMPUTATION` ใช้ `curve === "1"` ต้อง auto-select และ lock `มุมยิงใหญ่`
- Hub `Special Correction` toggle ต้อง scope ด้วยคู่ `missionId + activeFiringPointId`; เมื่อเปลี่ยน CFF/TGT, เลือก manual target position, หรือไม่มี active CFF ต้อง reset เป็น OFF เว้นแต่ issued Fire Order snapshot ของคู่ปัจจุบันระบุ `specialCorrectionEnabled=true`; ห้าม carry state จาก CFF/TGT ก่อนหน้า
- Fire Order Element 5 รายการ `มุมภาค`, `ยิงกวาด`, `ยิงเป็นเขต`, `ยิงกวาดเป็นเขต` ต้องรับค่า integer `mils` ตอน issue; กลุ่ม `ยิงกวาด/ยิงเป็นเขต/ยิงกวาดเป็นเขต` เลือกได้ทีละหนึ่งรายการ
- Fire Order issue UI ต้องแสดง Elements 6, 7, 8, และ 9 เป็นคนละ line/control ตาม `FireOrder.md`; ห้ามรวมเป็น label เดียวแบบ `6-9 Fire for Effect`
- Fire Order Element 4 (`Distribution/Sheaf`) ในหน้า issue และ Fire Order SOP ต้องใช้ DDL ไทยเรียง `กรวยปกติ`, `กรวยปิด`, `กรวยเปิด`, `กรวยพิเศษ` โดย payload ยังเป็น canonical `PARALLEL`, `CONVERGED`, `OPEN`, `SPECIAL`
- Fire Order Element 8 (`LOT/CHARGE IN EFFECT`) ในหน้า issue และ Fire Order SOP ต้องแยกเป็น DDL `งวดงาน` (`งวดงาน ก/ข/ค`) และ `ส่วนบรรจุ` (`บจ. X`) แล้วรวมกลับเป็น `lotChgEffect` string เช่น `งวดงาน ก บจ. 4` เพื่อให้ issue snapshot, worksheet, และ legacy records อ่านต่อได้
- Fire Order Element 9 (`FUZE IN EFFECT`) ในหน้า issue และ Fire Order SOP ต้องจำกัด DDL ไว้ที่ `ช.ไว`, `ช.เวลา`, `ช.วีที` เท่านั้น โดย payload ยังเป็น canonical `QUICK`, `TIME`, `VT`
- `PRIMARY COMPUTATION` ต้อง apply correction ด้วย `RK/TK/DK` เสมอ ทั้ง Precision Registration, Met To Target, และ Met + VE; `TOT RG/TOT DF/TOT FZ` ห้ามถูกใช้เป็น firing output ใน Primary
- `TOT CORR` เป็นข้อมูล record สำหรับ use case อื่นเท่านั้น รอบนี้ห้ามแสดงใน Primary row หรือ Hub `CORRECTION` report แต่ห้ามลบ field `totalCorrections` / `metVeTotals` จาก payload
- Output chip ที่ต้องเน้นคือ `ENTRY RG`, direction correction, `DEFL ที่ใช้ยิง`, และ `QE`; direction correction ต้องอยู่ก่อน `DEFL ที่ใช้ยิง`
- Direction correction display ต้องแยกตาม path: ไม่มีตัวแก้ = `DFT` จาก firing table, มีตัวแก้ = `DFT+DK`; ห้ามใช้ `DR`/`TOT DF` เป็น Primary firing output
- เมื่อ `PRIMARY COMPUTATION` ใช้ `ช.เวลา` ต้องคำนวณหลักฐานยิงจริงด้วย `HOB CORR = 20 / CHT RG(km)`, `TOTAL SITE = SI + HOB CORR`, และ `QE = ELEV + TOTAL SITE`; ค่า `TI` ต้องมาจาก `TI @ ADJ ELEV` แล้ว apply `TK` เมื่อมี correction และช่อง `TI` ต้อง glow เพื่อบอกว่าถูกใช้ยิงจริง
- `PRIMARY COMPUTATION`, `PRIMARY COMPUTATION DETAIL`, และ `Firing Sheet` ต้องใช้ `issueSnapshot` ชุดเดียวกันเป็นแหล่งค่าหลักหลังออก/เตรียมออก Fire Order; Detail และ Worksheet ทำหน้าที่แสดง/จัดรูปแบบค่าจาก snapshot ก่อน แล้วค่อย fallback ไป compute logic เดิมเฉพาะ snapshot เก่าที่ยังไม่มี field นั้น
- ปุ่มเปิด detail ของ `PRIMARY COMPUTATION` ต้องใช้ label `INITIAL FIRE DATA` และวางในพื้นที่ว่างใต้แถว `RK/TK/DK` ของ correction selector ไม่ใช่ header `DETAIL`; คำว่า `Initial` ใช้เป็นคำนามกำกับชุดหลักฐานยิงเริ่มแรก ไม่ใช้ `Initiate`; หลังออก Fire Order หรือจบภารกิจแล้วปุ่มนี้ยังต้องเปิดดูได้แบบ read-only จาก issued snapshot
- Target gate ต้องมาก่อน CHG gate: ถ้าไม่มี active target/CFF ให้ `PRIMARY COMPUTATION` แสดงเฉพาะข้อความ `SELECT TARGET FOR FIRE MISSION PROCESSING` ทั้ง panel และห้ามแสดง controls/footer/chips
- Default CHG gate ของ `PRIMARY COMPUTATION` ก่อนเลือก `CHG`: enable เฉพาะ `Firing Unit` และ trigger `CHG`; glow เฉพาะ trigger `CHG` กับ `CHT RG/CHT RANGE`; controls อื่นต้อง disabled จนกว่าเลือก `CHG` แล้วจึงกลับไปใช้ enable/glow ปกติ
- Trigger `CHG` ต้องเป็น compact button ที่กดได้ทั้งกล่องและไม่มีสัญลักษณ์พิเศษ; ก่อนเลือก charge แสดง `CHG` / `Select`, หลังเลือกแล้วแสดง `CHG` / `CHG X`; เมื่อกดให้เปิด modal `Select Chart | Chart Range : <CHT RANGE>` และแต่ละ row แสดง single line `CHG X | Low Angle: Min Range - Max Range | High Angle: Min Range - Max Range` จาก Table F curve 0/1 โดยจัด `Low Angle`/`High Angle` ให้ตรงคอลัมน์กันทุก record
- ใน modal เลือก `CHG`, record ที่ `CHT RANGE` อยู่ในระยะยิงของ Low Angle หรือ High Angle ห้าม highlight ทั้ง record และห้ามเพิ่ม text/column ใหม่; ให้ขีด underline บาง ๆ ภายใน record นั้นพร้อม tooltip/aria ความหมาย `RG Matched`; label/value ของ angle ที่ match ใช้สีเขียวอ่อน; ค่า `Chart Range` ใน header ต้อง highlight สีเขียวเมื่อมี chart ที่ครอบระยะนั้น
- `CORRECTION` panel ต้องแสดง Snapshot Lazy Z อยู่บน correction report สำหรับ Met correction ที่มี saved record; `Met To Target` แสดง POS CORR และ `RK/TK/DK`, ส่วน `Met + VE` แสดง `RK/TK/DK`
- `CORRECTION DETAIL — MET TO TARGET` ต้องวาง toggle `CONC MET | SUBS MET` ไว้ฝั่งขวาบนของ modal header; `CONC MET` ใช้สี cyan/blue ของตัวเอง, `SUBS MET` ใช้สี lime/green ของตัวเอง และ active tab ต้อง highlight ด้วยสีของปุ่มนั้น

## Processing Link Action Placement Rule
- เมื่อ `PRIMARY COMPUTATION` พบว่า Active FP ไม่ตรงกับ setup/link ของ CFF ห้ามแสดง warning strip แทรกใน body ของ computation เพราะทำให้ผู้ใช้เข้าใจว่าเป็นส่วนหนึ่งของ firing data
- Action ที่ตัดหรือเปลี่ยน ownership ของ link เช่น `Unlink` และ `Reassign` ต้องอยู่ใน panel header ข้างปุ่ม `DETAIL`
- ห้ามวางปุ่ม destructive link cleanup ปนกับค่า computation หรือ correction selector เพราะผู้ใช้ต้องเห็นชัดว่าเป็นการจัดการ link ไม่ใช่การเลือกตัวแก้

## Cancel Fire Order Cleanup Rule
- การยกเลิก/ลบ Fire Order ต้อง cleanup เฉพาะ `CFF + Active FP` เท่านั้น ไม่ลบ link/setup ของ FP อื่น
- ลบได้เฉพาะ derived artifacts ของ workflow นั้น: Fire Mission Processing setup/link, worksheet, Met CONC, Met SUBS, Met + VE, และ Special Correction records/sheets รายกระบอกที่เป็นของ Active FP
- `MissionRound` ไม่มี `firingPointId` owner ใน schema ปัจจุบัน ดังนั้น Cancel Fire Order ลบ Record of Fire ได้เฉพาะเมื่อ Fire Order ที่ยกเลิกเป็น Fire Order สุดท้ายของ mission นั้น
- ถ้ายังมี Fire Order ของ FP อื่นเหลืออยู่ ต้องคง `MissionRound` ไว้และส่ง warning ว่าไม่ลบ Record of Fire เพราะ ownership ไม่ชัดระดับ FP
- response ต้องส่ง `deletedCounts`, deleted ids, skipped ids, orphan candidates, และ `warnings` เพื่อให้ UI รายงานสิ่งที่ลบ/ข้ามได้ชัดเจน
- ห้ามลบ `RegistrationCorrection` / Precision Registration record เด็ดขาด
- ห้ามลบ Met Message ต้นทางเด็ดขาด
- ถ้า Met/Special record ถูกใช้ร่วมกับ CFF/FP อื่น หรือ ownership ไม่ชัดเจน ให้ skip deletion และแจ้งเตือนผู้ใช้
- Records ใหม่ที่สร้างจาก Primary Met หรือ Special Correction ต้องบันทึก ownership metadata ที่ชี้ `missionId`, `firingPointId`, และ workflow เพื่อให้ cancel cleanup ตัดสินใจได้ถูกต้อง

## CFF Delete Cleanup Rule
- การลบ CFF จาก `CFF LIST`, `TGT LIST`, หรือ CFF target ใน `FIRING CHART PREVIEW` เป็น cleanup ระดับ CFF ทั้งหมด ไม่ใช่เฉพาะ Active FP
- ถ้า CFF นั้นเป็น source ของ Precision Registration ต้อง block การลบ CFF เพื่อป้องกัน cascade ลบ `RegistrationCorrection`
- เมื่อลบ CFF ได้ ให้ลบ CFF, Fire Order snapshot, computedData, rounds, firing sheets, และ Fire Mission Processing setup/link ทุก FP ของ CFF นั้น
- response ต้องส่ง `deletedCounts`, deleted ids, skipped ids, orphan candidates, และ `warnings`; ownerless/shared records ให้ report ไม่ใช่ลบเงียบ
- ลบ Met CONC, Met SUBS, Met + VE, และ Special Correction records/sheets เฉพาะ records ที่มี ownership ชัดว่าเป็นของ CFF นั้น และไม่ถูกใช้งานร่วม
- ห้ามลบ Met Message ต้นทาง, Precision Registration, firing points, firing units, observers, fire stations, safety blocks, หรือ `scenario.safetyConfig`
