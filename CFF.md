# CFF Session Log

## 2026-07-10 | fix | TPQ fire type toggle single-line
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ช่อง `ประเภท` ให้ segmented toggle กว้าง/สูงขึ้น
- เพิ่ม width column `ประเภท` ใน desktop table และบังคับ label ปุ่ม `ปรับการยิง / ยิงหาผล / ยิงซ้ำ / จบภารกิจ` ไม่ตัดขึ้นบรรทัดใหม่
- ปรับ mobile Block 2 upper line ให้พื้นที่ `ประเภท` กว้างขึ้น และเพิ่มความสูงปุ่มเพื่อให้อ่านเป็น single line
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | fix | CALL FOR FIRE Transmission 1 desktop/mobile breakpoint
- ปรับ CSS ของ Modal `CALL FOR FIRE` Transmission 1 ให้โหมดปกติยังเป็น grid แถวเดียว: `ปลายทาง / FDC | DE / Observer | Warning Order | ประเภทการปรับการยิง | หน่วยยิง`
- แก้ mobile browser ให้แตกเป็น field ละ 1 row เฉพาะหน้าจอไม่เกิน `640px` ด้วย `flex-column` เพื่อกัน grid column เดิมชนะ cascade
- ถอด rule เดิมที่บังคับ stack ตั้งแต่ `860/1024px` เพื่อไม่ให้ window/tablet โหมดปกติถูกเรียงลงมาเอง
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | change | TPQ coordinate-only record input
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้ column `พิกัดตำบลระเบิด` เหลือชื่อ `พิกัด`
- เปลี่ยนช่องพิกัดใน desktop/mobile เป็น 2 ช่อง `E | N` วางข้างกัน และเอา `ALT` ออกจาก UI
- Saved/draft record display แสดงเฉพาะ `E N`; backend projection/save payload ยังใช้ logic เดิมและ preserve `burstAltitude` เดิมถ้ามี
- ปรับ rule doc `antpq36adjustfiringmode.md` และ mirror ให้ระบุว่า compact TPQ modal ไม่แสดง `ALT` หรือผลการแก้ `ทางทิศ / ทางระยะ / สกต.`
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | fix | CFF mobile Transmission 1 stack
- แก้ Modal `CALL FOR FIRE` ใน mobile browser ให้ Transmission 1 แตกเป็น field ละ 1 row จริง ไม่ค้างเป็นแถวเดียวจาก `grid-cols-5/grid-cols-4`
- เอา hard-coded grid column utility ออกจาก `CFFForm.jsx` แล้วให้ CSS เป็นตัวคุม desktop 4/5 columns และ mobile/touch device เป็น 1 column
- เพิ่ม breakpoint สำหรับหน้าจอไม่เกิน 1024px และ touch device เพื่อครอบคลุม mobile browser/landscape
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | change | TPQ mobile compact record modal
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` เฉพาะ mobile browser ให้แสดงเป็น 2 block: `Block 1 Record` และ `Block 2 Input`
- เพิ่ม mobile record list แบบ compact ที่กดเลือก record ได้ และซ่อน desktop table บนหน้าจอไม่เกิน 640px
- เพิ่ม mobile input block: upper line เป็น `ประเภท` + `จำนวนนัด` stepper, lower line เป็น input `E/N/ALT`, upper footer มีปุ่ม `แก้ไข`, `บันทึก`, `ยกเลิก`
- เพิ่ม footer mobile ปุ่มเต็มกว้าง `บันทึกผลการยิง`; desktop/tablet table เดิมไม่เปลี่ยน
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | change | CFF Transmission 1 single-row fields
- ปรับ Modal `CALL FOR FIRE` ใน Transmission 1 ให้ `ปลายทาง / FDC`, `DE / Observer`, `Warning Order`, `ประเภทการปรับการยิง`, และ `หน่วยยิง` เรียงอยู่บรรทัดเดียวกันเมื่อเป็น `ADJUST FIRE`
- แยก `ประเภทการปรับการยิง` ออกจาก wrapper เดิมของ `Warning Order` เพื่อไม่ให้ span 2 column และไม่ดัน `หน่วยยิง` ลงบรรทัดใหม่
- เพิ่ม CSS grid 5 column เฉพาะ `ADJUST FIRE`; mobile breakpoint ยัง stack เป็น 1 column เพื่อกันล้น
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-02 | change | TPQ record table shots count and stable preview
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้ table เป็น 5 column: `นัด | ประเภท | พิกัดตำบลระเบิด | นัดที่จะยิง | ปุ่มจัดการ`
- เพิ่มช่อง `นัดที่จะยิง` โดยใช้ field เดิม `shotsCount` และ persist เป็น `ammo.count`; `จบภารกิจ` แสดงช่องว่างและบันทึก count เป็น `0`
- ปรับ TPQ draft row แรกให้เริ่ม `นัด = 2` และ fallback label จาก backend projection เป็น index+2 เมื่อไม่มี roundLabel เดิม
- ลดอาการกระพริบตอนแก้ไข/เพิ่ม record โดยซ่อน loading status ระหว่าง preview recalculation เมื่อ table มี row แสดงอยู่แล้ว
- ตรวจผ่าน `node --check backend/src/services/tpq36AdjustFiring.js` และ `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-02 | change | CFF Warning Order + Adjust Method Layout
- ปรับ Modal `CALL FOR FIRE` เฉพาะ `ADJUST FIRE` ให้ DDL `ประเภทการปรับการยิง` ย้ายมาอยู่ข้าง `Warning Order` ใน Transmission 1 แทน block แยกด้านล่าง
- คง field/payload เดิม `cff.adjustFireMethod`, option เดิม, และ behavior seed `PRIMARY COMPUTATION` เดิมทั้งหมด
- เพิ่ม responsive layout: desktop/window browser แสดง `Warning Order | ประเภทการปรับการยิง` ใน row เดียวกัน ส่วน mobile browser stack เป็น 1 column เพื่อกัน overflow
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-02 | change | TPQ record display single line
- ปรับ saved record display ใน Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้เป็น single-line flat row
- เอา card/tint แยก record ออกจาก display row; ใช้เส้นตารางต่อเนื่องและ ellipsis เมื่อข้อมูลยาว
- ปรับปุ่มใน cell `Action` ให้เรียงเป็น row เดียวแบบ `inline-flex nowrap`
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | change | TPQ record modal compact table
- ตัด summary block ใน Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ออก ได้แก่ `CFF TGT`, `FP`, `GTL`, `RG`, helper text และปุ่มเพิ่มบรรทัดบน panel
- ปรับตาราง TPQ เหลือ column หลัก `นัด`, `TYPE`, `พิกัดตำบลระเบิด`, `Action`; ย้าย `ALT` เข้า cell พิกัด และซ่อน column correction จาก table
- เพิ่ม action ครบ `แก้ไข`, `บันทึก`, `ลบ` ใน cell `Action`; saved row สามารถเปิดแก้ไขแล้วบันทึกทับผ่าน `PUT /missions/rounds/:roundId`
- จัด cell, input, segmented fire type, และ action buttons ให้อยู่ middle/center
- อัปเดต `antpq36adjustfiringmode.md` และ `TC/wiki/Agentic/antpq36adjustfiringmode.md` ให้ไม่บังคับแสดง summary block ใน TPQ record surface
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | change | AN/TPQ-36 fire type controls
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้ TYPE เป็นปุ่ม segmented ครบ `ปรับการยิง`, `ยิงหาผล`, `ยิงซ้ำ`, `จบภารกิจ`
- กำหนด `ยิงหาผล` ให้เป็น row ที่กรอกพิกัดตำบลระเบิด `E/N/ALT`, คำนวณ correction กลับเข้าพิกัด target แรกของ CFF, และ plot burst ได้เหมือน `ปรับการยิง`
- คง `ยิงซ้ำ` และ `จบภารกิจ` เป็น lifecycle row ไม่ต้องกรอกพิกัดและไม่ plot burst; save `จบภารกิจ` จาก row จะ set mission status เป็น `END_OF_MISSION`
- Header TPQ modal แสดง `CFF TGT` เพื่อชี้พิกัด target แรกที่ใช้เป็น reference
- อัปเดต `antpq36adjustfiringmode.md` และ `TC/wiki/Agentic/antpq36adjustfiringmode.md`
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | change | CFF ประเภทการปรับการยิงเป็น DDL
- เปลี่ยน `ประเภทการปรับการยิง` ใน `CALL FOR FIRE` เฉพาะ `ADJUST FIRE` จาก segmented toggle เป็น DDL `<select>`
- คง option เดิม `Precision Registration`, `M17 Adjust Fire`, `AN/TPQ-36`, และ `-` พร้อม field เดิม `cff.adjustFireMethod`
- คง preview/confirm และ Primary Computation seed behavior เดิม ไม่เปลี่ยน backend/schema/API
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | change | CFF ส่งคำขอยิงเลือกประเภทการปรับการยิง
- เพิ่ม DDL `ประเภทการปรับการยิง` ใน `CALL FOR FIRE` เฉพาะ `ADJUST FIRE` โดยใช้ option ชุดเดียวกับ `PRIMARY COMPUTATION`: `Precision Registration`, `M17 Adjust Fire`, `AN/TPQ-36`, และ `-`
- ส่งค่าไปกับ CFF ผ่าน `cff.adjustFireMethod` และแสดงใน preview/confirm modal ของ CFF
- ปรับ Hub `PRIMARY COMPUTATION` ให้ seed ค่า workflow จาก `activeMission.cff.adjustFireMethod` เฉพาะก่อนมี setup/fire order ของ Active FP โดย setup และ issued snapshot ยังชนะค่า CFF ตาม rule เดิม
- อัปเดต `FireMissionProcessing.md` และ `TC/wiki/Agentic/fire-mission-processing.md` ให้บันทึกว่า CFF พกค่า initial adjust-fire method ได้แต่ไม่ใช่ source-of-truth หลัง FDO ทำ Primary Computation
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-30 | fix | CFF LIST คงคำขอยิงหลัง Issue Fire Order
- ปรับ Hub `CFF LIST` ให้แสดงทุก CFF request จาก inbox/source list ตลอดเวลา ไม่ filter ออกจาก list หลังออก `Fire Order`
- คง Hub `TGT LIST` เป็นรายการ target/fire order ที่ผูกกับ Active FP แล้ว โดยใช้ `MissionFiringPointSetup.controls.issuedFireOrder` แยกตามคู่ `missionId + firingPointId`
- เลิกใช้ pending queue สำหรับ `CFF LIST`; CFF เดียวกันจึงยังอยู่ใน `CFF LIST` เพื่อให้ FP อื่นเลือกไปออก Fire Order ได้
- อัปเดต `FireMissionProcessing.md` และ `TC/wiki/Agentic/fire-mission-processing.md` ให้ตรงกับ rule ล่าสุด
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-30 | change | สลับนิยาม CFF LIST / TGT LIST ตาม Fire Mission Flow
- ปรับ Hub `CFF LIST` ให้เป็น pending Call For Fire queue ของ Active FP โดยแสดง CFF ที่ยังไม่มี `issuedFireOrder` สำหรับคู่ `missionId + activeFiringPointId`
- ปรับ Hub `TGT LIST` ให้เป็น target/fire order ที่ผูกกับ Active FP แล้ว และยังรวม manual target positions จาก Chart Preview
- คง rule ว่า CFF เดียวกันสามารถอยู่ใน `TGT LIST` ของ FP หนึ่ง แต่ยังอยู่ใน `CFF LIST` ของ FP อื่นได้ เพราะแยกด้วย `MissionFiringPointSetup`
- อัปเดต `FireMissionProcessing.md` และ `TC/wiki/Agentic/fire-mission-processing.md` ให้ตรงกับนิยามใหม่
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-23 | change | CFF LIST WO/METHOD spacing
- ปรับ layout `CFF LIST` ใน Hub ให้ลดพื้นที่ Target Number column ลงเล็กน้อย และเพิ่มพื้นที่ให้ `WO` / `METHOD`
- กำหนด `WO` ขั้นต่ำ 58px และ `METHOD` ขั้นต่ำ 62px เพื่อให้ค่าอย่าง `ISMK`, `FPF`, `SHFT` อ่านครบก่อน ellipsis
- คง order เดิม `TGT Number | Observer Call Sign - ตำแหน่งย่อ | WO | METHOD` และไม่แตะ `TGT LIST`, sorting, visible toggle, delete button หรือ row click
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-17 | change | Adjust Fire burst toggle และ CAL icon
- ปรับ `ผลการตรวจ > สูงกระสุนแตก` ใน Modal `บันทึกผลการยิง` ให้ toggle แสดงคำเต็ม `แตกอากาศ / กระทบแตก` โดยยังเก็บค่า internal เป็น `อ/ท`
- เปลี่ยนปุ่ม `CAL` ในช่อง `ผลการตรวจ > ทางทิศ` เป็น icon link เพื่อสื่อการโยงผลตรวจไปผลแก้นัดถัดไป พร้อม tooltip/aria ภาษาไทย
- ย่อ header `ผลการแก้ > กระสุน` เป็น `กส.` เพื่อลดการล้นของตาราง โดยไม่เปลี่ยนค่ากระสุนใน cell
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-17 | change | Adjust Fire cell number toggle และ OT Factor manual lock
- เพิ่มปุ่ม `Cell No. ON/OFF` ใน header ของ Modal `บันทึกผลการยิง` โดย default เป็น OFF ทุกครั้งที่เปิดหรือเปลี่ยนภารกิจ
- ปรับตาราง `ผลการตรวจ` และ `ผลการแก้` ให้แสดงหมายเลขประจำ cell เฉพาะเมื่อเปิด toggle และลด padding กลับเมื่อปิดเพื่อไม่เหลือพื้นที่ว่าง
- เพิ่ม manual lock ให้ `OT Factor (ฟตม.)` เมื่อผู้ใช้แก้ค่าเอง ทำให้ค่า derived ไม่ auto ทับ และไม่ auto rewrite ค่า correction เดิม
- ปุ่ม `CAL` และ Modal `บันทึกหลักฐานกะกำหนด` ยังใช้ OT Factor ล่าสุดเมื่อผู้ใช้สั่งคำนวณเองเท่านั้น
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-14 | fix | ซ่อนแสดง Target เห็นผลทันที
- เพิ่ม helper `updateMissionCffLocal` ใน `ScenarioContext` เพื่อ update `mission.cff` ใน state เดิมแบบ preserve order
- ปรับปุ่มซ่อน/แสดงใน Hub ให้ update `targetVisible` ลง local missions ทันที ทำให้ `FiringChart` ซ่อน/แสดง marker โดยไม่ต้อง refresh
- ถ้า API fail จะ revert ทั้ง `visibilityOverrides` และ local `mission.cff.targetVisible`
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-14 | fix | TGT/CFF LIST ซ่อนแสดงไม่ resort
- เพิ่ม `skipSilentRefresh` ใน `frontend/src/utils/api.js` เพื่อให้ request visibility-only ไม่ trigger silent `loadScenario()`
- ปรับปุ่มซ่อน/แสดงใน Hub `TGT LIST/CFF LIST` ให้ส่ง `PUT /missions/:id/cff` พร้อม `skipSilentRefresh: true`
- ปรับ sort key ของ Hub mission queue ให้ใช้ `cff.dtg` และ fallback `createdAt` เท่านั้น ไม่ใช้ `updatedAt` เพื่อกัน row ขยับหลัง visibility update
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-14 | change | CFF/TGT LIST คลิกทั้ง record เพื่อเลือก
- ปรับ Hub `CFF LIST` และ `TGT LIST` ให้คลิกบริเวณใดก็ได้ของ record แล้วเลือก mission นั้น
- เปลี่ยน main content ใน row เป็น content block และให้ wrapper row รับ click/keyboard Enter/Space แทน
- ปุ่มซ่อน/แสดงและปุ่มลบยัง stop propagation เพื่อไม่เลือก record โดยไม่ตั้งใจ
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-14 | fix | CFF Summary cancel state สลับให้ถูก
- แก้ปุ่ม `ยกเลิก` ใน Hub `CFF Summary` ให้ state ปกติเป็นสีเทาและ disabled กดไม่ได้
- เมื่อกด `แก้ไข` แล้วปุ่ม `ยกเลิก` เปิดใช้งานและกลับไปใช้สีแดงเดิม
- ปรับ hover ให้ไม่ทำงานบนปุ่ม disabled
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-14 | fix | CFF Summary cancel idle สีเทา
- ปรับปุ่ม `ยกเลิก` ใน Hub `CFF Summary` ตอนยังไม่ได้กด `แก้ไข` ให้ใช้ state สีเทา
- หลังเข้า edit mode ปุ่ม `ยกเลิก` ยังใช้สีแดงเดิมเพื่อสื่อ action ยกเลิกการแก้ไข
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-14 | change | CFF Summary edit ใช้ layout เดิม
- ปรับ Hub `CFF Summary` ตอนกดแก้ไขให้แก้จาก layout 6-line เดิม ไม่กลับไปใช้ form/grid แยก
- `LOCATION METHOD` แสดงเป็น read-only ตาม CFF เดิมและไม่สามารถเปลี่ยน method ได้ แต่ field รายละเอียดของ method เดิมยังแก้ได้จาก line นั้น
- เปลี่ยน `WARNING ORDER` ใน Summary edit เป็น DDL จาก `WARNING_ORDERS`
- เพิ่ม edit control ให้ `METHOD OF FIRE` ใน state/save เพื่อให้ line 5 บันทึกทับกลับเข้า `cff` JSON ได้
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-11 | fix | Toggle ซ่อน/แสดง TGT LIST ไม่ sort ใหม่
- ปรับปุ่มซ่อน/แสดงใน Hub `TGT LIST/CFF LIST` ให้ update แบบ optimistic ในตำแหน่งแถวเดิม
- ตัด `loadScenario()` หลัง toggle visible เพื่อไม่ให้ list reload แล้ว sort ใหม่; ใช้ socket `cff:received` sync ข้อมูลกลับเข้ารายการเดิม
- เพิ่ม cleanup local visibility override เมื่อ mission state รับค่า targetVisible ใหม่แล้ว
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-11 | change | TGT LIST single-line target row
- ปรับ Hub `TGT LIST` ให้แต่ละ record เป็น single-line compact แสดงเฉพาะชื่อ/หมายเลขเป้าหมาย, พิกัด, ความสูง, ปุ่มซ่อน/แสดง และปุ่มลบ
- ตัดข้อมูลรองใน TGT row ออก ได้แก่ DTG, FP status, WO, METHOD และ linked status โดยไม่กระทบ `CFF LIST`
- เพิ่มปุ่ม visible ใน `TGT LIST` ให้ใช้ action ซ่อน/แสดง target marker เดิม
- อัปเดต `FireMissionProcessing.md` และ `TC/wiki/Agentic/fire-mission-processing.md`
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-10 | change | CFF/TGT แยก Fire Order ตาม Unit-FP
- ปรับ backend ให้ `PUT /missions/:id/fire-order` ออก Fire Order ซ้ำได้เมื่อเป็นคนละ Active FP และบันทึกคำสั่งยิงของแต่ละ FP ใน `MissionFiringPointSetup.controls.issuedFireOrder`
- ปรับ cancel Fire Order ให้ลบเฉพาะ setup/worksheet ของ FP ที่ระบุ และ preserve Fire Order ของ FP อื่นใน CFF เดียวกัน
- ปรับ Hub `CFF LIST` ให้ใช้ Fire Order ของ Active FP จาก setup เป็นหลัก และ `TGT LIST` แสดงสถานะ `LINKED ACTIVE FP` / `NEW FIRE ORDER`
- ปรับ Primary Computation ไม่ restore setup/Fire Order ของ FP อื่นเมื่อเลือก TGT ที่ยังไม่ผูก Active FP
- ปรับ Firing Sheet ให้ Cell 352 แสดง `Unit - FP` และเลือก/สร้าง worksheet ตาม firingPointId ของ Fire Order
- อัปเดต `FireMissionProcessing.md`, `TC/wiki/Agentic/fire-mission-processing.md`, `firingsheet.md`, `TC/wiki/Agentic/firing-sheet.md`, และ `TC/wiki/log.md`
- Build: รัน `cd frontend && npm run build` ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | Crosshair ทางระยะใช้ผลการแก้
- ปรับ Crosshair ใน Modal `บันทึกผลการยิง` ให้การ plot แกนทางระยะพิจารณาจาก `ผลการแก้ > แก้ทางระยะ` เท่านั้น
- ตัด fallback เดิมที่ใช้ `ผลการตรวจ > ทางระยะ` ไปวางจุดบน/ล่าง
- สำหรับ workflow ใหม่ `ผลการตรวจนัด n → ผลการแก้นัด n+1` จะใช้ผลการแก้ของนัดถัดไปเป็น source ของแกนทางระยะ
- ถ้าไม่มีผลการแก้ทางระยะจริง marker จะอยู่กึ่งกลางทางระยะ และ title แสดง `ทางระยะ -`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | FiringSheet ใช้เฉพาะผลการแก้
- ปรับ `ComputationPanel` ให้ Worksheet / Firing Sheet และ Record of Fire preview ใช้เฉพาะ round ที่เป็น `recordKind = correction` หรือ `combined`
- `recordKind = observation` หรือ `ผลการตรวจ-only` จะไม่สร้าง row ใน Firing Sheet แต่ยังคงอยู่ใน Modal `บันทึกผลการยิง`
- legacy round ที่ไม่มี `recordKind` ยังถือเป็น `combined` เพื่อไม่ให้ข้อมูลเก่าหาย
- ปรับ display ค่าแก้ที่ว่าง, `0`, หรือ `ไม่แก้` ให้แสดงเป็น `-`
- อัปเดต `firingsheet.md`, `TC/wiki/Agentic/firing-sheet.md`, และ `TC/wiki/log.md`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ปุ่มจัดการผลการตรวจแก้ไข Record ตัวเอง
- เพิ่ม state แยกสำหรับ saved row ฝั่ง `ผลการตรวจ` เพื่อให้ปุ่ม `จัดการ` เปิดแก้ไขเฉพาะ Record ของตัวเอง
- ปรับ saved row ในตาราง `ผลการตรวจ` ให้เริ่มเป็น read-only และปุ่มแสดง `✎`; เมื่อกดแล้ว cell ใน row นั้นแก้ไขได้และปุ่มเปลี่ยนเป็น `✓`
- เมื่อกด `✓` จะบันทึกทับผลการตรวจของ round เดิมผ่าน API เดิม โดยไม่สร้าง schema/backend ใหม่
- Draft row ฝั่ง `ผลการตรวจ` ยังใช้ปุ่ม `✓` บันทึกตาม flow เดิม
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ปรับ Column ผลการตรวจให้เท่ากัน
- ปรับตาราง `ผลการตรวจ` ใน Modal `บันทึกผลการยิง` ให้ Column `สูงกระสุนแตก / ทางระยะ / ทางทิศ` กว้างเท่ากัน
- คง Column `นัดที่` และ `จัดการ` ไว้ตามสัดส่วนเดิม
- เปลี่ยน colgroup จาก `10 / 22 / 22 / 34 / 12` เป็น `10 / 26 / 26 / 26 / 12`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | CAL ผลการตรวจไปผลการแก้นัดถัดไป
- ปรับปุ่ม `CAL` ใน Modal `บันทึกผลการยิง` จากเดิม `ผลการตรวจนัด n` ไปลง `ผลการแก้นัด n` เป็น `ผลการตรวจนัด n` ไปลง `ผลการแก้นัด n+1`
- ตัวอย่าง: `ผลการตรวจนัดที่ 1` จะคำนวณค่าแก้ทางทิศไปใส่ `ผลการแก้นัดที่ 2`
- ถ้ายังไม่มี Record `ผลการแก้` นัดถัดไป ปุ่ม `CAL` จะ disabled และไม่ auto-create row
- ปรับข้อความ title/toast ของ `CAL` ให้บอกว่าเป็นการแก้นัดถัดไป
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ปรับสัดส่วน Panel เป็น 25/45/30
- ปรับสัดส่วน Modal `บันทึกผลการยิง` เป็น `ผลการตรวจ / ผลการแก้ / Crosshair chart = 25 / 45 / 30`
- เปลี่ยน CSS `.adjust-fire-workspace` จาก `2fr / 5fr / 3fr` เป็น `25% / 45% / 30%`
- คง min width ของ Crosshair chart ไว้เพื่อไม่ให้ chart ยุบจนอ่านไม่ได้
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | แยก Action ผลการตรวจ / ผลการแก้
- แยก workflow ใน Modal `บันทึกผลการยิง` ให้ `ผลการตรวจ` ใช้ observation draft แยกจาก `ผลการแก้`
- เปิด modal แล้วสร้าง `ผลการตรวจ` นัดที่ 1 รอไว้ก่อน โดยไม่สร้าง record ฝั่ง `ผลการแก้`
- เพิ่ม `recordKind` ใน JSON เดิมของ round (`observation`, `correction`, `combined`) เพื่อให้ observed-only ไม่ไปแสดงในตารางผลการแก้ โดยไม่เปลี่ยน backend schema
- เพิ่มปุ่ม ✓ บันทึกผลการตรวจแยก; ถ้ามี round เลขนัดเดียวกันจะ merge เป็น combined ถ้าไม่มีก็สร้าง observed-only
- ปรับ `นัด/ยิง` ให้ขยาย record ผลการตรวจต่อเนื่องทันที และ `นัด/ยิง = 0` ไม่ advance เลขนัด
- เพิ่มปุ่ม `CAL` ชิดขวาใน Cell `ผลการตรวจ > ทางทิศ` เพื่อคำนวณเข้า `ผลการแก้ > แก้ทางทิศ` เฉพาะ record เลขนัดเดียวกัน
- ปรับ display ค่า `ไม่แก้` ของแก้ทางทิศหลังบันทึกให้แสดง `-` แต่ยัง persist เป็นค่า `0`
- ปรับ Crosshair ให้ plot จาก observation records เป็นหลักและไม่ plot correction-only rows
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ลด Font เฉพาะ Crosshair
- เพิ่ม override เฉพาะ `.adjust-crosshair-panel` หลัง uniform font rule เพื่อไม่ให้ global modal font ไปทับ Crosshair
- ลด font scale ของ Crosshair เป็น `0.18` สำหรับ SVG scale label, round plot label, explosion label, readout และ hint
- ไม่เปลี่ยน font ของส่วนอื่นใน Modal `บันทึกผลการยิง`
- ไม่เปลี่ยน crosshair geometry, plot position, marker, mil scale หรือ click behavior
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | Uniform Font Modal บันทึกผลการยิง
- ตั้ง font size เดียวทั้ง Modal `บันทึกผลการยิง` ผ่านตัวแปร `--adjust-fire-modal-font-size: 0.68rem`
- Override แบบ scoped เฉพาะ `.adjust-fire-readable` ให้ text, label, table, button, input, select, SVG text ใช้ขนาดเดียวกัน
- ปรับเลขประจำ cell (`th/td::before`) ให้ใช้ font size เดียวกันด้วย
- ไม่เปลี่ยน layout, row height, payload, crosshair geometry หรือ behavior การคลิก
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | เอา Header Cell 002-004 ของผลการแก้ออก
- ปรับ table `ผลการแก้` ใน Modal `บันทึกผลการยิง` จาก header 2 ชั้นให้เหลือ header ชั้นเดียว
- ถอด header group cells เดิม `ประเภท / กระสุน / ชนวน`, `จำนวน`, และ `ผลการแก้` ออก
- คง sub-header ที่ใช้งานจริงไว้: `นัดที่`, `ประเภท`, `กระสุน`, `ชนวน`, `นัด/ยิง`, `แก้ทางทิศ`, `แก้ทางระยะ`, `แก้ตำบลกระสุน`, `จัดการ`
- ปรับ header height ของ table `ผลการตรวจ` และ `ผลการแก้` ให้เท่ากันหลังเหลือ header ชั้นเดียว
- ไม่เปลี่ยน body cells, payload, row height, crosshair หรือ logic การบันทึก
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ปรับ Toggle ผลการแก้ให้ Style เหมือนกัน
- ปรับ toggle `แก้ทางทิศ` ให้ใช้ shape/height/flex/padding แบบเดียวกับ toggle `แก้ทางระยะ`
- ปรับ toggle `แก้ตำบลกระสุน` ให้ใช้ border/background/font weight/line height แบบเดียวกับ toggle `แก้ทางระยะ`
- คง logic เดิมของ `แก้ทางทิศ`: `ซ้าย → ขวา → ไม่แก้`, โดย `ไม่แก้` ยังส่งค่า `0`
- ไม่เปลี่ยน payload, column order, row height หรือ crosshair behavior
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | Sync Row Height ผลการตรวจ/ผลการแก้
- เพิ่ม class `adjust-fire-correction-table` ให้ table `ผลการแก้` เพื่อคุม row height แยกจาก table อื่น
- Lock header height ให้ `ผลการตรวจ` 1 header row สูงเท่ากับ `ผลการแก้` 2 header rows รวมกัน
- Lock body row height ของ table `ผลการตรวจ` และ `ผลการแก้` เป็นค่าเดียวกัน เพื่อให้บรรทัด record ตรงกัน
- ไม่เปลี่ยน field, payload, column order หรือ crosshair behavior
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ผลการแก้ย้ายค่า Column 005 ไป Column 001
- ปรับ table `ผลการแก้` ใน Modal `บันทึกผลการยิง` ให้ Column 001 (`นัดที่`) แสดงค่าเดียวกับ Column `นัด` เดิม
- ถอด Column `นัด` เดิมออกจาก header, sub-header, body saved row และ body draft row
- ปรับสี/phase pairing ของ Column 001 ให้ใช้ phase ของค่าหลังยิงเดิมเหมือน Column `นัด`
- ปรับ colgroup หลังถอด column เพื่อไม่เหลือพื้นที่ว่างและให้ action columns กว้างขึ้นเล็กน้อย
- ไม่เปลี่ยน table `ผลการตรวจ`, payload, crosshair plot หรือการนับกระสุนภายใน metadata
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ปรับสัดส่วน Panel เป็น 20/50/30
- ปรับสัดส่วน Modal `บันทึกผลการยิง` เป็น `ผลการตรวจ / ผลการแก้ / Crosshair chart = 20 / 50 / 30`
- เพิ่มพื้นที่ `ผลการตรวจ` จาก 15% เป็น 20% และลด `ผลการแก้` จาก 55% เป็น 50%
- ไม่เปลี่ยน field, payload, crosshair geometry หรือ behavior อื่น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ปรับสัดส่วน Panel บันทึกผลการยิง
- ปรับสัดส่วน Modal `บันทึกผลการยิง` จาก `ผลการตรวจ / ผลการแก้ / Crosshair chart = 30 / 40 / 30` เป็น `15 / 55 / 30`
- ลดพื้นที่ `ผลการตรวจ` เหลือ 15% และเพิ่มพื้นที่ให้ `ผลการแก้` เป็น 55%
- ไม่เปลี่ยนโครง field, payload, crosshair geometry หรือ behavior การคลิกใน chart
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | แบ่ง Modal บันทึกผลการยิงเป็น 3 Panel
- ปรับ Modal `บันทึกผลการยิง` ให้ workspace เป็น 3 panel ตามสัดส่วน `30 / 40 / 30`
- Panel ซ้าย `ผลการตรวจ` แสดงตาราง `นัดที่ / สูงกระสุนแตก / ทางระยะ / ทางทิศ` และกลับมาแก้ observed fields ได้
- Panel กลาง `ผลการแก้` ใช้ตาราง record เดิมสำหรับ `ประเภท / กระสุน / ชนวน / จำนวน / แก้ทางทิศ / แก้ทางระยะ / แก้ตำบลกระสุน / นัด / จัดการ`
- Panel ขวาคง Crosshair chart เดิม ไม่เปลี่ยน geometry, mil scale, plot, หรือ manual explosion behavior
- ปรับ save payload ของ draft/saved round ให้บันทึกผลการตรวจกลับไปด้วย: `burstHeightType`, `burstHeightValue`, `burstHeight`, `observedRangeSide`, `observedDeflectionSide`, `observedDeflection`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | ลด Font Chart ในบันทึกผลการยิง
- ปรับ Crosshair chart ใน Modal `บันทึกผลการยิง` ให้ใช้ font scale `25%` ผ่านตัวแปร `--adjust-crosshair-font-scale: 0.25`
- ลด font เฉพาะ chart panel: SVG scale label, round plot label, explosion plot label, readout `ทางระยะ/ทางทิศ`, และ hint ด้านล่าง
- ไม่เปลี่ยน geometry, mil scale, crosshair plotting, marker position หรือ click behavior
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | แก้ Toggle แก้ทางทิศไม่เปลี่ยนค่า
- แก้ parser ของ `แก้ทางทิศ` ที่อ่านค่า side-only เช่น `ซ้าย` / `ขวา` ไม่ได้ เพราะ regex เดิมใช้ `\b` ซึ่งไม่เหมาะกับคำไทย
- เปลี่ยน regex เป็นการจับ `ซ้าย|ขวา|ซ|ข` ตามด้วยช่องว่างหรือจบข้อความ ทำให้ state หลังคลิก `ซ้าย → ขวา → ไม่แก้` render กลับมาได้ถูกต้อง
- ทดสอบ regex ด้วย Node แล้ว `ซ้าย`, `ขวา`, `ซ้าย 10`, `ขวา 10`, `ซ`, `ข` match ถูกต้อง
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | แก้ Toggle แก้ทางทิศคลิกไม่ได้
- เปลี่ยนปุ่ม `ผลการแก้ > แก้ทางทิศ` จากการ reuse `CycleLabelCell` มาเป็นปุ่มเฉพาะของช่องนี้โดยตรง
- เพิ่ม cycle logic เฉพาะ `ซ้าย → ขวา → ไม่แก้ → ซ้าย` พร้อม `stopPropagation()` เพื่อไม่ให้ event ถูก table/row layer แทรก
- เพิ่ม CSS `z-index`, `pointer-events: auto`, และ `cursor` ให้ปุ่ม toggle เพื่อกันการถูก layer ของ cell number/table บังการคลิก
- คง behavior เดิม: เลือก `ไม่แก้` แล้วส่ง `correctionDeflection = "0"` และแสดงผลเป็น `ไม่แก้`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | แก้ทางทิศใช้ Toggle ซ้าย/ขวา/ไม่แก้
- ปรับช่อง `ผลการแก้ > แก้ทางทิศ` ใน Modal `บันทึกผลการยิง` ให้ใช้ toggle เดียววนค่า `ซ้าย / ขวา / ไม่แก้`
- ถ้าเลือก `ไม่แก้` จะตั้งค่าใน UI เป็น `0` และ save payload ลง `correctionDeflection` เป็น string `0`
- เพิ่ม compatibility ให้ค่าที่เคยบันทึกเป็นข้อความ `ไม่แก้` และค่าใหม่ `0` แสดงผลเป็น `ไม่แก้` เหมือนกัน
- เพิ่ม normalization ก่อน save เพื่อไม่ส่งค่า side-only เช่น `ซ้าย` หรือ `ขวา` ถ้ายังไม่ได้ใส่ตัวเลข; เฉพาะ mode `ไม่แก้` เท่านั้นที่ส่ง `0`
- ปรับ snapshot ใน Modal `บันทึกหลักฐานกะกำหนด` ให้แสดงค่า `0` ของแก้ทางทิศเป็น `ไม่แก้`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | change | Modal บันทึกผลการยิง บันทึกเฉพาะผลการแก้
- ถอด Column group `ผลการตรวจ` ออกจาก Modal `บันทึกผลการยิง`
- ปรับ table ให้เหลือ `นัดที่ / ประเภท / กระสุน / ชนวน / จำนวน / ผลการแก้ / นัด / จัดการ`
- ขยายพื้นที่ `ผลการแก้` ให้กรอก direct correction ได้ 3 ช่อง: `แก้ทางทิศ`, `แก้ทางระยะ`, `แก้ตำบลกระสุน`
- ปรับ `แก้ทางทิศ` เป็น direct input: toggle `ซ้าย/ขวา`, ใส่ค่า, และปุ่ม `ไม่แก้`
- ปรับ `แก้ทางระยะ` เป็น direct input: toggle `เพิ่ม/ลด` และใส่ค่า; ถ้าใส่เลขก่อนเลือก side จะ default เป็น `เพิ่ม`
- ปรับ `แก้ตำบลกระสุน` เป็น direct input: toggle `สูงขึ้น/ต่ำลง` และใส่ค่า
- ปรับ save payload ของ draft/saved round ให้ใช้ค่าจาก `ผลการแก้` โดยตรง ไม่ derive จาก `ผลการตรวจ` อีก
- Draft round ใหม่ส่ง observed fields เป็น `null`; saved round เดิมยัง preserve observed data เก่าจาก payload เดิมที่ spread ไว้
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | จำนวนนัด 0 ไม่ถูกใช้ในบันทึกหลักฐานกะกำหนด
- ปรับ rule ล่าสุด: ถ้า `จำนวนนัด` เป็น `0` แปลว่าไม่มีการยิง ไม่มีกระสุนใช้ และ record นั้นไม่เข้า Modal `บันทึกหลักฐานกะกำหนด`
- เปลี่ยน `getRecordEvidenceConsiderationCount()` ให้ return `0` เมื่อไม่มีจำนวนยิงจริง แทน fallback เป็น `1`
- ทางทิศ: record ที่ `shotCount <= 0` ถูกกรองออกจากรายการพิจารณา และไม่ถูกแตก term ในสูตร
- ช.เวลา: record ชนวนเวลาที่ `shotCount <= 0` ไม่สร้าง shot row สำหรับเลือก/กรอก
- ไม่เปลี่ยน behavior หลักของ Cell 003 ในตารางหลักที่ยังแสดงว่างเมื่อค่าเป็น `0`; เปลี่ยนเฉพาะ eligibility ใน Modal หลักฐาน
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | ให้บันทึกหลักฐานกะกำหนดเลือก Record ที่ไม่มีจำนวนนัดได้
- ปรับ Modal `บันทึกหลักฐานกะกำหนด` ให้ record ที่ `จำนวนนัด` เป็น `0` หรือว่าง ยังเลือกเข้ามาพิจารณาได้
- เพิ่ม helper `getRecordEvidenceConsiderationCount()` โดยใช้จำนวนจริงถ้ามีค่า และ fallback เป็น `1` เฉพาะการพิจารณาใน modal
- ปรับ quota ทางทิศให้ record ที่ไม่มีจำนวนนัดนับเป็น 1 สำหรับการเลือกไม่เกิน 4 นัด แต่ยังแสดงจำนวนใน table เป็น `—`
- ปรับสูตรทางทิศให้แตก term จาก consideration count เดียวกัน จึงคำนวณ record ที่ไม่มีจำนวนนัดได้
- ปรับ tab `ช.เวลา` ให้ record ชนวนเวลาไม่มีจำนวนนัดสร้าง shot row ให้เลือก/กรอกได้ 1 row
- ไม่เปลี่ยนค่า `ammo.count` จริงใน record หลัก และไม่เปลี่ยน backend schema
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | แก้จบภารกิจแล้ว Cycle ประเภทต่อไม่ได้
- แก้ Modal `บันทึกผลการยิง` ใน Column `ประเภท` ให้ row ที่เป็น `จบภารกิจ` ยังใช้ `CycleLabelCell` เหมือน fire type อื่น
- Draft row ที่ cycle ไปถึง `จบภารกิจ` สามารถกดต่อไป option ถัดไปได้ ไม่ค้างเป็น static `EomRecordTypeCell`
- Saved row ที่เป็น `จบภารกิจ` ถ้าเปิด edit mode แล้วสามารถ cycle ต่อได้เช่นกัน ส่วน cell อื่นยังคง behavior EOM เดิม
- ไม่เปลี่ยน option order, payload, backend schema หรือ status save behavior ของ `จบภารกิจ`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | คืนการแสดงผลบันทึกหลักฐานกะกำหนดใน Column ประเภท
- คง value/payload `บันทึกหลักฐานกะกำหนด` เดิมใน `ADJUST_FIRE_TYPE_OPTIONS` และไม่เปลี่ยน backend schema
- เพิ่มพื้นที่ Column `ประเภท` ใน Modal `บันทึกผลการยิง` จาก `11%` เป็น `16%` โดยลดเฉพาะ `กระสุน/ชนวน/จำนวน` เพื่อไม่กระทบพื้นที่ `ผลการแก้`
- ปรับ `CycleLabelCell` ให้รับ class เฉพาะ และใช้ class `adjust-fire-type-cycle` สำหรับ Column `ประเภท`
- ปรับ cell `ประเภท` ให้แสดง `บันทึกหลักฐานกะกำหนด` เต็มคำแบบ wrap ได้ พร้อมคุม height ไม่ให้ row สูงผิดปกติ
- แยกปุ่ม Edit ของ `บันทึกหลักฐานกะกำหนด` เป็น layer absolute ด้านขวาของ cell เพื่อไม่เบียด/ทับข้อความประเภท
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | ปรับแก้ทางทิศให้ Rounding to 10
- ปรับ `computeDeflectionCorrection()` ของ Modal `บันทึกผลการยิง` ให้หลังคูณ `ผลการตรวจทางทิศ × OT Factor` แล้วใช้ Banker's Rounding nearest 10
- เพิ่ม constant `DEFLECTION_CORRECTION_ROUND_STEP = 10` เพื่อให้ rule ของ `ผลการแก้ > แก้ทางทิศ` อ่านชัดและแก้ต่อได้ง่าย
- ค่าที่แสดงในตารางและค่าที่บันทึกใน payload ใช้ function เดียวกัน จึงได้ rounding เดียวกัน
- Scope เฉพาะ `ผลการแก้ > แก้ทางทิศ` ปกติ ไม่เปลี่ยนสูตร `บันทึกหลักฐานกะกำหนด` ที่เคยกำหนดให้ round เป็น step 1
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | เปิดแก้ไข OT Factor ใน Modal บันทึกผลการยิง
- เพิ่ม state override สำหรับ `OT Factor (ฟตม.)` ใน Modal `บันทึกผลการยิง`
- เมื่อเปิด edit mode จากปุ่ม header หรือปุ่มแก้ไข record เดิม ช่อง `OT Factor (ฟตม.)` จะเปลี่ยนเป็น input แก้ค่าได้ เช่น `2.6`
- ค่า OT Factor ที่แก้จะถูกใช้ทันทีในสูตร `แก้ทางทิศ`, `แก้ตำบลกระสุน`, และ Modal `บันทึกหลักฐานกะกำหนด`
- เมื่อบันทึกทับ saved round ค่า OT Factor จะถูกส่งใน `corrections.otFactor` ผ่าน payload เดิมของ round
- เมื่อเปิด modal ใหม่ ระบบจะใช้ `corrections.otFactor` ล่าสุดที่เคยบันทึกไว้ก่อน fallback ไปหา OT Factor จากระยะ OT
- เพิ่ม CSS ให้ input OT Factor ใน summary มี glow สี lime อ่อนและสูงเท่า field summary เดิม
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-08 | fix | เพิ่มปุ่มเปิดแก้ไข/บันทึกทับใน Header Modal บันทึกผลการยิง
- เพิ่มปุ่ม `เปิดแก้ไข` ที่ขวาบน header ของ Modal `บันทึกผลการยิง`
- เมื่อกด `เปิดแก้ไข` จะเปิด saved round ทุก record ให้แก้ไขได้พร้อมกัน และเปลี่ยนปุ่มเป็น `บันทึกทับ`
- เมื่อกด `บันทึกทับ` จะ PUT ทับ saved round เดิมทั้งหมดด้วย payload เดียวกับปุ่ม save ต่อ row เดิม โดยไม่เปลี่ยน backend schema
- เพิ่ม shared helper สำหรับสร้าง payload update ของ saved round เพื่อให้ row save และ header bulk save ใช้ logic เดียวกัน
- เพิ่ม style ปุ่ม header ให้ state `เปิดแก้ไข` เป็นโทนฟ้า และ state `บันทึกทับ` เป็นโทน lime พร้อม disable ระหว่าง save
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-01 | fix | เพิ่ม Glow สีเขียวนีออนอ่อนให้ DESC ใน CFF Summary
- ปรับ `DESC` cell ใน read-only CFF Summary ให้มี layer เฉพาะของ cell สำหรับ glow สีเขียวนีออนอ่อน ๆ
- เพิ่ม border/background/inset shadow สีเขียวอ่อน พร้อมปรับ label/value glow ให้ยังอ่านง่ายและไม่ไปรบกวน `SIZE`
- Scope อยู่ที่ `DESC` ใน CFF Summary เท่านั้น ไม่กระทบ CFF LIST หรือ layout summary line อื่น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-01 | fix | ขยายช่อง WO/METHOD ใน CFF LIST ขึ้น 20%
- ปรับสัดส่วน Hub `CFF LIST` ช่อง `WO` และ `METHOD` จาก `0.5fr` เป็น `0.6fr`
- เพิ่ม min width ของ `WO/METHOD` จาก `34px` เป็น `40px` เพื่อให้กว้างขึ้นจริงและอ่านตัวย่อได้ชัดขึ้น
- คง Observer เป็น `2fr` และคง font Observer ตาม requirement ก่อนหน้า
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-01 | fix | ลดช่อง WO/METHOD และ Font Observer ใน CFF LIST
- ปรับ grid รายละเอียด Hub `CFF LIST` จาก 3 ช่องเท่ากันเป็น `Observer 2fr | WO 0.5fr | METHOD 0.5fr`
- ลดความกว้างช่อง `WO` และ `METHOD` เหลืออย่างละครึ่งจากสัดส่วนเดิม และคืนพื้นที่ให้ Observer
- ลดขนาด font ของ Observer label เหลือ `3/4` ของ body size ด้วย `calc(var(--font-size-body) * 0.75)`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-01 | fix | CFF LIST Ordering และ Glow DESC ใน Summary
- ปรับ Hub `CFF LIST` แต่ละ record จาก `TGT Number | DESC | WO | METHOD` เป็น `TGT Number | Observer Call Sign - ตำแหน่งย่อ | WO | METHOD`
- ใช้ `cff.observer.callSign` เป็น call sign และใช้ `cff.observer.shortName` หรือ fallback เป็น `cff.observer.name` สำหรับตำแหน่งย่อ
- เพิ่ม `observer.shortName` ใน CFF create/edit payload เพื่อให้ record ใหม่และ record ที่แก้ไขใช้ตำแหน่งย่อได้จริง
- เอา `targetDescription` ออกจาก CFF LIST row และเพิ่ม separator ระหว่าง Target Number กับ Observer ให้ align ตรงกันทุก record
- เพิ่ม glow/contrast ให้ค่า `DESC` ใน read-only `CFF Summary` Line 3 โดยไม่เปลี่ยนโครง Line 1-6 ล่าสุด
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | ปรับ CFF Detail Line 1-3
- ปรับ read-only CFF Detail ใน Hub ให้ Line 1 แสดงเฉพาะ `FIRING UNIT | WARNING ORDER`
- ปรับ Line 2 ให้เริ่มด้วย `LOCATION METHOD` แล้วตามด้วยรายละเอียดของ method ในบรรทัดเดียว
- สำหรับ `GRID` เปลี่ยนจากการแยก `EASTING / NORTHING` เป็นช่อง `GRID` ค่า `XXXX YYYY` และคง `ALTITUDE` เป็นรายละเอียดถัดไป
- ปรับ `SHFT` ให้รายละเอียด `KNPT / OBS DIR / L/R / ADD/DROP / U/D` อยู่ใน Line 2 เดียว เพื่อให้ Line 3 เป็น `DESC | SIZE`
- คง Line 4-6 เหมือนเดิม: `PROJECTILE | FUZE`, `METHOD OF FIRE | METHOD OF CONTROL`, และ Danger Close
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | Global Firing Unit ใช้ชื่อหน่วยแทน Call Sign
- เพิ่ม helper กลาง `formatFiringUnitName()` ใน `frontend/src/utils/military.js` เพื่อให้ทุกจุดแสดง Firing Unit ด้วย `unitName` เป็นหลัก แล้ว fallback เป็น `shortName/callSign` เฉพาะข้อมูลเก่า
- ปรับ CFF Form, Hub summary/list/edit, Scenario modal, Mission Context, Computation, Special Correction, Met Correction, Firing Chart, Safety และ Firing Point UI ให้ใช้ชื่อหน่วยยิงเป็นหลัก
- ปรับข้อมูล computation/registration/met metadata ที่เคยบันทึกค่า `firingUnitCallSign` ให้ใช้ชื่อหน่วยยิงในค่าที่แสดง/ส่งต่อ โดยไม่เปลี่ยน backend schema field name
- ปรับ backend default Firing Point name ให้สร้างจาก `unitName` ก่อน `shortName/callSign`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | ทำหมายเลขเป้าหมายใน CFF LIST ให้เด่นกว่ารายละเอียด
- ปรับ `.hub-mission-id` ของ Hub `CFF LIST` ให้ใช้ขนาด `15px`, น้ำหนัก `950`, สี lime/neon yellow และ text glow เพื่อให้เด่นกว่า `DESC | WO | METHOD`
- เพิ่ม style hover/active เฉพาะหมายเลขเป้าหมายให้ยังคง contrast สูงเมื่อ row ถูกเลือกหรือ hover
- คง layout รายละเอียด 3 ช่องเท่ากันตาม requirement ก่อนหน้า
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | แบ่งพื้นที่รายละเอียด CFF Record ให้เท่ากัน
- ปรับ Hub `CFF LIST` ส่วนรายละเอียดแต่ละ record ให้ `DESC | WO | METHOD` ใช้ grid 3 ช่องเท่ากันด้วย `repeat(3, minmax(0, 1fr))`
- คง separator และสีของแต่ละคอลัมน์เดิม เพื่อให้ `|` ยังอ่านชัดและ align ต่อเนื่องทุกแถว
- คง Target Desc ชิดขวาเข้าหาเส้นกั้นตาม requirement ก่อนหน้า
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | จัด Target Desc ชิดขวาเข้าหาเส้นกั้น
- ปรับ `Target Description` ใน Hub `CFF LIST` ให้ `text-align: right` เพื่อชิดไปทางเส้นกั้น `DESC | WO`
- เพิ่ม `padding-right: 14px` และลด `padding-left` เพื่อให้ชิดขวาแต่ยังเว้นระยะจาก separator พออ่านง่าย
- คงขนาด `12px` และสี contrast เดิมของ Target Desc
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | ปรับตัวย่อ WO และ Method ใน CFF Record
- ปรับตัวย่อ `Warning Order` และ `Method` ใน Hub `CFF LIST` ให้ใช้ขนาด `12px` เช่นเดียวกับ Target Desc
- เพิ่ม font weight และ text glow เพื่อให้อ่านง่ายขึ้นบนพื้นหลัง HUD
- คงสี pairing เดิมแต่เพิ่ม contrast: `WO` ใช้ neon yellow อ่อน และ `Method` ใช้ cyan อ่อน
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | ปรับ Target Desc เป็น 12px และเพิ่ม Contrast
- ลดขนาด `Target Description` ใน Hub `CFF LIST` จาก `16px` เป็น `12px` ตาม requirement ล่าสุด
- เปลี่ยนสีเป็นขาว contrast สูงพร้อม text glow เบา ๆ เพื่อให้อ่านง่ายบนพื้นหลัง HUD
- คง scope เฉพาะ `.hub-mission-summary-desc` ไม่กระทบ `Warning Order` และ `Method`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | ขยาย Target Desc ใน CFF Record
- ปรับ `Target Description` ในแต่ละ record ของ Hub `CFF LIST` จากขนาดฐาน `8px` เป็น `16px` เพื่อให้อ่านชัดขึ้น 2 เท่า
- ใช้สีตัดพื้นหลัง `#F4FFE8` พร้อม font weight สูงและ glow เบา ๆ เฉพาะ `.hub-mission-summary-desc`
- ไม่เปลี่ยนขนาด `Warning Order` และ `Method` เพื่อคงตำแหน่ง separator `DESC | WO | METHOD`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-29 | fix | Firing Sheet Cell 6 Warning Order Abbreviation
- ปรับ Firing Sheet `Cell 6` ให้ใช้คำย่อ warning order แบบ canonical: `AF`, `FFE`, `SUP`, `IS`, `ISMK`, `FPF`
- ใช้ helper กลางเดียวกันกับ worksheet หลักและ Special Correction worksheet เพื่อไม่ให้ Cell 6 แสดงคำเต็มหรือคำไทยปนกัน

