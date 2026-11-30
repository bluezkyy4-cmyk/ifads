---
tags: [agentic, mirror, m17, adjust-fire, backend]
source: M17 Plotting Board
---

# M17 Adjust Firing Mode Rule (Mirror)

> **Root source-of-truth:** `m17adjustfiringmode.md` — page นี้ mirror + cross-link

## Trigger

อ่านไฟล์นี้ก่อนเมื่อ task แตะ HUB `M17 Adjust`, switch panel ของ `FIRING CHART PREVIEW`, Modal `บันทึกผลการยิง`, draft/saved adjustment rows, OT Factor, M17 impact preview, `ยิงซ้ำ`, `จบภารกิจ`, หรือ backend projection ของ `MissionRound`.

## Core Rules

- M17 Adjust แยกจาก Special Correction โดยเด็ดขาด; ห้ามใช้ state/sheet/ownership/toggle semantics ของ Special Correction เป็น workflow นี้
- Route `XO` เปิดแผ่นกรุย M17 แบบ read-only จาก CFF mission ที่เลือกได้แม้ CFF นั้นยังไม่มี Gunline command โดย render `GET /api/missions/:id/m17-adjust-firing` ตรง ๆ; การเลือก Gun# เป็น display context เท่านั้น ห้าม recompute projection, สร้าง draft row, mutate `MissionRound`, หรือเปลี่ยน mission state
- การเลือกเป้าหมายของ XO ใช้เลือก CFF mission ที่จะแสดง backend projection; ส่วนบรรจุที่เลือกใน footer ห้าม override ค่า `CHG` หรือหลักฐานยิงใด ๆ ที่ backend เป็นเจ้าของใน M17
- ใช้ doctrine จาก [[../M17 Plotting Board/ch02-operation|M17 Ch.2 Operation]] และ [[../M17 Plotting Board/ch-sheaf-aol|Sheaf Corrections & AOL]]
- Backend เป็นเจ้าของ calculation/normalization ของ M17 Adjust projection; frontend render response และส่ง draft rows เพื่อ preview เท่านั้น
- Backend เป็นเจ้าของ OTL/GTL frame projection และ center-distance checks; frontend ทำได้เฉพาะ switch frame, zoom, และ render response
- Backend เป็นเจ้าของ `adjustmentTableRows[]` สำหรับตาราง DF/QE ต่อแถว โดย CH RG/QE ใช้ center-based adjusted target geometry ของ row นั้น ส่วน DF ต้องสะสมจาก initial `CHT DF` + signed `Cell 003`
- Backend เป็นเจ้าของ `ตัวแก้ทิศ` / Cell 003 ใน Panel 3 ต่อ row โดยใช้ `(fixed 100/CHT RG * Cell 002) / 100`; `fixed 100/CHT RG` คือค่าเดียวกับ header หลักฐานยิงเริ่มแรก และ `Cell 002` คือ magnitude ของ center-to-current GTL ทิศใน row นั้น; ปัด Round Half to Even เป็น whole mil; display เป็น `ซ้าย N` หรือ `ขวา N`; เก็บ `signedValueMils` เพื่อสะสม DF โดย `ซ้าย/Left = +`, `ขวา/Right = -`
- Backend เป็นเจ้าของหลักฐานยิงเริ่มแรกใน header Panel 3 โดยคืน `CHG`, `CHT DF`, `100/CHT RG`, `CHT RG`, `ELEV`, `SI`, และ `QE` ใน `firingSolutionContext.initialEvidence`; frontend render เท่านั้น ห้ามคำนวณเอง
- เมื่อ HUB `PRIMARY COMPUTATION` เลือก DDL `M17 Adjust Fire` ให้ใช้ `DEFL ที่ใช้ยิง = CHT DF` และ `QE = ELEV @ CHT RG`; Drift/DFT และ SI/SITE ต้อง blank พร้อม black inactive shade และ rule นี้ไม่กระทบ Special Correction
- Grid coordinate ใน repo เป็นหน่วย 10 เมตรสำหรับ range math; OT/GTL range ต้องใช้ coordinate delta × 10m
- M17 Adjust board fix grid scale เป็น `1 SQ = 20m` เสมอ; ห้าม render toggle `5m/10m/20m`
- M17 Adjust board ห้าม render label `1 SQ = ... M` ด้านล่างในตัว board
- M17 Adjust zoom แยกจาก scale และใช้ wheel/scroll บน board โดยตรง; ห้าม render component ปุ่ม `+`, `-`, หรือ reset zoom แยก
- M17 Adjust board ต้อง draw rail ทั้ง OTL และ GTL จากขอบ disk ลงมาถึงหลัก `100m` พร้อมกัน โดย OTL สีเขียวและ GTL สีแดง; rail ต้องเป็นเส้น plain line segment ห้ามมีหัวลูกศรและห้ามมีจุด/marker ที่ปลายเส้น; rail ที่ไม่ใช่ active mode ต้องจางไว้เป็น reference เท่านั้น ส่วน rail ของ active mode ต้องสว่างกว่า; active mode ยังเป็นตัวกำหนดสี plotted adjustment points: OTL สีเขียว, GTL สีแดง; cue นี้เป็น frontend rendering เท่านั้น ห้ามเปลี่ยน backend projection/coordinates/persistence
- Header Strip ของทั้ง 3 panel ใน M17 record modal ต้องเป็น single-line และอยู่แนวเดียวกันบน fixed header row เสมอ; Header Strip ของ Panel 2 แสดงรายละเอียดตาม active frame เท่านั้น: โหมด OTL ใช้ `<TGT NUMBER> | OT RG | OT DIR` และโหมด GTL ใช้ `<TGT NUMBER> | CHT DF | CHT RG`; Panel 2/3 Header Strip ใช้ FDC Evidence Strip style: hard neon yellow lead block ชิดซ้าย (`<TGT NUMBER>` / `DF/QE`), metric ที่เหลือจัดกลางในพื้นที่ strip, muted labels, label-value pair แบบ single-line, value text โปร่งใสพร้อม underline rail ตามสี active, และ separator `|` แบบ muted; ห้าม render ค่าเหล่านี้เป็น meta strip ใน body/ใน board, stack label เหนือ value, หรือเป็น pale filled value chip
- ปุ่ม frame ของ M17 record modal ต้องอยู่ขอบล่างของ Panel 2 เป็น toggle 50/50 เต็มความกว้าง panel: `OTL` อยู่ซ้ายและใช้ palette เขียว OTL, `GTL` อยู่ขวาและใช้ palette แดง GTL; `OTL` เป็น default และถ้า `GTL` disabled ต้องยังมี warning affordance จาก backend
- Active-frame emphasis ใน M17 record modal ต้องอยู่ระดับ panel และรวม Header Strip ของ panel นั้นด้วย: โหมด `OTL` ให้ Panel 1 และ Panel 2 เรืองแสงเขียวชัดขึ้น; โหมด `GTL` ให้ Panel 2 และ Panel 3 เรืองแสงแดงชัดขึ้น; glow/background emphasis ต้องไม่ทำเป็น card ซ้อน
- Header Table Cell และเส้นตารางของ Panel 1 และ Panel 3 ต้องเปลี่ยนตามสี active-frame glow เพื่อให้ตัดกับ behavior ที่เลือกอยู่
- OT Factor และ correction ที่เป็น FDC rounding ใช้ [[rounding-rule|Round Half to Even]]
- saved rounds + draft rows ใช้ preview ได้ แต่ persistence ต้องผ่าน `MissionRound`; ห้ามเพิ่ม table เฉพาะ M17 และใช้ shared owner `firingPointId + firingUnitId`
- M17 projection/save ต้องส่งคู่ `firingPointId + firingUnitId` ที่เลือก และใช้เฉพาะ `MissionRound` ของ exact pair สำหรับ board, เลข record และ FIRE gate; คู่ใหม่เริ่ม record 1 ส่วนกลับคู่เดิม restore แถวเดิม
- `ยิงซ้ำ` และ `จบภารกิจ` เป็น lifecycle rows ไม่ใช่ impact points; ห้าม plot ลง M17
- M17 OTL plot offsets ต้องตาม correction command ตรง ๆ ในฐานะ row delta: `ซ้าย` plot ซ้ายของ OTL, `ขวา` plot ขวาของ OTL, `เพิ่ม` plot ไปข้างหน้าตาม OTL, และ `ลด` plot ย้อนแนว OTL
- M17 adjustment points เป็น center-based: plottable row ทุกแถว plot correction จาก target center โดยตรง; row ถัดไปไม่รับหรือสะสม offset จาก previous plotted point; `ยิงซ้ำ`, `จบภารกิจ`, และ non-plottable rows ไม่สร้าง point
- Plottable point ทุกจุดต้องมี transition metadata เป็น `CENTER -> current`; metadata นี้ใช้กับ hover comment บน M17 และต้องข้าม lifecycle/non-plottable rows
- ข้อมูลไม่ครบต้องคืน warnings; ห้ามเดา tactical geometry เงียบ ๆ
- Modal `บันทึกผลการยิง` ของ M17 Adjust แยกจาก CFF Summary modal เดิม และห้ามใช้ `registrationMission` เป็น owner ของ M17 modal
- M17 modal ต้องเป็น 3 panel บน single surface ต่อเนื่องด้วยสัดส่วน `30% / 30% / 40%`: Panel 1 correction-only input/list, Panel 2 M17 board/projection, และ Panel 3 firing solution table; Panel 1 ห้ามแสดง ammo/ผลตรวจ/CFF summary/full legacy table
- Panel 1 และ Panel 3 ต้อง render numbered-cell tables เป็น single surface โดยใช้ panel border/header เป็น table outer border; ห้ามมีกล่อง table frame ซ้อน
- Panel 1 และ Panel 3 rows ต้อง compact ลงประมาณ 30% จาก numbered table density เดิม แต่เลข cell และ controls ยังต้องอ่าน/กดได้
- Behavior edit/add ของ Panel 1 ต้องเป็น inline editor ตำแหน่ง fixed เสมอ: correction ทางทิศใช้ floating text toggle `ซ้าย/ขวา`, correction ทางระยะใช้ floating text toggle `เพิ่ม/ลด`, และตัวเลขอยู่ cell ตำแหน่งเดิมคู่กัน; ห้ามใช้ select/dropdown หรือ boxed side button ใน cell เหล่านี้ และต้อง reserve slot ปุ่ม action เพื่อให้เข้า edit mode แล้ว row height, column, หรือปุ่มไม่ขยับ
- ใน Panel 1 add/edit ถ้าเลือก side ทางทิศหรือทางระยะแล้วไม่ใส่ตัวเลข ให้ถือว่าเป็น `0`; frontend preview/save และ backend projection ต้อง normalize side-only correction เป็น `ซ้าย 0`, `ขวา 0`, `เพิ่ม 0`, หรือ `ลด 0` ห้ามตีเป็นข้อมูลหายหรือ fallback กลับไปค่า saved เดิม
- หลัง save row ใน Panel 1 ช่อง numeric input ต้องหายเป็น text-only value slot แต่ยังจอง geometry เดิมไว้เท่ากัน; body row ของ Panel 1 และ Panel 3 ต้องใช้ fixed row height เดียวกันเพื่อไม่ให้ saved/edit/draft ทำให้ table rhythm เปลี่ยน
- เมื่อ cursor hover record row ใดใน Panel 1 หรือ Panel 3 ต้อง highlight record เดียวกันทั้งสอง panel พร้อมกัน โดยแต่ละ panel ใช้สีของตัวเอง: Panel 1 ใช้ OTL green และ Panel 3 ใช้ GTL red; hover ห้ามเพิ่ม card ซ้อนหรือทำให้ row height เปลี่ยน
- Panel 3 DF/QE numbered table ต้องจบที่ Column 007 (`ELEV(QE)`); ห้าม render Column 008 / `WARN`; row warnings ยังเก็บเป็น hover/title metadata ได้โดยไม่เพิ่ม warning column ที่มองเห็น
- Panel 3 `DF` และ `ELEV(QE)` คือ firing evidence cells; ต้อง glow แบบ semantic ที่ header/data cells ของ `DF` และ vertical evidence โดยตรง ห้ามผูก behavior นี้กับเลข cell-counter แบบ hard-code เพราะจำนวน column อาจเปลี่ยน
- Header ของ Panel 1, Panel 2, และ Panel 3 ห้ามแสดง text label `PANEL 1` / `PANEL 2` / `PANEL 3`; ให้เหลือเฉพาะ label ใช้งานจริง เช่น `ผลการแก้`, `M17`, และ `DF / QE`
- Header Panel 3 และหลักฐานยิงเริ่มแรกต้องเป็น single-line surface เดียว คั่นรายการด้วย `|`; ห้ามทำ evidence card/container ซ้อนใน header; label และ value ต้องลอยบน header surface โดยตรง โดย value ใช้ neon yellow underline rail แทน filled backing
- Header Strip หลักฐานยิงเริ่มแรกของ Panel 3 แสดงเป็น `[DF/QE] | CHG [value] | CHT DF [value] | 100/RG [value] | CHT RG [value] | ELEV [value] | SI [value] | QE [value]`; ห้ามแสดงคำยาว `หลักฐานยิงเริ่มแรก` ใน strip
- Header Strip Panel 3 มี toggle `ELEV / QE` ชิดขวา default = `ELEV`; toggle นี้เลือกค่าที่จะ export ลง Cell `ย` ใน Firing Sheet เท่านั้น และห้ามเปลี่ยน backend projection, plot state, หรือ `MissionRound`
- Panel 3 Cell 007 แสดง `ELEV(QE)` เป็น comparison cell แต่ data cell ให้เป็นตัวเลขล้วนรูปแบบ `<ELEV> (<QE>)` เช่น `722.6 (742.6)` โดยเน้นค่าที่ toggle เลือกให้เด่นกว่าอีกค่าแบบ single-surface ไม่เพิ่ม chip/card ซ้อน
- Header ของ M17 record modal ต้องเป็น opaque solid surface; ห้ามให้ grid background ของ modal ทะลุขึ้นมาบน header หรือหลักฐานยิงเริ่มแรก
- Typography ใน M17 record modal ต้องใช้ contrast-only; ห้ามใช้ text glow/text-shadow กับ modal title, header, table cells, cell numbers, buttons, board labels, hover comments, หรือ evidence values. Panel/background/border glow ยังใช้เป็น structural emphasis ได้ แต่ font ต้องอ่านจากสีและน้ำหนักตัวอักษรเท่านั้น
- saved/linked/draft M17 rows ห้ามแสดงคำว่า `LINK`, `LINKED`, `EDIT`, หรือ `DRAFT` ใน M17 record modal
- Column แรกของ Panel 1 ใช้ label `นัด` เท่านั้น; saved/draft rows แสดงเลขนัดเป็นเลขวงกลม (`①`–`㊿`) พร้อม toggle `ยิงหาผล` ตำแหน่ง fixed ใน cell เดียวกัน ห้ามแสดง `ที่มา`, `LINK`, หรือ `DRAFT`
- Toggle `ยิงหาผล` ใน Panel 1 เขียน `fireType = "ยิงหาผล"`; toggle off เขียน `fireType = "ปรับการยิง"`; saved row แก้ได้เฉพาะตอน edit mode และ draft row แก้ได้ทันที; row `ยิงหาผล` ยังเป็น plottable M17 correction row ถ้ามี correction data
- Footer ของ Panel 1 เป็นเจ้าของ action `จบภารกิจ` สำหรับ M17: save canonical `MissionRound` ที่มี `corrections.fireType = "จบภารกิจ"` และ `ammo.count = 0`, set mission status `END_OF_MISSION`, guard ไม่ให้ซ้ำ, และห้ามสร้าง M17 plot point
- Panel 1 ยังแสดง/input correction-command frame เดิมตาม OTL แต่ Panel 3 ต้องแสดง center → current plotted point correction ตาม GTL (`ซ้าย`/`ขวา`, `เพิ่ม`/`ลด`) เพราะ GTL คือแนวยิงจริง; direction label มาจาก GTL projection ของ correction นั้น ไม่ใช่การ copy label จาก Panel 1

## Backend Contract

- Service owner: `backend/src/services/m17AdjustFiring.js`
- `GET /api/missions/:id/m17-adjust-firing` คืน saved canonical projection
- `POST /api/missions/:id/m17-adjust-firing/preview` รับ `draftRows` แล้วคืน projection shape เดียวกันโดยไม่ persist
- ใช้ socket events เดิม `round:added`, `round:updated`, `round:deleted`, `mission:status`
- Normalize `MissionRound.corrections/ammo`, resolve mission/observer/target/active FP, compute OT DIR/RG/Factor, compute GTL when active FP grid exists, derive center-based signed plot offsets in OTL/GTL frames, and return per-point center checks
- Extend response ด้วย `adjustmentTableRows[]`: source/status, GTL direction/range correction, adjusted chart range, DF, QE, row warnings
- `firingSolutionContext.initialChartRange` ต้องคืน fixed initial CHT RG เพื่อแสดงข้าง Panel 3 `DF / QE`
- `firingSolutionContext.initialEvidence` ต้องคืน `{ chargeDisplay, chartDeflectionMils, chartDeflectionDisplay, hundredOverChtRgMils, hundredOverChtRgDisplay, chartRangeMeters, chartRangeDisplay, elevationMils, elevationDisplay, siteMils, siteDisplay, qeMils, qeDisplay, warnings }` สำหรับ header หลักฐานยิงเริ่มแรกของ Panel 3
- `adjustmentTableRows[].correction.gtl.directionFactor` ต้องคืน `{ valueMils, magnitudeMils, signedValueMils, display, side, semantic, code, formula, initialChartRangeMeters, chartRangeMeters, cell002Meters, cell002Side, baseValueMilsPer100m, roundingStepMils }` สำหรับคอลัมน์ `ตัวแก้ทิศ` ใน Panel 3
- plottable rows/points ต้องมี transition metadata พร้อม `CENTER -> current` labels สำหรับ M17 hover comment
- CH RG/QE ต้องใช้ `computedData.weaponType`, `computedData.charge`, `computedData.curve`, center-based adjusted target geometry, active FP grid และ Table F/G ที่ match; ถ้าข้อมูลไม่ครบให้คืน `—` + warning
- Panel 3 DF ห้าม recompute จาก adjusted target geometry; ใช้ initial evidence `CHT DF` เป็นฐาน แล้วสะสม `DF_n = normalize(DF_(n-1) + signed Cell 003_n)` และคืน `firingSolution.deflectionSource = "M17_ACCUMULATED_CHT_DF_PLUS_CELL003"`
- Panel 3 GTL correction display ต้อง reproject center-based OTL correction เข้า GTL ด้วย backend frame math; `ลด` ต้องมี Drop/D semantics ใน backend metadata; ถ้า GTL unavailable ให้คืน `—` + row warning และห้าม frontend เดาเอง
- Panel 3 `ตัวแก้ทิศ`, accumulated DF, และ header Panel 3 ต้อง render backend fields เท่านั้น; ห้าม frontend คำนวณ evidence, สูตร, fixed `100/CHT RG`, Cell 003 side/sign, หรือ DF accumulation เอง