## 2026-05-28 | fix | Cell 120 Uses Cell 67 Count For Every Fire Order
- ยกเลิก gate ที่จำกัด Cell 120 เฉพาะ `FIRE FOR EFFECT`, `SUPPRESSION`, หรือ `IMMEDIATE SUPPRESSION`
- Cell 120 ต้องคำนวณทุกกรณีจากจำนวนยิงใน Cell 67 คูณจำนวนกระบอกของ `Unit To Fire`
- ถ้าสั่ง `จภ.` ทันทีและไม่มี record row กระสุนก่อนหน้า Cell 120 ต้องแสดงจำนวนจริงพร้อม `Shell + Fuze` และขีดเส้นใต้เพื่อจำหน่ายกระสุน

## 2026-05-28 | fix | Immediate Suppression EOM Ammo Boundary
- แก้ Cell 120 immediate `จภ.` boundary ให้ใช้กับ `SUPPRESSION` และ `IMMEDIATE SUPPRESSION` ด้วย ไม่จำกัดเฉพาะ `FIRE FOR EFFECT`
- เมื่อ `IMMEDIATE SUPPRESSION` มี Fire Order `ร้อย.472 1 ROUND` และสั่ง `จภ.` โดยไม่มี record row กระสุนก่อนหน้า Cell 120 ต้องแสดง `④/รบ.ช.ไว` และขีดเส้นใต้เพื่อจำหน่ายกระสุน