## Frontend Contract

- HUB `M17 Adjust` เรียก backend projection แทนคำนวณเอง
- CFF Summary `บันทึกผลการยิง` ใช้ legacy full modal เหมือนเดิม
- Header `FIRING CHART PREVIEW` ใน M17 mode เปิด M17-only modal 3 panel
- M17 modal ส่ง manual draft correction rows เข้า preview endpoint ระหว่างกรอกเพื่อ update Panel 2/3 สด
- Saved/draft ใช้ response shape เดียวกัน
- M17 Adjust panel เปิด frame buttons `OTL`/`GTL` ได้ โดย `OTL` default และ `GTL` ต้อง disabled/warn เมื่อ active FP geometry ไม่ครบ
- Hover plotted M17 adjustment point ต้องลากเส้นมุมฉาก Center → Current, วาง comment box ไม่ให้บัง plotted point หรือ transition line segments, และแสดง single-line transition comment ตาม active mode เท่านั้น เช่น `CENTER -> 3 | OTL: ซ้าย 20 | ลด 100` หรือ `CENTER -> 3 | GTL: ซ้าย 35 | ลด 96`; hover comment ใช้แค่ `เพิ่ม`/`ลด` ไม่เติม `A`/`D`
- Hover comment ต้องแสดงเฉพาะ mode ที่เปิดอยู่ (`OTL` หรือ `GTL`); ห้ามแสดงค่า OTL และ GTL พร้อมกันใน hover comment เดียว
- M17 Adjust component แยกจาก Special Correction; shared low-level board ใช้ได้ถ้า workflow state แยก
- Header ของ `FIRING CHART PREVIEW` ใช้ปุ่ม switch Chart/M17 และปุ่มเปิด Modal ได้ แต่การ switch view ห้าม mutate mission state
- Panel 3 ใน M17 record modal เปิดปุ่มลอย `แผ่นบันทึกการยิง` แบบเต็มความกว้าง panel ได้; ห้ามใส่ไว้ใน footer frame/grid ที่มีเส้นล้อมรอบ โดยปุ่มนี้ export `DF` และ vertical evidence ที่เลือกด้วย toggle (`ELEV` หรือ `QE`) ของทุก row ที่เห็นใน Panel 3 ไปลง record rows ของ Firing Sheet เดิม แล้วเปิด Firing Sheet modal เดิมซ้อนบน M17 record modal ที่ยัง mounted อยู่; เมื่อปิด Firing Sheet ต้องกลับมา M17 record modal state เดิม; ห้าม recompute M17 projection, mutate adjustment rows, save draft rows เป็น `MissionRound`, หรือสร้าง M17 sheet แยก
- Payload ของ M17 Panel 3 Firing Sheet export ต้องมี `fireType`, `ammo.count`, `shell`, `fuze`, และ `roundLabel` ต่อ row; เฉพาะ M17 overlay เท่านั้นที่ row `fireType = "ยิงหาผล"` นับ `ammo.count * unitToFireGunCount` ลง worksheet `จำหน่ายกระสุน`; row M17 อื่นใช้ `ammo.count` ตาม row และห้ามเปลี่ยน legacy CFF normal worksheet count behavior
- Saved CFF Summary rows เป็น linked canonical M17 rows; manual M17 rows เป็น draft จนกว่าจะ save ผ่าน `MissionRound`
- M17 correction ที่บันทึกด้วย `ammo.count=N` คงเป็นหนึ่ง `MissionRound`/Firing Sheet row พร้อม `shotSpan` เดียว; Gun READY/FIRE แยกทุก actual shot และผลการตรวจแยก observation-only ราย actual shot

## Doctrine References

- [[../M17 Plotting Board/ch02-operation|Ch.2 การใช้งาน M17]]
- [[../M17 Plotting Board/ch-sheaf-aol|Sheaf Corrections & AOL]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
- [[rounding-rule|Rounding Rule]]

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[correction-choice|Correction Choice Rule]]
- [[00-overview|Agentic — Standing Rules Overview]]