## 2026-05-28 | fix | Cell 120 Ammo Count for Suppression
- ปรับ rule ให้ `Cell 120` ของ Firing Sheet นับจำนวนกระสุนจริงจาก initial Fire Order count สำหรับ `SUPPRESSION` และ `IMMEDIATE SUPPRESSION` ด้วย ไม่จำกัดเฉพาะ `FIRE FOR EFFECT`
- ตัวอย่าง `IMMEDIATE SUPPRESSION` ที่ Fire Order เป็น `ร้อย.472 1 ROUND` ต้องแสดง `④` ใน Cell 120 เพราะ `1 x 4 กระบอก = 4`

## 2026-05-28 | fix | Silent Refresh After CFF Submit
- หลังยืนยันส่ง `CALL FOR FIRE` สำเร็จจาก modal ให้ปิด modal กลับหน้าปกติทันที
- เรียก refresh scenario แบบ silent หลัง submit สำเร็จ เพื่อให้ CFF LIST / active mission / chart state อัปเดตโดยไม่ค้าง confirmation modal
- ถ้า submit fail ให้ confirmation modal ยังไม่ปิด เพื่อให้ผู้ใช้เห็น error และแก้ข้อมูลได้

## 2026-05-28 | rule | Preserve Target Number CFF at EOM
- ถ้า CFF ถูกสร้างจาก `หมายเลขเป้าหมาย` เดิม ให้เก็บ `cff.targetNumber` เป็น target number หลักของภารกิจนั้น
- เมื่อ `จภ.` / `END_OF_MISSION` ห้ามออก target number ใหม่ถ้า mission หรือ CFF มี target number อยู่แล้ว
- CFF หลายใบที่ใช้ target number เดียวกันต้องแยกด้วย `DTG / หมู่วันเวลา` และ `CFF number`

## 2026-05-28 | fix | จัด Text Toggle Grid Polar Shift ให้อยู่กลาง
- ปรับปุ่ม Toggle `Grid / Polar / Shift from KNPT` ใน Modal `IMMEDIATE SUPPRESSION` ให้ใช้ flex alignment
- จัด text ให้อยู่ middle/center ทั้งแนวตั้งและแนวนอนด้วย `align-items: center`, `justify-content: center`, และ `text-align: center`
- Scope อยู่ที่ `.cff-suppression-method-toggle button` เท่านั้น ไม่กระทบ Target Input toggle หรือ DDL อื่น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Height IS และ Method Toggle
- ลด fixed height ของ Modal `IMMEDIATE SUPPRESSION` จาก `min(520px, 86vh)` เป็น `min(360px, 86vh)` เพื่อให้ fit กับ object มากขึ้นและยังคง shell ไม่ขยับตอนสลับ mode
- คง scroll ภายใน `.cff-immediate-suppression-form` สำหรับกรณี content มากกว่าพื้นที่ fixed height
- ขยาย Toggle `Grid / Polar / Shift from KNPT` ใน IS จาก `22px` เป็น `30px`, เพิ่ม padding/font เพื่อให้เห็นคำเต็มชัดขึ้น
- เพิ่ม class สีแยกตาม method: `Grid` โทน cyan, `Polar` โทน neon yellow, `Shift` โทน violet พร้อม hover/active highlight
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Target Input ของ IS เป็น Toggle สลับคำ
- เปลี่ยน `Target Input` ใน Modal `IMMEDIATE SUPPRESSION` จากปุ่มคู่เป็นปุ่มเดียวแบบ cycle toggle
- ค่าเริ่มต้นยังเป็น unselected และแสดง `Target Input`; เมื่อกดจะสลับเป็น `หมายเลขเป้าหมาย` และ `กำหนดที่ตั้งเป้าหมาย` วนกลับไปมา
- เพิ่มสี state แยกกันระหว่าง `หมายเลขเป้าหมาย` และ `กำหนดที่ตั้งเป้าหมาย` โดยคงความสูง control เท่ากับ object IS เดิม
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Modal ยิงข่มและยิงข่มฉับพลันเป็นความกว้าง 50%
- ปรับ `SUPPRESSION` และ `IMMEDIATE SUPPRESSION` ใน `CALL FOR FIRE` ให้ใช้ความกว้าง modal `50vw` บนจอปกติ
- เพิ่ม fallback เฉพาะจอแคบกว่า `900px` ให้ modal ใช้ `94vw` เพื่อไม่ให้ form ล้น viewport
- คง behavior เดิมของ `SUPPRESSION` ให้สูงตาม content และ `IMMEDIATE SUPPRESSION` ให้ fixed height ตามที่กำหนดไว้ก่อนหน้า
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Target Input Default ของยิงข่มฉับพลัน
- เปลี่ยนค่าเริ่มต้นของ `IMMEDIATE SUPPRESSION` Target Input จาก `target-number` เป็นค่าว่าง เพื่อให้เปิด modal มาแล้วยังไม่เลือก `หมายเลขเป้าหมาย` หรือ `กำหนดที่ตั้งเป้าหมาย`
- แก้ logic `usesTargetNumberSuppression` ให้ target-number เป็นจริงเฉพาะเมื่อผู้ใช้กดเลือก `หมายเลขเป้าหมาย` จริง ๆ ทำให้ DDL หมายเลขเป้าหมายไม่แสดงตอน default
- เพิ่ม validation ให้ `IMMEDIATE SUPPRESSION` ต้องเลือก Target Input ก่อนเปิด confirmation หรือ submit
- เปลี่ยนปุ่ม `กำหนดเอง` เป็น `กำหนดที่ตั้งเป้าหมาย`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ลดขนาด Object ใน Modal ยิงข่มฉับพลัน
- ลดขนาด object เฉพาะ `IMMEDIATE SUPPRESSION` โดยลด modal width จาก `1040px` เป็น `720px` แต่ยังคง fixed height `min(520px, 86vh)` เพื่อไม่ให้ shell ขยับตอนสลับ mode
- ลด command controls ของ IS จาก `56px` เป็น `28px`, label row จาก `24px` เป็น `12px`, ลด padding/gap/font ของ DDL, Target Input toggle และช่อง `ภารกิจ`
- ลด method toggle, manual location fields, inline controls, readout และปุ่มส่งของ IS ลงประมาณครึ่งหนึ่ง โดย scope อยู่ใต้ `cff-call-fire-modal-immediate-suppression`
- คง `SUPPRESSION` ปกติไว้ตาม compact style เดิม ไม่ใช้ style เดียวกับ IS
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Warning Order Width และ Hover Color
- ปรับ Modal `Warning Order` ให้ใช้ความกว้าง `50vw` พร้อม `max-width: 94vw` และ fallback จอแคบเป็น `min(420px, 94vw)`
- เพิ่ม CSS `.cff-recheck-modal` เพื่อควบคุม width ของ modal นี้โดยตรง แทนพึ่ง class width เดิมอย่างเดียว
- ปรับ hover/focus ของแต่ละ Warning Order ให้ใช้ tone สีต่างกันชัดขึ้นตามประเภทภารกิจ และเพิ่ม highlight ที่ข้อความภาษาไทยเมื่อ hover
- คง behavior เดิม: กดปุ่ม Warning Order แล้วยังเปิด `CALL FOR FIRE` ทันที และ payload ยังใช้ค่า English เดิม
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | content | เพิ่ม Rule แยก Form ตาม CFF Type
- เพิ่มกติกาสถาปัตยกรรมใหม่ว่า `Warning Order` ต้องเป็น Form เลือกภารกิจแยก และ CFF แต่ละประเภทต้องมี Form ของตัวเอง
- ระบุว่า Form ของแต่ละ Warning Order ต้อง own layout, validation, payload builder, confirm text และ modal sizing ของตัวเอง ไม่ใช้ parent form เดียวที่แตก conditional UI หนัก ๆ
- อนุญาตให้แชร์เฉพาะ helper/hook/field fragment ที่เป็น common behavior เช่น destination/observer selector หรือ target-location controls แต่ parent Form ต้องแยกตามประเภทภารกิจ
- ไม่ได้รัน build เพราะเป็นการแก้เอกสาร rule ใน `CFF.md` เท่านั้น ไม่มี code change

## 2026-05-27 | fix | ปรับ CFF Recheck เป็น Warning Order List
- เปลี่ยนชื่อ Modal จาก `CFF RECHECK / ตรวจสอบประเภทภารกิจยิง` เป็น `Warning Order`
- เอาข้อความ `เลือก Warning Order เพื่อเข้าสู่ CALL FOR FIRE` ออกจาก modal แล้ว เหลือเฉพาะรายการปุ่มเลือกภารกิจ
- เพิ่ม label คำไทยแบบย่อ+ไทยใน `CFF_WARNING_META`: `AF ปรับการยิง`, `FFE ยิงหาผล`, `SUP ยิงข่ม`, `IS ยิงข่มฉับพลัน`, `ISMK ควันฉับพลัน`, `FPF ฉากป้องกัน`
- ปรับ Recheck options จาก grid 2 column เป็น list 1 column, ลดขนาดปุ่มลงประมาณครึ่งหนึ่ง และเพิ่ม hover/focus highlight ด้วย tone color ของแต่ละ Warning Order
- คงค่า payload เดิมเป็น Warning Order ภาษาอังกฤษ และกดปุ่มแล้วยังเปิด `CALL FOR FIRE` ทันที
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | Fix Height Modal ยิงข่มฉับพลัน
- ปรับ Modal `IMMEDIATE SUPPRESSION` ให้ใช้ความสูงคงที่ `min(520px, 86vh)` ทั้ง `height`, `min-height`, และ `max-height`
- เปลี่ยน panel/wrapper/form ของ IS ให้ใช้ `height: 100%`, `flex: 1 1 auto`, `min-height: 0`, และ `overflow: hidden` เพื่อไม่ให้ shell ขยับตาม mode
- ย้าย scroll เข้าไปที่ `.cff-immediate-suppression-form` ด้วย `flex: 1 1 auto` และ `overflow: auto` เพื่อให้สลับ `หมายเลขเป้าหมาย / กำหนดเอง` หรือ `Grid / Polar / Shift` แล้ว modal ไม่เปลี่ยนขนาด
- คง `SUPPRESSION` ปกติไว้เป็น auto-fit compact ไม่ใช้ความสูงเดียวกับ IS
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ CFF Recheck ให้เลือกแล้วเข้า CALL FOR FIRE ทันที
- เปลี่ยน Modal `CFF RECHECK / ตรวจสอบประเภทภารกิจยิง` จาก flow เลือกแล้วกดยืนยัน เป็นกดปุ่ม Warning Order แล้วเปิด Modal `CALL FOR FIRE` ทันที
- เอาปุ่ม footer `ยกเลิก` และ `ต่อไป CALL FOR FIRE` ออกจาก Recheck modal แล้ว เหลือการปิดผ่านปุ่ม `x` ของ modal ตาม shell เดิม
- ตัด selected/default radio state ออกจาก Recheck options เพื่อให้ปุ่มเป็น action button ไม่ใช่ radio form
- เมื่อกด option จะ set `pendingCffWarningOrder`, increment `cffComposerResetKey`, และเปิด `openModal = 'cff'` ใน action เดียว
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ลดขนาด Object ใน Modal ยิงข่ม
- ลดขนาด object เฉพาะ `SUPPRESSION` ปกติ โดยลด modal width จาก `900px` เป็น `640px`
- ลด control row จาก `56px` เป็น `28px`, label row จาก `24px` เป็น `12px`, ลด padding/gap/font ของ DDL และช่อง `ภารกิจ`
- ลด readout ใต้ command row จาก `46px` เป็น `24px` และลดปุ่มส่งยิงข่มเป็น `28px` เพื่อให้ modal กระชับลงประมาณครึ่งหนึ่ง
- Scope ทั้งหมดอยู่ใต้ `cff-call-fire-modal-suppression-short` และ `cff-form-mode-suppression-short` ไม่กระทบ `IMMEDIATE SUPPRESSION`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ลดขนาด Modal ภารกิจยิงข่มให้ Fit Object
- ปรับ `SUPPRESSION` ปกติจาก modal height `min(620px, 86vh)` เป็น `height: auto` เพื่อไม่ให้หน้าต่างยิงข่มสูงเกิน object ภายใน
- ตัด behavior `height: 100%` / `flex: 1` / `overflow hidden` ของ panel, readable wrapper, form และ inner short form เฉพาะ `cff-call-fire-modal-suppression-short`
- ให้ `SUPPRESSION` ปกติจัด content จากบนลงล่างตามความสูงจริงของ command row, readout และปุ่มส่ง โดยไม่กระทบ `IMMEDIATE SUPPRESSION`
- ลดความสูงปุ่มส่งใน modal ยิงข่มเป็น `46px` เพื่อให้ single surface กระชับขึ้น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | แยก Modal/Form Suppression กับ Immediate Suppression
- แยก modal class ใน `ScenarioPage` เป็น `cff-call-fire-modal-suppression-short` สำหรับ `SUPPRESSION` และ `cff-call-fire-modal-immediate-suppression` สำหรับ `IMMEDIATE SUPPRESSION` โดยไม่ใช้ class ความสูงร่วมกันอีก
- เพิ่ม helper แยก `SUPPRESSION` ปกติออกจาก `IMMEDIATE SUPPRESSION` เพื่อให้แต่ละ warning order ได้ modal wrapper ของตัวเอง
- เพิ่ม form mode class ใน `CFFForm`: `cff-form-mode-suppression-short` และ `cff-form-mode-immediate-suppression` พร้อม inner form class แยก เพื่อให้ CSS ของแต่ละ flow override กันอย่างชัดเจน
- ปรับ CSS ให้ `SUPPRESSION` ยังใช้ modal compact/center ของตัวเอง ส่วน `IMMEDIATE SUPPRESSION` ใช้ auto-fit content และไม่ inherit height/flex behavior ของ suppression ปกติ
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Height Modal ยิงข่มฉับพลันให้ Fit Content
- แก้ปัญหา `Target Input` toggle สูงกว่า DDL โดยเพิ่ม selector เฉพาะ `.cff-call-fire-panel .cff-readable.cff-modal-single .cff-suppression-short-field .select-field` ให้ override rule เดิมที่บังคับ select เป็น `36px`
- บังคับ select ใน short CFF และ toggle `หมายเลขเป้าหมาย / กำหนดเอง` ให้ใช้ height/min/max `56px` เท่ากัน พร้อม box model และ line-height เดียวกัน
- เปลี่ยน Modal `IMMEDIATE SUPPRESSION` จาก fixed height กลับเป็น `height: auto` และให้ panel/form ด้านในไม่ยืด `h-full/flex-1` เพื่อให้ modal fit พอดีกับ object ที่แสดงจริง
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | Fix Height Modal ยิงข่มฉับพลัน
- เพิ่ม class แยก `cff-call-fire-modal-immediate-suppression` ให้ Modal `CALL FOR FIRE` เมื่อเลือก `IMMEDIATE SUPPRESSION` เพื่อคุมขนาดของ flow ยิงข่มฉับพลันโดยตรง
- Fix height ของ Modal ยิงข่มฉับพลันเป็น `min(640px, 86vh)` และบังคับ panel/form ด้านในให้ใช้ความสูงเต็ม single surface พร้อม scroll ภายในเมื่อมี manual location controls
- ปรับ toggle `Target Input` ของยิงข่มฉับพลันให้ใช้ height/min/max `56px`, box model และ alignment เดียวกับ DDL อื่น เพื่อให้ `หมายเลขเป้าหมาย / กำหนดเอง` สูงเท่าช่อง select
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | content | เพิ่ม Target Input สำหรับยิงข่มฉับพลัน
- แยก behavior ของ `SUPPRESSION` และ `IMMEDIATE SUPPRESSION` ใน `CFFForm`: `SUPPRESSION` ยังใช้ short layout เลือกหมายเลขเป้าหมายอย่างเดียว ส่วน `IMMEDIATE SUPPRESSION` ใช้ flow ใหม่
- เพิ่ม state `immediateTargetInputMode` ให้ `IMMEDIATE SUPPRESSION` เลือกได้ระหว่าง `หมายเลขเป้าหมาย` และ `กำหนดเอง`
- Mode `หมายเลขเป้าหมาย` ใช้ DDL target เดิมและบันทึก payload เป็น `locMethod: target-number`, copy พิกัด/description จากเป้าเดิม และยังสร้าง CFF sheet ใหม่ได้แม้ target number ซ้ำ
- Mode `กำหนดเอง` แสดงวิธีกำหนดที่ตั้งเป้าหมาย `Grid / Polar / Shift from KNPT` โดยใช้ field และ validation เดิมของแต่ละ method แต่ไม่แสดง T3/projectile/fuze/method-of-control ใน flow ยิงข่มฉับพลัน
- Confirmation ของ flow ยิงข่ม/ยิงข่มฉับพลันยังเหลือบรรทัดเดียว โดยแสดง target number หรือสรุป `GRID/POLAR/SHIFT` ตาม mode ที่เลือก
- เพิ่ม CSS สำหรับ target input toggle, manual location panel, method toggle และ field layout ให้ไม่ดัน short modal ล้น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | เปลี่ยนช่องภารกิจยิงข่มเป็น DDL ล็อกค่า
- เปลี่ยน control ช่อง `ภารกิจ` ใน Modal ยิงข่มจาก badge/div เป็น `<select>` ที่มี option เดียว `ยิงข่ม`
- ตั้ง DDL `ยิงข่ม` เป็น disabled/read-only เพื่อให้ผู้ใช้แก้ไม่ได้ เพราะ Warning Order ถูกเลือกจาก Recheck แล้ว
- ย้าย glow ไป class `cff-suppression-order-select` โดยใช้ metric เดียวกับ DDL อื่น เพื่อให้ height, padding, border และ baseline เท่ากันจริง
- ไม่เปลี่ยน payload; CFF ยังส่ง `form.warningOrder` เป็น `SUPPRESSION` หรือ `IMMEDIATE SUPPRESSION` เหมือนเดิม
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | เปลี่ยนช่องภารกิจยิงข่มเป็น Badge
- ปรับช่อง `ภารกิจ` ใน Modal ยิงข่มให้เป็น badge style แทนกล่อง glow ขนาดใหญ่ แต่ยังคุม height เท่ากับ DDL ที่ `56px`
- ลด glow ให้เป็น border/inset glow ภายใน badge และเพิ่ม dot marker เพื่อให้ `ยิงข่ม` อ่านเป็นสถานะภารกิจชัดขึ้น
- เพิ่ม `aria-label` ให้ badge ใช้ค่า Warning Order เต็มเพื่อ accessibility
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | แก้ Height กล่องยิงข่มล้ำลงล่าง
- ปรับ short layout `ยิงข่ม` ให้ control row กลับมาใช้ความสูง `56px` เท่ากันทุก field แทน `64px`
- ลด `line-height` ของกล่อง `ยิงข่ม` เป็น `1` และคง padding แนวนอนเท่านั้น เพื่อตัดการล้ำแนวตั้งลงมาเมื่อเทียบกับ DDL
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับกล่องยิงข่มไม่ให้กว้างล้นกว่า DDL
- ปรับ CSS short layout `ยิงข่ม` ให้ cell ของแต่ละ field ตัด overflow และบังคับ control ทุกตัว `width/min-width/max-width` อยู่ใน cell เดียวกัน
- ลด glow ของกล่อง `ยิงข่ม` ให้เป็น inset glow ภายในกรอบ ไม่ปล่อย shadow ออกนอกกล่องจนดูยาวกว่า DDL
- บังคับ `box-sizing`, `line-height` และ overflow ของ control ให้สอดคล้องกับ DDL เป้าหมาย
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ลด Confirmation ยิงข่มให้เหลือประโยคเดียว
- ปรับ Modal `ยืนยัน CALL FOR FIRE` สำหรับ flow ยิงข่มให้แสดงแค่ประโยคเดียว: `ปลายทาง จาก ต้นทาง ยิงข่ม หมายเลขเป้าหมาย`
- ตัด field summary, Warning Order, Target detail และ preview block ออกจาก confirmation เฉพาะยิงข่ม
- เพิ่มสีตัดให้ปลายทาง, ต้นทาง, คำว่า `ยิงข่ม`, และหมายเลขเป้าหมาย เพื่อให้ตรวจคำสั่งก่อนส่งได้เร็ว
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ทำกล่อง Input Modal ยิงข่มให้ขนาดเท่ากัน
- ปรับ CSS ของ short layout `ยิงข่ม` ให้แต่ละ field ใช้ grid เดียวกัน: label row สูงคงที่ และ control row สูงคงที่
- บังคับ `select` และกล่อง `ยิงข่ม` ให้ `height/min-height/max-height` เท่ากัน เพื่อแก้ปัญหากล่องภารกิจสูงไม่เท่าช่องอื่น
- เปลี่ยน alignment ของ row เป็น `stretch` และจัด label ให้ชิดฐานเดียวกัน
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | fix | ปรับ Modal ยิงข่มให้กระชับและเน้น Glow
- ปรับ Modal `CALL FOR FIRE` เมื่อเป็น `SUPPRESSION` หรือ `IMMEDIATE SUPPRESSION` ให้เปิดแบบ center compact แทนขนาดเต็ม 96vw/88vh
- บังคับ input/select ใน short layout `ยิงข่ม` ให้มี height เท่ากันทุกช่อง และจัด alignment กลางเพื่อให้บรรทัดเดียวกันอ่านเป็น command line
- เพิ่ม glow สี neon yellow/neon yellow ที่ช่อง `ยิงข่ม` ให้เด่นกว่าช่องอื่น แต่ยังอยู่ใน single surface เดิม
- ลด padding/gap ของ short layout และ readout เพื่อให้ modal กระชับขึ้น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | content | เพิ่ม Suppression Short CFF Layout
- ปรับ `CFFForm` ให้เมื่อเลือก Warning Order `SUPPRESSION` หรือ `IMMEDIATE SUPPRESSION` จาก Recheck จะแสดง short layout สำหรับยิงข่มเท่านั้น: `ปลายทาง | จาก/ต้นทาง | ยิงข่ม | หมายเลขเป้าหมาย`
- เพิ่ม DDL `หมายเลขเป้าหมาย` โดยดึงเป้าหมายจาก Firing Chart targets และ CFF missions ที่มีหมายเลขเป้าหมาย/พิกัด แล้ว copy `targetNumber`, พิกัด และ description ไปเก็บใน CFF ใหม่
- การกดส่ง short suppression ยังใช้ `POST /missions/cff` ตาม flow เดิม จึงสร้าง CFF sheet ใหม่ทุกครั้ง แม้ใช้หมายเลขเป้าหมายซ้ำ เพราะแยกด้วย `dtg` และ `cffNumber`
- เก็บ `cff.suppressionShort = true` และ `cff.locMethod = target-number` เพื่อให้ระบบรู้ว่า CFF นี้มาจาก short suppression layout โดยไม่เปลี่ยน backend schema
- ปรับ display helper ให้ `cff.targetNumber` ถูกใช้เป็นชื่อ mission ได้ และให้ Hub CFF LIST แสดง method `TGT` เมื่อเป็น `target-number`
- เพิ่ม CSS สำหรับ short suppression single-surface layout ให้ช่องหลัก 4 ช่องเด่นและไม่เพิ่ม field เกิน requirement
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | content | เพิ่ม Visible Toggle ใน Hub CFF LIST
- เพิ่มปุ่ม eye/visible ต่อแต่ละ record ใน Hub `CFF LIST` โดยค่าเริ่มต้นคือแสดงเป้าหมายเมื่อ `cff.targetVisible` ไม่ใช่ `false`
- ปุ่ม Visible ใช้ icon `Eye/EyeOff`, สีสถานะ visible/hidden ต่างกัน, มีสถานะ loading ระหว่างบันทึก และกดแล้วไม่ select mission หรือ trigger row click
- Toggle บันทึกผ่าน `PUT /missions/:id/cff` โดย merge ค่า `cff` เดิมและเพิ่ม/แก้ `targetVisible` ใน JSON เดิม ไม่เปลี่ยน backend schema
- ปรับ `FiringChart` ให้ CFF ที่ `targetVisible === false` ไม่ถูกใส่ใน chart entities, ไม่ถูก plot target marker, ไม่วาด GT/OT line, ไม่เข้า hit-test/entity list และไม่เข้า auto-fit bounds
- เพิ่ม CSS สำหรับปุ่ม Visible ใน Hub CFF list ให้ compact ไม่ดัน layout `DESC | WO | METHOD` และมี day mode state รองรับ
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | content | เพิ่ม CFF Recheck ก่อนเข้า CALL FOR FIRE
- เพิ่ม Modal `CFF RECHECK / ตรวจสอบประเภทภารกิจยิง` เป็นขั้นแรกก่อนเข้า Modal `CALL FOR FIRE` เพื่อเลือกประเภทภารกิจยิงก่อนเสมอ
- Recheck ใช้รายการ `WARNING_ORDERS` ทั้งหมดจากระบบ: `ADJUST FIRE`, `FIRE FOR EFFECT`, `SUPPRESSION`, `IMMEDIATE SUPPRESSION`, `IMMEDIATE SMOKE`, `FINAL PROTECTIVE FIRES` พร้อมคำย่อ `AF/FFE/SUP/IS/ISMK/FPF`
- เปลี่ยน entry point สร้าง CFF ใหม่จาก Hub, MissionQueue และ Nav `CALL FOR FIRE` ให้เปิด Recheck ก่อน แล้วจึงเปิด CFF form หลังยืนยัน
- ปรับ `CFFForm` ให้รับ `initialWarningOrder` และ `lockWarningOrder`; ใน flow Recheck ช่อง `Warning Order` ถูก prefill และล็อกไม่ให้แก้ แต่ payload ยังใช้ field เดิม `cff.warningOrder`
- เพิ่ม CSS สำหรับ Recheck modal/card button, focus/selected state และ field `Warning Order` แบบ locked โดยไม่เปลี่ยน backend schema
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-27 | content | ปรับ Modal CALL FOR FIRE เป็น Panel เดียว
- แก้ Modal `CALL FOR FIRE` ใน `frontend/src/pages/ScenarioPage.jsx` ให้ถอด layout 2 panel ซ้าย/ขวาออก และให้ `CFFForm` แสดงเต็ม single panel ของ modal
- เพิ่ม class `cff-call-fire-modal` และ `cff-call-fire-panel` เพื่อ scope การปรับเฉพาะ modal นี้ ไม่กระทบ CFF tab ปกติ
- ปรับ typography ของ modal ให้ใหญ่ขึ้น: header, label, input/select, ปุ่ม method, ปุ่ม clear, ปุ่มส่ง CFF และ danger close โดยยังคุม overflow ภายใน panel
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-26 | content | เพิ่ม rule ยิงซ้ำตาม Unit To Fire ใน Firing Sheet
- ปรับ rule ให้ `ยิงซ้ำ / ยซ.` ใน Firing Sheet ดึง `Unit To Fire` มาแสดง เช่น `BATTERY` เป็น `ร้อย ①`
- บันทึกหลักการว่าเลขวงกลมคือจำนวนต่อกระบอก และ cumulative count ต้องบวกจำนวนจริงหลังขยายด้วย `gunCount`
- ปรับ Cell 120 ของ Fire For Effect ให้แสดงจำนวนจริงเป็นเลขวงกลม และให้ `ยซ.` หลัง FFE นับต่อจาก Cell 120 แม้เปลี่ยน `Shell + Fuze`

## 2026-05-26 | content | เพิ่มปุ่มจบภารกิจและจุดระเบิดบน Crosshair
- เพิ่มปุ่ม `จบภารกิจ` ใน footer ของ Panel ซ้าย Modal `บันทึกผลการยิง` ข้างปุ่ม `เพิ่มบรรทัด`
- ปุ่ม `จบภารกิจ` จะ append draft row ประเภท `จบภารกิจ` โดยใช้ `กระสุน/ชนวน` จาก record ล่าสุด, ตั้ง `shotsCount = 0`, และยังต้องกดปุ่ม `✓` ของ row เพื่อบันทึกตาม flow เดิม
- เพิ่ม manual explosion plot บน Crosshair: คลิกซ้ายเพิ่มจุดระเบิด, คลิกขวาลบจุดระเบิด manual ที่ใกล้ cursor ที่สุด โดยไม่ลบ plot จาก record การยิง
- เก็บจุดระเบิดไว้ใน `currentRegistrationMission.cff.explosionPlots` เป็น JSON รูปแบบ `id/lateralMil/rangeMil/createdAt` และบันทึกผ่าน `PUT /missions/:id/cff` โดยไม่เปลี่ยน backend schema
- เพิ่ม marker จุดระเบิดเหลืองนีออน/แดงพร้อม label `X1`, `X2`, ... และ tooltip ระบุ `ทางระยะ/ทางทิศ`; จุด manual มีส่วนร่วมกับ dynamic lateral scale ของ Crosshair
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-26 | content | สร้าง firingsheet.md เป็น rule hub
- สร้าง root `firingsheet.md` เพื่อรวม behavior ของแผ่นบันทึกการยิง / Firing Sheet / Worksheet ไว้ในที่เดียว
- อัปเดต CFF rule ให้ชี้ว่า worksheet display, underline, Cell 120, และ record count behavior ต้องยึด `firingsheet.md`; ส่วน ammo identity/count ยังคงยึด `Ammocount.md`

## 2026-05-26 | content | เพิ่ม immediate EOM boundary ที่ Cell 120
- ปรับ rule การนับกระสุนให้รองรับกรณีสั่ง `จภ.` ทันทีหลัง Fire For Effect โดยไม่มี record row กระสุนก่อนหน้า
- ในกรณีนี้ Cell 120 ต้องแสดงจำนวนจริงพร้อมชนิดกระสุน เช่น `④/รบ.ช.ไว` และใช้เส้นใต้เป็น fallback ammo boundary

## 2026-05-26 | content | เชื่อมกฎนับกระสุนกับ Ammocount.md
- เพิ่ม reference จาก rule การนับกระสุนของ CFF ไปยัง root `Ammocount.md` เพื่อให้การขยายจำนวนกระสุนจริงและ ammo boundary ใช้กฎเดียวกัน
- ปรับข้อความ Cell 120 ให้ไม่ผูกเส้นใต้กับ mission status อย่างเดียว; เส้นใต้ `จำนวน/ชนิด` ต้องเกิดจาก ammo boundary ใน record sequence

## 2026-05-25 | content | ปรับขนาด Column ผลการแก้ใน Modal บันทึกผลการยิง
- ปรับ `colgroup` ของตาราง Adjust Fire Record ใน `frontend/src/pages/ScenarioPage.jsx`
- ลดความกว้าง column `ประเภท` จาก `17%` เหลือ `11%`
- เพิ่มความกว้าง column `ผลการแก้`: `แก้ทางทิศ`, `แก้ทางระยะ`, `แก้ตำบลกระสุน` จาก `7%` เป็น `9%` ต่อช่อง เพื่อให้ข้อความและ object ในผลการแก้มีพื้นที่มากขึ้น
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-25 | content | บันทึกทางทิศว่างเป็นขีด
- เพิ่ม helper `normalizeObservedDeflectionForSave()` ใน `frontend/src/pages/ScenarioPage.jsx` เพื่อแปลงช่อง `ผลการตรวจ > ทางทิศ` ที่ว่างหรือไม่ใช่ตัวเลขเป็น `-` ตอนบันทึก
- ปรับ save payload ของทั้ง draft row และ saved row ให้ `observedDeflection` เป็น `-` เมื่อไม่ใส่ตัวเลข และยังคงบันทึกค่าตัวเลขเป็น number เมื่อกรอกค่าปกติ
- Logic คำนวณ `แก้ทางทิศ` เดิมยังไม่เปลี่ยน: เมื่อไม่มีตัวเลขจะไม่สร้าง correction และแสดง `—`
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-25 | content | ปรับผลการตรวจทางทิศเป็น Toggle สลับคำ
- แก้ `ToggleEditableLabelCell` ใน `frontend/src/pages/ScenarioPage.jsx` จาก segmented `ซ้าย/ขวา` เป็นปุ่มเดียวที่กดสลับคำ `ซ้าย ↔ ขวา`
- ช่อง `ผลการตรวจ > ทางทิศ` ใน Modal `บันทึกผลการยิง` ทั้ง saved row และ draft row ใช้ behavior ใหม่ร่วมกัน โดยยังคงช่องกรอกค่ามิลและ logic คำนวณ `แก้ทางทิศ` เดิม
- เพิ่ม `title` และ `aria-label` ให้ปุ่มสลับทางทิศเพื่อบอก action ชัดเจน
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-19 | content | ปรับ CFF LIST เป็น DESC | WO | Method
- แก้ Hub `CFF LIST` ใน `frontend/src/components/dashboard/HubSurface.jsx` ให้แต่ละ record คงเลข/label เป้าหมายฝั่งซ้าย และแสดงฝั่งขวาเป็น `DESC | Warning Order | Method`
- เพิ่ม formatter คำย่อ Warning Order: `ADJUST FIRE = AF`, `FIRE FOR EFFECT = FFE`, `SUPPRESSION = SUP`, `IMMEDIATE SUPPRESSION = IS`, `IMMEDIATE SMOKE = ISMK`, `FINAL PROTECTIVE FIRES = FPF`
- ปรับ Location Method ให้ย่อเป็น `GRD`, `POL`, `SHFT` ตาม field `cff.locMethod`
- เพิ่ม CSS ใน `frontend/src/index.css` ให้ฝั่งขวาเป็น grid คงที่ `DESC / WO / METHOD` พร้อมพื้นที่เผื่อ separator เพื่อให้ `|` ตรงกันทุก record และให้ separator แรกเป็น neon yellow/neon yellow, separator สองเป็น cyan/blue
- คุมข้อความยาวด้วย ellipsis เพื่อไม่ให้ row ล้นหรือดันตำแหน่ง separator
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-18 | content | ปรับ TARGET & CFF SUMMARY เป็น 6-Line Summary
- แก้ Hub panel `TARGET & CFF SUMMARY` ใน `frontend/src/components/dashboard/HubSurface.jsx` ให้ title แสดง `หมายเลขเป้าหมาย + Target Description` ของ CFF ที่เลือก
- เปลี่ยน read-only summary เป็น layout รายบรรทัด 6 line โดยใช้ตัวคั่น `|` และแบ่งช่องในแต่ละ line ให้กว้างเท่ากัน
- Recheck Line 2 จากโครง `CFFForm`: `GRID` ใช้ Easting/Northing/Altitude, `POLAR` ใช้ Direction/Range/Vertical Shift และ `SHFT` ใช้ 2 บรรทัดคือ `KNPT | OBS DIR` กับ `L/R | ADD/DROP | U/D`
- ปรับ `METHOD OF FIRE` ให้แสดงเฉพาะค่าที่มีจริง ถ้าไม่มีให้เป็น `—` และลบ Target Description ที่เคยซ้ำด้านขวาล่างของ summary
- เพิ่ม CSS ใน `frontend/src/index.css` สำหรับ line summary, cell separator, overflow control และสี Danger Close
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-05-18 | content | ปรับหน้าต่าง CALL FOR FIRE เป็น 2 Panel
- แก้ `frontend/src/pages/ScenarioPage.jsx` ให้ Modal `CALL FOR FIRE` แบ่งพื้นที่เป็น 2 panel ซ้าย/ขวาเท่ากัน
- ย้าย `CFFForm` เดิมทั้งหมดไปอยู่ panel ฝั่งขวา และเว้น panel ฝั่งซ้ายเป็นพื้นที่ว่างตามคำสั่ง
- ปรับ panel ของ `CALL FOR FIRE` ให้กว้างพอสำหรับ layout 50/50 ทั้ง Hub และ Classic modal
- เพิ่ม CSS ใน `frontend/src/index.css` สำหรับ `cff-call-fire-split`, panel ซ้าย/ขวา, overflow control และ responsive fallback เฉพาะหน้าจอแคบมาก
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## Rule | CFF Form Architecture แยกตาม Warning Order
- `Warning Order` selector ต้องเป็น Form แยกของตัวเอง เช่น `WarningOrderForm`; หน้าที่มีแค่แสดงรายการภารกิจยิง, รับ selection, แล้วส่งต่อไปยัง Form ของภารกิจนั้น
- CFF แต่ละประเภทต้องมี Form ของตัวเองตาม `warningOrder` ไม่ใช้ Form แม่เดียวที่แตก branch ภายในจำนวนมาก
- Form ขั้นต่ำที่ต้องแยกตามประเภทคือ `Adjust Fire`, `Fire For Effect`, `Suppression`, `Immediate Suppression`, `Immediate Smoke`, และ `Final Protective Fires`
- แต่ละ Form ต้อง own responsibility ของตัวเอง ได้แก่ layout, modal sizing, validation, confirm text, payload builder, default values, และ field visibility
- Shared code ทำได้เฉพาะระดับ helper, hook, formatter, หรือ field fragment ที่ไม่มี layout policy ของ mission type เช่น station selector, observer selector, target location controls, target-number selector, coordinate parser
- ห้ามให้ CSS height/modal sizing ของ Form หนึ่งไปกำหนดหรือ override Form อื่น; class namespace ต้องผูกกับ mission type โดยตรง
- Payload/backend schema ยังใช้ field เดิมใน `cff` JSON; การแยก Form เป็น frontend architecture rule ไม่ใช่ migration
- ถ้าต้องเพิ่ม Warning Order ใหม่ในอนาคต ให้เพิ่ม Form ใหม่และ route จาก `WarningOrderForm` ไปยัง Form นั้นโดยตรง

## Rule | การนับกระสุนใน CFF Adjust Fire Record
- Canonical Firing Sheet / Worksheet behavior ให้ยึด root `firingsheet.md`; ammo identity/count ให้ยึด root `Ammocount.md`
- `Cell 001` คือ `นัดที่ผ่านมา` หรือเลขนัดที่ยิงไปแล้วและใช้เป็นฐานของ `ผลการตรวจ` / `ผลการแก้` ใน Record นั้น
- `Cell 003` คือ `จำนวน` หรือจำนวนนัดที่จะยิงใน Record ปัจจุบัน (`นัด/ยิง`)
- `Cell 006` คือ `นัด` หรือเลขนัดหลังจากนำจำนวนยิงของ Record ปัจจุบันไปรวมแล้ว
- สูตรปกติของ Record ที่ใช้กระสุนและชนวน phase เดิมคือ `Cell 001 + Cell 003 = Cell 006`
- เมื่อ `Cell 003 = 0` ให้แสดงช่อง `Cell 003` เป็นช่องว่าง, persist เป็น `ammo.count = 0`, ให้ `Cell 006` แสดงค่าเดียวกับ `Cell 001`, และไม่ advance counter ของ phase นั้น
- เมื่อเปลี่ยนชนิด `กระสุน` หรือ `ชนวน` ให้ถือว่าเริ่ม phase การนับใหม่: `Cell 001` ยังยึดนัดที่ผ่านมาและใช้สีคู่กับ `Cell 006` เดิมของ Record ก่อนหน้า แต่ `Cell 006` ของ Record ใหม่ให้แสดงเท่ากับ `Cell 003` ของ Record นั้น เช่น ยิงใหม่ 1 นัดให้แสดง `1`
- Record ถัดไปที่ใช้ `กระสุน` และ `ชนวน` เดียวกับ phase ใหม่ให้วนกลับไปใช้สูตรปกติอีกครั้ง
- `ประเภทการยิง` ไม่ใช่ตัวเริ่ม phase ใหม่; `บันทึกหลักฐานกะกำหนด` ใช้หลักเดียวกันกับ Record อื่น โดย reset เฉพาะเมื่อเปลี่ยน `กระสุน` หรือ `ชนวน`
- สีหลักของเลขนัดยังจับคู่กับ `ชนวน`: `ช.ไว` ใช้คู่สีเขียว/lime และ `ช.เวลา` ใช้คู่สี neon yellow/neon yellow; การเปลี่ยนกระสุนมีผลต่อการนับ phase แต่ไม่เพิ่ม palette สีใหม่

## Rule | การนับกระสุนใน CFF / Fire Order
- Canonical rule สำหรับ Firing Sheet display, Cell 120, และเส้นใต้ `จำนวน/ชนิด` อยู่ที่ root `firingsheet.md`; ammo identity/count อยู่ที่ root `Ammocount.md`
- Firing Sheet `Cell 6` ต้องใช้คำย่อ warning order: `AF`, `FFE`, `SUP`, `IS`, `ISMK`, `FPF`
- `ยิงซ้ำ / ยซ.` ใน Firing Sheet ต้องแสดง `Unit To Fire` ตาม root `firingsheet.md`; ถ้าเป็น `BATTERY` ให้แสดง `ร้อย ①` และบวก cumulative ด้วยจำนวนจริงหลังขยาย `gunCount`
- จำนวน `นัด` ที่สั่งใน Fire Order / Cell 67 เป็นจำนวนต่อกระบอก ไม่ใช่จำนวนกระสุนรวมทุกกระบอก
- Cell 120 ต้องใช้กฎ `Cell 67 rounds per gun x Unit To Fire gun count` ทุกกรณี ไม่จำกัดเฉพาะ `FIRE FOR EFFECT`, `SUPPRESSION`, หรือ `IMMEDIATE SUPPRESSION`
- ถ้าสั่ง `กองร้อย` / `ร้อย` ยิง `1 นัด` และกองร้อยมี `4 กระบอก` ให้ถือว่าใช้กระสุนจริง `1 × 4 = 4 นัด`
- แผ่นบันทึกการยิง / firing sheet / record count ต้องขยายเป็นจำนวนกระสุนจริง เช่น `ร้อย.ป.472 1 นัด` ให้บันทึกจำนวนเป็น `4`
- ใน Modal `บันทึกผลการยิง` ช่อง summary `นัด` ต้องแสดงจำนวนกระสุนจริงที่ขยายแล้วตาม Cell 67 เช่นกองร้อย 1 นัดต้องแสดง `4`
- ในแผ่นบันทึกการยิง Cell 120 (`ใช้กระสุน` ใน ยผ.) ต้องแสดงจำนวนกระสุนจริงที่ขยายแล้ว แต่ไม่ใช้ mission status อย่างเดียวเพื่อขีดเส้นใต้; เส้นใต้ของช่อง `จำนวน/ชนิด` ให้เกิดจาก ammo boundary ตาม `Ammocount.md`
- Cell 120 ต้องแสดงจำนวนจริงเป็นเลขวงกลม เช่น `④`; เมื่อมี `ยิงซ้ำ / ยซ.` หลัง FFE ให้ cumulative count นับต่อจาก Cell 120 เช่น `④ + ร้อย ①(=4 นัดจริง) = ⑧`
- ถ้าสั่ง `จภ.` ทันทีและไม่มี record row กระสุนก่อนหน้าให้ปิด phase ให้ใช้ Cell 120 เป็น fallback boundary โดยแสดงจำนวนจริงแบบวงกลมพร้อมชนิดกระสุน เช่น `④/รบ.ช.ไว` และขีดเส้นใต้ Cell 120
- ข้อความคำสั่งยิงยังเขียนตามภาษาคำสั่งเดิม ไม่ต้องขยายข้อความเป็นจำนวนรวม เช่นยังเขียน `ร้อย.ป.472 1 นัด`
- ตัวอย่าง: `ร้อย.ป.472 1 นัด` → firing sheet count = `4`; `ร้อย.ป.472 2 นัด` → firing sheet count = `8`
- Default สำหรับ `กองร้อย` / `ร้อย` คือ `4 กระบอก`; ถ้าระบบมี `gunCount` ของ firing unit ให้ใช้ `gunCount` จริงแทน default นี้

## 2026-05-18 | content | ปรับ Modal บันทึกผลการยิง
- ตรวจสอบไฟล์ `frontend/src/pages/ScenarioPage.jsx` และ `frontend/src/index.css` เพื่อดูโครงสร้าง Modal `บันทึกผลการยิง` และพื้นที่ตาราง Adjust Fire Record
- เพิ่ม `ObservationCrosshairPanel` สำหรับแสดง Cross Hair ใน Modal `บันทึกผลการยิง`
- แบ่งพื้นที่ Modal โหมด Adjust Fire เป็นตารางด้านซ้ายประมาณ 70% และ Cross Hair ด้านขวาประมาณ 30%
- เพิ่มสเกล Cross Hair แบบ mil scale: แนวดิ่งมีตัวเลขทุก 5 mil และเส้นหลักทุก 10 mil; แนวนอนใช้เส้นย่อย/เส้นหลักเหมือนกันแต่ไม่มีตัวเลข
- เพิ่มการอ่าน Cursor แบบเต็ม 1 mil เพื่อแสดงผลการตรวจ `หน้า/หลัง` ทางระยะ และ `ซ้าย/ขวา` ทางทิศ
- เพิ่ม CSS สำหรับ panel, scale, cursor crosshair, readout และ responsive fallback เมื่อหน้าจอแคบ
- รัน `npm run build` ใน `frontend/` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เปิด Vite dev server สำหรับตรวจ UI ที่ `http://127.0.0.1:5173/`
- ปรับ Cross Hair ตามคำสั่งล่าสุด: ย้ายตัวเลขสเกลจากแกนแนวตั้งไปแสดงบนแกนแนวนอน และให้แกนแนวตั้งแสดงเฉพาะเส้น tick ไม่มีตัวเลข
- รัน `npm run build` หลังปรับ Cross Hair แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มเลขประจำทุก rendered cell ในตาราง Adjust Fire Record ด้านซ้ายด้วย CSS counter แบบ running number 3 หลัก (`001`, `002`, `003`) และใช้ corner tag มุมซ้ายบนของแต่ละ cell
- รัน `npm run build` หลังเพิ่มเลขประจำ cell แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มเส้นตารางใน Adjust Fire Record ให้ชัดขึ้นด้วย border รอบ table, border ทุก `th/td`, เส้นเน้น header และ row striping บาง ๆ เพื่อให้อ่าน cell boundary ง่ายขึ้น
- รัน `npm run build` หลังเพิ่มเส้นตารางแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มการวาดเส้นตารางแบบ grid overlay ใน wrapper ของ Adjust Fire Record พร้อมเพิ่ม contrast ของ border ทุก cell และเส้นกรอบ table เพื่อให้เห็นเส้นตารางชัดกว่าเดิม
- รัน `npm run build` หลังเพิ่ม grid overlay แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับเส้นตาราง Adjust Fire Record ใหม่ให้เรียบขึ้น โดยลด grid overlay แข็ง ๆ เป็น border โทน olive/neon yellow ที่บางและสม่ำเสมอ พร้อม row striping อ่อน ๆ
- ลดความสูง cell ประมาณครึ่งหนึ่งด้วยการลด padding และบีบความสูง inner controls (`h-7/h-8/h-9`) เฉพาะในตาราง Adjust Fire Record
- ยกเลิกการบังคับขนาดตัวอักษรใน modal/table โดยถอด font-size override และ `!important` ที่เคยครอบ `adjust-fire-readable`
- รัน `npm run build` หลังปรับเส้นตาราง/ความสูง cell/ยกเลิก font override แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ย้ายเลขประจำ cell ของ Adjust Fire Record ไปมุมขวาบน และเพิ่ม padding-right ให้ cell เพื่อไม่ให้เลขเบียดหรือทับ object ภายใน cell
- รัน `npm run build` หลังย้ายเลขประจำ cell ไปด้านขวาแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Modal `บันทึกผลการยิง` เป็น Single Surface โดยกำหนด `h/max-h` ของ panel, ปิด overflow ชั้นนอก และให้ summary/table/crosshair scroll หรือย่อภายในพื้นที่ของตัวเองเพื่อไม่ให้ล้นหน้าจอ
- รัน `npm run build` หลังปรับ Single Surface แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แยกช่อง `ประเภท / กระสุน / ชนวน` ใน Adjust Fire Record เป็น 3 คอลัมน์จริง ได้แก่ `ประเภท`, `กระสุน`, `ชนวน` โดยปรับ `colgroup`, header, saved row, draft row และ filler row ให้จำนวน cell ตรงกัน
- รัน `npm run build` หลังแยก 3 คอลัมน์แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับเลขประจำ cell เป็น isolated overlay layer มุมขวาบน สีแดง ไม่มีกรอบ/พื้นหลัง และถอด padding-right ที่เคยกันพื้นที่เพื่อไม่ให้เลขเบียด object ใน cell
- รัน `npm run build` หลังปรับ isolated cell number layer แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้ bug เลขประจำ cell ซ้อนขึ้นไปด้านบน โดยเลื่อนตำแหน่ง overlay ลงมาใน cell (`top: 2px`) และลบ filler row ว่างท้ายตารางที่สร้างเลขปลอมช่วง 163-175 ออก
- รัน `npm run build` หลังแก้เลขซ้อนและลบ filler row แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มคอลัมน์ซ้ายสุดของ Adjust Fire Record ชื่อ `นัดที่` โดยเริ่มนับจาก 1 และนับต่อเนื่องจาก saved rows ไปยัง draft rows
- รัน `npm run build` หลังเพิ่มคอลัมน์ `นัดที่` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- Merge cell header `นัดที่` ระหว่าง header row แรกกับ header row สอง โดยใช้ `rowSpan={2}` และลบ cell `#` ออกจาก header row สอง
- รัน `npm run build` หลัง merge cell `นัดที่` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เอาข้อความบน UI ที่ไม่ต้องการออกจาก Modal ได้แก่ `Adjust Fire Record`, `Cross Hair`, `MIL` และเปลี่ยนข้อความ idle ของ readout เป็นภาษาไทย
- รัน `npm run build` หลังเอาข้อความ label ออกจาก Modal แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่ม global formatter `formatFuzeLabel()` ใน `frontend/src/utils/military.js` เพื่อแสดงชนวน `Q/QUICK` เป็น `ช.ไว` และ `TI/TIME` เป็น `ช.เวลา` โดยยังคงค่า internal เดิมไว้สำหรับ computation/backend
- ปรับ dropdown/display หลักที่เกี่ยวกับชนวนใน CFF, Fire Order, Fire Command, Computation, Hub, Safety, Firing Chart, Firing Sheet, Mission Context, Met Correction และ Special Correction ให้ใช้ label ใหม่
- รัน `npm run build` หลังแก้ global ชนวนแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับสีตัวหนังสือใน Modal `บันทึกผลการยิง` ให้ contrast สูงขึ้น และเพิ่ม color pairing ให้ column ที่สัมพันธ์กัน: `ทางระยะ/แก้ทางระยะ` ใช้ neon yellow, `ทางทิศ/แก้ทางทิศ` ใช้ cyan, `สูงกระสุนแตก/แก้ตำบลกระสุน` ใช้ violet รวมถึง readout ของ Cross Hair ให้ใช้คู่สีเดียวกัน
- รัน `npm run build` หลังปรับ color pairing แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มประเภทการยิง `บันทึกหลักฐานกะกำหนด` ใน Adjust Fire Record ทั้ง saved row และ draft row พร้อมปุ่ม Edit สีเขียวนีออนเพื่อเปิด Modal `บันทึกหลักฐานกะกำหนด`
- เพิ่ม Modal `บันทึกหลักฐานกะกำหนด` แบบ calculator ชั่วคราว ไม่ persist ลง backend โดยมี Underline Toggle `ช.ไว/ช.เวลา`; `ช.ไว` มี panel ทางระยะ (+/- และ 0/10/20) และ panel ทางทิศที่ดึง record ผลการตรวจทางทิศมาเลือกได้ไม่เกิน 4 นัด
- เพิ่ม logic คำนวณทางทิศจากค่า signed (`ซ้าย` เป็นลบ, `ขวา` เป็นบวก), หารด้วยจำนวน record ที่เลือก, คูณ OT Factor, และปัดเป็น nearest 10 ด้วย Banker's Rounding ก่อนแสดงทิศแก้ตรงข้าม
- เพิ่ม CSS สำหรับ Record Evidence modal, Underline Toggle, checked record row และ neon edit button โดยคง color pairing ทางระยะ/ทางทิศ
- รัน `npm run build` หลังเพิ่ม Modal `บันทึกหลักฐานกะกำหนด` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Modal `บันทึกหลักฐานกะกำหนด` ให้เป็น single surface ไม่มี card ซ้อน, ปรับ Underline Toggle `ช.ไว/ช.เวลา` ให้เต็ม width ฝั่งละ 50% และเปลี่ยนปุ่มทางระยะ `เพิ่ม/ลด` ให้ใช้คนละสี
- ปรับตารางทางทิศใน Modal เป็น 3 column (`นัดที่`, `จำนวน`, `ผลการตรวจ`) และเปลี่ยน quota การเลือกให้รวมตามจำนวนยิงจริงไม่เกิน 4 นัด โดย record ที่ทำให้เกิน quota จะเลือกไม่ได้
- ปรับสูตรคำนวณทางทิศให้แตกค่าตามจำนวนยิง เช่น record ยิง 2 นัดจะแสดงซ้ำ 2 ค่าในสูตร, ใช้ denominator `/ 4` เสมอ, คูณ OT Factor และ Banker's Rounding nearest 10 ก่อนแสดงผลแก้ทิศตรงข้าม
- เพิ่ม footer ปุ่ม `บันทึก` ให้ Modal โดย saved row จะ update UI และ PUT backend ทันที ส่วน draft row จะเติมผลแก้ใน draft เพื่อให้ persist เมื่อกดปุ่ม ✓ ของ row เดิม
- รัน `npm run build` หลังปรับ save-to-record แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ save ของ Modal `บันทึกหลักฐานกะกำหนด` สำหรับ saved row ให้ persist `fireType` ไปพร้อม corrections เพื่อไม่ให้ประเภทการยิงย้อนกลับหลัง reload
- รัน `npm run build` หลังปรับ persist `fireType` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับสูตรใน Modal `บันทึกหลักฐานกะกำหนด` ให้แสดงเป็น visual fraction: รายการผลตรวจทางทิศอยู่เหนือเส้นหาร 4, ตามด้วยผลรวมเหนือเส้นหาร 4, แล้วแสดง `ผลหาร × OT Factor value = ผลคูณสุดท้าย`
- ปรับ `computeRecordEvidenceDeflection()` ให้คืนข้อมูลแยกสำหรับ `terms`, `signedSum`, `quotient`, `otFactorValue`, `product` และ `roundedProduct` โดยยังใช้ Banker's Rounding nearest 10 สำหรับผลสุดท้ายที่บันทึก
- เพิ่ม CSS สำหรับ fraction equation ใน Record Evidence modal ให้มี numerator underline, denominator ใต้เส้น และให้สมการ wrap ได้เมื่อพื้นที่แคบ
- รัน `npm run build` หลังปรับ fraction formula แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้ Record Evidence final product rounding จาก nearest 10 เป็น Banker's Rounding step 1 เพื่อให้กรณี `1.5` ปัดเป็น `2` ตาม `ROUNDING_RULE.md`
- ปรับสมการให้แสดงค่าคูณดิบก่อนปัด เช่น `ซ 0.5 × 3 = ซ 1.5 → ซ 2` เพื่อเห็นทั้ง product และ rounded result
- รัน `npm run build` หลังแก้ rounding step แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับเลข `นัดที่` ใน Adjust Fire Record และ Modal `บันทึกหลักฐานกะกำหนด` ให้ยึดจากจำนวนยิงสะสมของ record ก่อนหน้า ไม่ใช่นับตามจำนวนแถว เช่น record ก่อนหน้ายิง 2 นัด record ถัดไปจะเริ่มที่เลขนัดถัดจากจำนวนที่ยิงจริง
- รัน `npm run build` หลังปรับเลข `นัดที่` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มการ plot เลข `นัดที่` จากตาราง Adjust Fire Record ลงใน Crosshair โดยรวมทั้ง saved row และ draft row และข้าม `ยิงซ้ำ` / `จบภารกิจ`
- ปรับ Crosshair ให้แกนทางทิศใช้ exact mil scale แบบ dynamic เริ่มที่ ±40 mil และขยายเป็นหลัก 10 เมื่อค่าทางทิศเกินช่วงเดิม เช่น 57 mil
- ปรับตำแหน่งทางระยะของ plot ให้ใช้ `ผลการแก้` เป็นหลัก โดย `ลด` แปลว่ากระสุนตก `หลัง` จึงวางด้านบน และ `เพิ่ม` แปลว่ากระสุนตก `หน้า` จึงวางด้านล่าง พร้อม visual compression เพื่อไม่ให้จุดหลุดกรอบ
- เพิ่ม marker วงกลมพร้อมเลขนัดใน SVG Crosshair แยกสี saved/draft และมี offset เล็กน้อยเมื่อจุดอยู่ใกล้กัน
- รัน `npm run build` หลังเพิ่ม plot เลขนัดบน Crosshair แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ตรวจสอบ dev server พบว่ามี Vite server เปิดอยู่ที่ `127.0.0.1:5173` แล้ว จึงไม่เปิด server ซ้ำ
- ปรับช่อง `ผลการตรวจทางทิศ` และ `ผลการแก้ทางทิศ` ใน Adjust Fire Record ให้แสดงคำเต็ม `ซ้าย` / `ขวา` แทนตัวย่อ `ซ` / `ข`
- เพิ่มสีแยกสำหรับทางทิศ: `ซ้าย` ใช้โทนแดง/ชมพู และ `ขวา` ใช้โทน cyan เพื่อแยกทิศทางใน cell ให้ชัดขึ้น
- รัน `npm run build` หลังปรับคำเต็มและสีทางทิศแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับสูตรใน Modal `บันทึกหลักฐานกะกำหนด` ให้ผลตรวจทางทิศหักล้างกันตามกติกาใหม่: `ซ้าย = +` และ `ขวา = -`
- เพิ่ม signed helper เฉพาะ Record Evidence เพื่อไม่กระทบ signed value ของ Crosshair ที่ยังต้อง plot ซ้าย/ขวาตามตำแหน่งจริง
- ปรับการแสดงผลรวม/ผลหาร/ผลคูณในสูตรให้ค่าติดลบแสดงเป็น `ข` และค่าบวกแสดงเป็น `ซ` ตามตัวอย่าง `ข 15 / 4 = ข 3.75 × 3 = ข 11.25 → ข 11`
- รัน `npm run build` หลังปรับ signed formula ทางทิศแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่ม helper คำนวณ `นัดที่` แบบ phase counter ตามชนวนใน Modal `บันทึกผลการยิง` โดย normalize `Q/QUICK` เป็น `ช.ไว` และ `TIME/TI` เป็น `ช.เวลา`
- ปรับคอลัมน์ซ้าย `นัดที่`, label เปิด Modal `บันทึกหลักฐานกะกำหนด`, record list ใน Modal ย่อย และ plot บน Crosshair ให้ใช้เลข phase-aware เดียวกัน
- คงคอลัมน์ขวา `นัด` ให้ใช้ `_cffCumulative` เดิม ไม่ reset ตามชนวน เพื่อรักษาความหมาย cumulative รวมของภารกิจ
- เพิ่ม color pairing เฉพาะคอลัมน์ `นัดที่` กับ `ชนวน`: `ช.ไว` ใช้ lime/green และ `ช.เวลา` ใช้ neon yellow/neon yellow พร้อม background/border accent แบบไม่เพิ่มความสูง cell
- รัน `npm run build` หลังปรับ Fuze-Based `นัดที่` color pairing และ phase counter แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ row ประเภท `บันทึกหลักฐานกะกำหนด` ให้คอลัมน์ซ้าย `นัดที่` ว่าง และไม่บวกเข้า phase counter ของ `นัดที่`
- ปรับคอลัมน์ขวา `นัด` ของ row `บันทึกหลักฐานกะกำหนด` ให้แสดง `1` แทน cumulative เดิม และไม่บวกจำนวนยิงเข้า `_cffCumulative` ของ record ถัดไป
- ปรับ label ที่ยังต้องอ้างอิง record นี้ เช่น Modal `บันทึกหลักฐานกะกำหนด` และ Crosshair ให้ใช้เลขอ้างอิง `นัด 1`
- รัน `npm run build` หลังปรับ row `บันทึกหลักฐานกะกำหนด` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ย้อน correction ล่าสุดตามคำสั่งใหม่: row `บันทึกหลักฐานกะกำหนด` กลับมาแสดง `นัดที่` ในคอลัมน์ซ้ายตาม phase counter และ match สีของ `ชนวน` เพราะเป็นการตรวจหลังยิงไปแล้ว
- ปรับคอลัมน์ขวา `นัด` ให้แสดงเลขสิ้นสุดของ phase ตามชนวน (`phase end round`) เช่น `ช.เวลา` ยิงไปล่าสุด 1 แล้วบรรทัดใหม่ยิง 1 นัดจะแสดง 2
- ปรับปุ่ม `เพิ่มบรรทัด` ให้บรรทัดใหม่ inherit `ชนวน` จาก last record เพื่อให้นับต่อจาก phase ของชนวนล่าสุดอัตโนมัติ
- รัน `npm run build` หลังปรับ phase counter/latest fired behavior แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ศึกษา cell ตัวอย่างล่าสุดและปรับคอลัมน์ขวา `นัด` ให้ยังใช้ `endRound` เดิมเป็นหลัก แต่กรณี row แรกและกรณี record ถัดไปเปลี่ยน phase ชนวน จะใช้เลข `นัดที่` ของ record ถัดไป เพื่อให้ Cell 032 เป็น `2` และ Cell 102 เท่ากับ Cell 105
- เพิ่ม color pairing ให้คอลัมน์ขวา `นัด` ใช้สีเดียวกับ `ชนวน` ของ row ปัจจุบัน เช่น Cell 102 ใช้สีเดียวกับ Cell 094
- รัน `npm run build` แล้ว build fail ที่ `frontend/src/components/Safety/safetyMath.js:529` จาก syntax error นอก scope CFF (`};` เกิน/ผิดตำแหน่ง); ยังไม่ได้แก้ไฟล์ Safety เพราะเป็นงานคนละส่วน
- แก้ทิศทาง mapping ตามคำสั่งล่าสุด: `Cell 105` เป็นฝ่ายดึงค่าให้เท่ากับ `Cell 102` ไม่ใช่ให้ `Cell 102` เปลี่ยนตาม `Cell 105`
- ปรับ phase metadata ให้แยก `leftRound`, `rightRound`, `leftToneClass` สำหรับ row `บันทึกหลักฐานกะกำหนด` โดย Cell 105 ใช้ค่า/สีจาก record ก่อนหน้า ส่วน Cell 108 ยังใช้สีชนวนจริงของ row นั้น
- คง Cell 032 เป็น `2` ด้วย `rightRound` ของ row แรก และให้ phase `ช.เวลา` หลัง row `บันทึกหลักฐานกะกำหนด` นับต่อจากจำนวนที่ยิงใน row นั้น
- รัน `npm run build` หลังแก้ Cell 105 mapping แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้กรณี Cell 091 + Cell 095 ให้สะท้อนที่ Cell 102 เมื่อ record ถัดไปเป็น `บันทึกหลักฐานกะกำหนด` โดยคำนวณ `rightRound = displayRound + shotCount`
- ทำให้ Cell 105 ของ row `บันทึกหลักฐานกะกำหนด` mirror ค่า `rightRound` จาก record ก่อนหน้า จึงได้ค่าเท่ากับ Cell 102 ตาม requirement ล่าสุด
- รัน `npm run build` หลังแก้ Cell 102/105 calculation แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับสูตรคอลัมน์ขวา `นัด` ให้ใช้ `displayRound + shotCount` ทุก row แทนการใช้เลขนัดสุดท้าย เพื่อให้ Cell 119 + Cell 123 = Cell 130
- รัน `npm run build` หลังแก้ Cell 130 calculation แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มหัวข้อ `Rule | การนับกระสุนใน CFF Adjust Fire Record` เพื่อบันทึกหลักการของ `Cell 001`, `Cell 003`, `Cell 006`, สูตรปกติ `Cell 001 + Cell 003 = Cell 006` และข้อยกเว้นเมื่อเปลี่ยน `กระสุน` หรือ `ชนวน`
- ปรับ phase key ของ Modal `บันทึกผลการยิง` ให้ใช้ `ammoType + fuzeType` แทนการใช้ `fuzeType` อย่างเดียว โดย `ประเภทการยิง` ไม่ทำให้เริ่มนับ phase ใหม่
- ปรับการคำนวณเลขนัดให้ Record ที่เปลี่ยน `กระสุน` หรือ `ชนวน` ยังคง `Cell 001` จาก Record ก่อนหน้า แต่ให้ `Cell 006` เริ่ม phase ใหม่ด้วยค่าเท่ากับจำนวนยิงของ Record นั้น
- เพิ่มเส้นคั่นสีตัดบาง ๆ ระหว่างกลุ่ม `ผลการตรวจ` และ `ผลการแก้` ในตาราง Adjust Fire Record โดยไม่เพิ่มความสูงของ cell
- ปรับปุ่ม `เพิ่มบรรทัด` ให้ inherit `กระสุน` และ `ชนวน` จาก Record ล่าสุด เพื่อไม่ reset phase โดยไม่ตั้งใจ
- รัน `npm run build` หลังปรับ Rule การนับกระสุนแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Crosshair ใน Modal `บันทึกผลการยิง` ให้ไม่ plot record ที่ใช้ชนวน `ช.เวลา` (`TIME/TI`) โดยยังคงแสดง record เหล่านั้นในตารางตามปกติ
- รัน `npm run build` หลังซ่อน `ช.เวลา` จาก Crosshair แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับเงื่อนไข Crosshair ให้สังเกตจากสี/phase ของ Column 1 (`นัดที่`) เป็นหลัก โดย plot เฉพาะ record ที่ Column 1 เป็นคู่สี `ช.ไว`; กรณี row ปัจจุบันเป็น `ช.เวลา` แต่ Column 1 ยังอ้างอิงนัด `ช.ไว` เดิมจะยัง plot ได้
- รัน `npm run build` หลังปรับ Crosshair ให้อิงสี Column 1 แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- เพิ่มเนื้อหา tab `ช.เวลา` ใน Modal `บันทึกหลักฐานกะกำหนด` เป็น layout 2 column แบบ single surface: ซ้าย 40% สำหรับ record `ช.เวลา` ราย shot และขวา 60% สำหรับเลือก 4 เงื่อนไขแบบเลือกได้กรณีเดียว
- ดึง saved/draft row ที่เป็นชนวน `TIME/TI` มา expand ตาม `shotsCount`; shot แรกใช้ค่า `สูงกระสุนแตก` จากตารางหลัก ส่วน shot ถัดไปมีช่อง `สกต.` ให้กรอกชั่วคราวใน modal
- เพิ่มการคำนวณ ช.เวลา: เงื่อนไขแตกอากาศ 4 นัดใช้ `(sum / 4) × OT Factor - 20` แล้วปัด nearest 5 พร้อมแปลงผลบวกเป็น `ต่ำลง` และผลลบเป็น `สูงขึ้น`; เงื่อนไขอื่นบันทึก `—` หรือ `สูงขึ้น 10` ตาม rule
- ปรับปุ่มบันทึกของ Modal ให้รองรับ tab `ช.เวลา` โดยเขียนผลกลับ `correctionBurst` / `correctionBurstDirection` ใน column `ผลการแก้ > แก้ตำบลกระสุน`; saved row PUT backend ทันที ส่วน draft row รอปุ่ม ✓ ของ row เดิม
- เพิ่ม CSS สำหรับ `record-evidence-time-grid`, time table, condition list และ checked/disabled state โดยคง single surface และ responsive ไม่ให้ modal ล้น
- เพิ่มการ clear ค่า `correctionBurst` override เมื่อ user แก้ `สูงกระสุนแตก` หรือทิศแก้ สกต. เอง เพื่อไม่ให้ผลจาก Modal `ช.เวลา` บังการคำนวณปกติ
- รัน `npm run build` หลังเพิ่ม tab `ช.เวลา` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้เลข `นัดที่` ใน tab `ช.เวลา` ของ Modal `บันทึกหลักฐานกะกำหนด` ให้ relabel เป็น running number ต่อเนื่องหลัง expand ทุก shot แล้ว เพื่อไม่ให้เลขซ้ำหรือขาดช่วงจาก phase metadata ของแต่ละ record
- รัน `npm run build` หลังแก้เลข `นัดที่` ใน tab `ช.เวลา` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Column Cell 003 (`จำนวน` / `นัด/ยิง`) ให้ลดได้ถึง `0` ด้วยคลิกขวา และเมื่อค่าเป็น `0` ให้แสดงเป็นช่องว่างแทน `0` หรือ `—`
- ปรับ save payload ของ draft row และ saved row ให้ preserve `ammo.count = 0` ไม่แปลงกลับเป็น `1`
- ปรับ metadata การนับกระสุนให้ `shotsCount = 0` หมายถึงไม่ยิงเพิ่ม: `Cell 006` แสดงค่าเดียวกับ `Cell 001` และไม่ advance phase counter; Modal `บันทึกหลักฐานกะกำหนด > ช.เวลา` ไม่สร้าง shot row จาก Record จำนวน 0
- รัน `npm run build` หลังปรับ Cell 003/006 จำนวน 0 แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ tab `ช.เวลา` ใน Modal `บันทึกหลักฐานกะกำหนด` โดยเอาคำว่า `Check Box` ออกจาก header แต่คงคอลัมน์เลือกไว้ และให้ checkbox แสดงเฉพาะเมื่อเลือกเงื่อนไข `แตกอากาศ 4 นัด`
- เปลี่ยนช่อง `สกต.` ให้ใช้ toggle คำเต็ม `แตกอากาศ` / `กระทบแตก` โดยยัง map ค่า internal เป็น `อ` / `ท` เหมือนเดิม และเพิ่ม glow ให้ช่องกรอกตัวเลขเมื่อเป็น `แตกอากาศ`
- ปรับ logic เงื่อนไข `ช.เวลา` ให้ข้อ 2 แสดง/บันทึก `—` และข้อ 3-4 แสดง/บันทึก `สูงขึ้น 10` ได้ทันทีโดยไม่ต้องเลือก checkbox; ข้อ 1 ยังต้องเลือกแตกอากาศครบ 4 ค่า
- รัน `npm run build` หลังปรับ tab `ช.เวลา` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้เงื่อนไข `ช.เวลา` กรณี `แตกอากาศ 1 นัด กระทบแตก 3 นัด` ให้ผลการแก้เป็น `สูงขึ้น 20` โดยคงกรณี `แตกอากาศ 2 นัด กระทบแตก 2 นัด` เป็น `สูงขึ้น 10`
- รัน `npm run build` หลังแก้ผลการแก้ `แตกอากาศ 1 / กระทบแตก 3` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับตาราง Modal `บันทึกผลการยิง` ให้ลดพื้นที่ action columns เดิมของ Cell 019/020 ลงครึ่งหนึ่ง, เปลี่ยนปุ่มจัดการ/ลบเป็นปุ่มวงกลมขนาดเล็ก และโยกพื้นที่ไปเพิ่มความกว้างให้ Column Cell 008 (`ประเภท`)
- Merge header `จัดการ` เดิมของ Cell 007 ให้คร่อม action columns ทั้งสองและคร่อม header สองแถว ทำให้ header Cell 019/020 ไม่แยกชื่อ `จัดการ` / `ลบ` อีก
- รัน `npm run build` หลังปรับ action columns และ header merge แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- Merge body cell สองคอลัมน์ท้ายของ Modal `บันทึกผลการยิง` เข้าด้วยกันด้วย `colSpan={2}` และแสดงปุ่มจัดการ/ลบอยู่ใน cell เดียวกันแบบ centered action group
- ปรับสีปุ่ม action ให้ตัดกันชัดขึ้น: ปุ่มบันทึก/แก้ไขใช้โทน lime/blue พร้อม glow และปุ่มลบใช้โทน red พร้อม glow
- ปรับ CSS ตารางให้ object ใน cell จัดอยู่ middle/center ทั้งแนวตั้งและแนวนอนมากขึ้น
- รัน `npm run build` หลัง merge body action cell และปรับ alignment แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Modal `บันทึกหลักฐานกะกำหนด` ให้ตอนเปิดอ่านค่าที่เคยบันทึกจาก source row ทั้ง saved/draft แล้วแสดงแถบ `ค่าที่บันทึกไว้` พร้อม `แก้ทางระยะ`, `แก้ทางทิศ`, และ `แก้ สกต.`
- Hydrate ค่า control ที่อ่านกลับได้จาก record เดิม เช่น `แก้ทางระยะ` และเงื่อนไข `ช.เวลา` สำเร็จรูป (`—`, `สูงขึ้น 10`, `สูงขึ้น 20`) เพื่อให้เปิด modal แล้วเห็นสถานะที่เคยบันทึกไว้
- รัน `npm run build` หลังเพิ่ม saved snapshot ใน Modal `บันทึกหลักฐานกะกำหนด` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Panel ซ้ายของ Modal `บันทึกผลการยิง` โดยถอดเส้นขอบล่างของ table frame และย้ายปุ่ม `เพิ่มบรรทัด` ไปอยู่ใน footer ของ panel ซ้ายด้วย `adjust-fire-record-footer`
- ถอดเส้นใต้บริเวณปุ่ม `เพิ่มบรรทัด` เพื่อไม่ให้เกิดเส้นฟ้าคั่นใต้ตาราง/ใต้ปุ่ม
- รัน `npm run build` หลังปรับ footer ปุ่มเพิ่มบรรทัดและถอดเส้นล่างแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- Cut out เส้นฟ้าใต้ปุ่ม `เพิ่มบรรทัด` ที่ยังเหลือ โดยถอด `border-bottom` แบบ scoped จาก `adjust-fire-workspace`, `adjust-fire-record-pane`, footer, table frame, crosshair panel และ readout ใน Modal `บันทึกผลการยิง`
- รัน `npm run build` หลัง cut out เส้นฟ้าใต้ปุ่มแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ขยายปุ่ม `เพิ่มบรรทัด` ใน Panel ซ้ายของ Modal `บันทึกผลการยิง` ให้เต็มความกว้าง panel โดยใช้ class เฉพาะ `adjust-fire-add-row-btn`
- ปรับปุ่ม `เพิ่มบรรทัด` ให้เด่นขึ้นด้วยสี lime contrast, glow, uppercase spacing และ hover brightness เพื่อแยกจากพื้นหลังชัดเจน
- รัน `npm run build` หลังขยายและเน้นปุ่ม `เพิ่มบรรทัด` แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ Crosshair readout ใน Modal `บันทึกผลการยิง` ให้แบ่งเป็น 2 column: ฝั่งซ้าย `ทางระยะ` และฝั่งขวา `ทางทิศ`
- ปรับ readout ให้แต่ละฝั่งแสดง 2 บรรทัด โดยบรรทัดแรกเป็น label และบรรทัดที่สองเป็นค่าที่ cursor ตรวจได้
- รัน `npm run build` หลังปรับ Crosshair readout แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับเลข `นัดที่` ในฝั่ง `ผลการแก้` ของ Modal `บันทึกผลการยิง` สำหรับกรณีเปลี่ยน `กระสุน` หรือ `ชนวน`: เมื่อเริ่ม phase ใหม่และมีจำนวนยิงมากกว่า 0 ให้แสดงเริ่มที่ `1` เพื่อให้การนับของ phase ใหม่ตรงกัน
- ผูก label ที่ใช้เปิด Modal `บันทึกหลักฐานกะกำหนด` ให้ใช้เลขเดียวกับคอลัมน์ `นัดที่` ของ row `ผลการแก้` หลัง phase reset เพื่อไม่ให้ row เดียวกันแสดงคนละเลข
- รัน `npm run build` หลังแก้การนับนัด phase ใหม่แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับ footer ฝั่ง `ผลการแก้` ใน Modal `บันทึกผลการยิง` ให้ปุ่ม `เพิ่มบรรทัด` และ `จบภารกิจ` ใช้ความกว้างเท่ากันแบบ 50/50
- เปลี่ยนปุ่ม `จบภารกิจ` ให้เพิ่ม draft row เฉพาะตาราง `ผลการแก้` โดยยังไม่ save ทันที และไม่สร้าง record ฝั่ง `ผลการตรวจ`
- ปรับ save path ของ row `จบภารกิจ` ให้ไม่ merge กับ observation-only row แม้เลขนัดจะตรงกัน และยัง set mission status เป็น `END_OF_MISSION` หลังบันทึก
- รัน `npm run build` หลังปรับ footer/EOM draft row แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับหัวคอลัมน์ฝั่ง `ผลการตรวจ` จาก `นัดที่` เป็น `นัด`
- เพิ่มปุ่มลบใน column `จัดการ` ของทุก row ฝั่ง `ผลการตรวจ`; draft row จะถูกลบจาก UI และกันไม่ให้ auto-pending row เดิมถูกสร้างกลับทันที ส่วน saved row แบบ observation-only จะลบ round และ saved row แบบ combined จะล้างเฉพาะ field ผลการตรวจโดยคงผลการแก้ไว้
- รัน `npm run build` หลังเพิ่มปุ่มลบผลการตรวจแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- ปรับเลข `นัด` ฝั่ง `ผลการตรวจ` ใน Modal `บันทึกผลการยิง` ให้ reset ตาม phase `กระสุน/ชนวน` เหมือนฝั่งผลการแก้: เมื่อเริ่มกระสุนหรือชนวนใหม่จะแสดงเริ่มที่ `1` แทนการนับต่อจาก phase เดิม
- แยก `roundLabel` จริงสำหรับ save/search ออกจาก `displayLabel` ที่ใช้แสดงผล เพื่อให้การนับใน UI reset ได้โดยไม่ชนข้อมูล backend หรือ record เดิม
- รัน `npm run build` หลังปรับการนับนัดฝั่งผลการตรวจแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้ bug การนับ `นัด` ฝั่ง `ผลการตรวจ` ที่เริ่ม `1` ทั้งที่ `กระสุน/ชนวน` เดียวกัน โดยให้ requirement ใช้ saved draft ใน modal แทน backend raw value เพื่อให้ phase ที่กำลังแก้ใน UI ตรงกับฝั่ง `ผลการแก้`
- ปรับ helper `buildObservationRequirements` ให้รองรับทั้ง saved round raw และ draft row เพื่อใช้ phase key เดียวกันกับตารางปัจจุบัน
- รัน `npm run build` หลังแก้ phase source ฝั่งผลการตรวจแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้การนับ `นัด` ฝั่ง `ผลการตรวจ` จาก `1, 1, 2, 3` ให้เป็น `1, 2, 3, 4` เมื่อยังใช้ `กระสุน/ชนวน` เดียวกัน โดยเพิ่ม implicit fired shot นัดแรกเข้า phase counter ก่อนคำนวณแถวผลการแก้
- คง rule reset เมื่อเริ่ม `กระสุน/ชนวน` ใหม่: phase ใหม่ยังเริ่ม `1` แต่ถ้า phase เดิมต้องนับต่อจากนัดแรก
- รัน `npm run build` หลังแก้ implicit first-shot phase counter แล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
- แก้ต่อเนื่องกรณีเปลี่ยน `กระสุน/ชนวน` แล้วใช้กระสุน/ชนวนนั้นยิงต่อ: ฝั่ง `ผลการตรวจ` จะนับ `1, 2` ใน phase ใหม่นั้น ไม่ใช่ `1, 1`
- แยก observation phase counter ออกจาก helper ของฝั่ง `ผลการแก้` เพราะ helper เดิมใช้กติกา Cell 006 ที่ row เปลี่ยน phase แสดงเท่ากับจำนวนยิง ทำให้ row ถัดไปไม่ advance
- รัน `npm run build` หลังแก้ observation phase counter แบบต่อเนื่องแล้ว build ผ่าน; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB
