---
tags: [agentic, gunline, gunapp, phase-2a]
source: session
---

# Gun App — Phase 2A

หน้านี้เป็นบันทึกเฉพาะของ `Gun App` สำหรับ Phase 2A ของ `Gun Line Automation Layer` แยกจาก [[system-development-approach|System Development Approach — Session Notes]] เพื่อให้รายละเอียดเครื่องปืนไม่ปนกับ Big Picture และ Software Architecture ระดับภาพรวม

## Purpose

- ใช้เป็นแหล่งอ้างอิงหลักสำหรับงาน `gunline-app/`
- บันทึกพฤติกรรมปัจจุบันของเครื่องปืนใน Phase 2A
- แยกข้อสรุปด้าน UI, data flow, status flow และข้อจำกัดของ prototype ออกจากหน้า architecture หลัก
- ใช้ตรวจก่อนแก้งาน Gun App, Target List, FP modal, READY/HOLD/FIRE และ dev watcher

## Mobile Web Primary Path

- หลังสรุปรอบนี้ ทางหลักของเครื่องปืนเปลี่ยนเป็นหน้า web application ที่ `/gunline` สำหรับ role `GUN`
- ผู้ใช้เปิด browser บนโทรศัพท์ไปที่ URL เครื่องแม่โดยตรง เช่น `http://<Master-IP>:5173` จึงไม่มีช่องกรอก `Master IP` ในตัว Gunline Mobile
- Frontend ใช้ React + Vite + Tailwind เดิมของระบบ ไม่เพิ่ม Bootstrap framework เพื่อเลี่ยงการชน style และ dependency
- Login ด้วย role `GUN` แล้ว redirect ไป `/gunline`; หาก `GUN` เข้า `/` จะถูกส่งไป `/gunline`
- หน้า `/gunline` ใช้ `/api/gunline` เดิมสำหรับ `me`, `commands`, `received`, `ready`, `hold`, และ `fire`
- Realtime ใช้ Socket.IO โดย join room ตาม `Scenario` และ refresh เมื่อมี event `gunline:commands:updated`; ยังมี polling fallback ทุก 5 วินาที
- UI mobile เป็น portrait-first: header บริบทปืน, Target List ใน left sidebar, DF/QE ขนาดใหญ่, detail block, modal บันทึกการยิง และ sticky footer `READY/HOLD` + `FIRE`; role `GUN` ไม่มี manual FP picker เพราะใช้ FDO Active FP
- ปุ่ม `ออก` ของ Mobile Web ต้องเปิด modal ยืนยันก่อน logout จริง เพื่อกันการแตะพลาดบนโทรศัพท์
- Windows WPF ใน `gunline-app/` ถูกพักไว้เป็น legacy/fallback และไม่ใช่แนวทางพัฒนาหลักหลัง Mobile Web พร้อมใช้งาน

## Current Phase 2A Behavior

- Gun App เป็น receiver/confirmation app สำหรับเครื่องปืนรายกระบอก โดยยึดแนวคิด `1 user mapping = 1 gun`
- ผู้ใช้ login ด้วย `ID` และ `Password`; ไม่กรอก Gun No. เอง เพราะ Admin map user กับ `Scenario + Unit + Gun No.`
- App ดึง Fire Command จากเครื่องแม่ผ่าน `/api/gunline` และใช้ Socket.IO realtime พร้อม visible-tab reconciliation ทุก 5 วินาที แม้ socket ONLINE เพื่อกู้ event ที่พลาด
- หน้า role `GUN` มีปุ่ม `SYNC` ขวาบนสำหรับบังคับดึง mapping/commands ล่าสุดแบบ no-cache; ระหว่างทำงานต้องแสดง loading และกันการกดซ้ำ. การ sync คง target/record ที่เปิดและห้ามแก้ READY/FIRE หรือ immutable dispatched evidence
- App แสดงเฉพาะ Fire Order ที่ออกแล้ว ไม่แสดง compute preview หรือ draft
- เครื่องปืนไม่อ่านฐานข้อมูลโดยตรง และไม่เปลี่ยน Fire Order, computation หรือ workflow หลัก

## Header And FP Context

- Header แสดงรูปแบบ `Gun#<n> <ชื่อหน่วย> | <ชื่อ FP> <EEEE NNNN> ALT <สูง>`
- ตัวอย่างที่ต้องการ: `Gun#1 ร้อย.ป.472 | รด.1 9296 8664 ALT 366`
- ชื่อ FP ของ role `GUN` ใช้ `FiringUnit.activeFiringPointId` ที่ FDO กำหนดและสลับตาม realtime refresh; หน้า XO ยังคงใช้ FP ที่เลือกใน modal
- หาก FDO ยังไม่กำหนด Active FP ให้แสดง `รอ FDO ACTIVE FP`, ไม่ fallback ไป FP แรกหรือ FP จาก command ล่าสุด และไม่แสดง grid/ALT ปลอม
- Header ใช้สีตัดกันเพื่อให้ผู้ใช้แยกบริบทได้เร็ว: gun/unit เป็นเหลืองนีออน, separator เป็น muted, FP เป็นเขียว/ฟ้า, grid/ALT เป็นสีอ่อน

## Active FP And Target List

- FDO Active FP เป็น source of truth สำหรับ role `GUN`; ซ่อนปุ่ม/Modal เลือก FP และเปลี่ยน header, Target List, command กับ active record ไป FP ใหม่อัตโนมัติ
- Gun ต้อง refresh จาก event `gunline:commands:updated`, assignment, Fire Order, round add/update/delete, mission status, Firing Sheet, chart, entity และ sync compatibility; ทุก event เข้า refresh queue เดียวเพื่อไม่ให้ response เก่าเขียนทับ state ใหม่
- Reconciliation ที่ snapshot ไม่เปลี่ยนต้องคง target/record ที่กำลังดู; หลักฐานใหม่ของ target ปัจจุบันใช้ behavior สลับนัดล่าสุด ส่วน target อื่นคง `NEW` โดยไม่สลับ target. กฎ explicit first dispatch และ immutable evidence หลัง FIRE ไม่เปลี่ยน
- mapping ของ Gun ต้องส่งรายการ FP ระดับ Scenario เพื่อรองรับ Active FP แบบ shared ที่ไม่ได้เป็น legacy child ของ Unit นั้น; ลำดับใช้ `FiringPoint.sortOrder` กลาง
- เมื่อ FDO เคลียร์ Active FP ให้ Target List แสดง `รอ FDO ACTIVE FP`, ไม่แสดง command ใด และปิด READY/FIRE; หน้า XO ไม่เปลี่ยน workflow
- เมื่อ Active FP เปลี่ยนให้ปิด Record/FP modal ที่อาจค้างและล้าง transient command/record selection เท่านั้น ห้าม reset READY/FIRE, shot progress หรือ unread evidence ที่ persist อยู่ของแต่ละ FP
- backend ของ `received/ready/hold/fire` ต้องตรวจซ้ำว่า command ตรง Active FP ปัจจุบัน; ไม่มี Active FP ใช้ `409 GUNLINE_ACTIVE_FP_REQUIRED`, command ของ FP เก่าใช้ `409 GUNLINE_ACTIVE_FP_MISMATCH`
- หน้า XO ยังคงใช้ปุ่ม `FP` เปิด modal สำหรับเลือก Firing Point ตาม workflow เดิม
- Modal ของ Gun App ทุกตัวที่เปิดผ่าน `ShowModal(...)` ต้องมี black shade คลุมพื้นหลัง เพื่อแยก modal ออกจากหน้าหลักอย่างชัดเจน
- การเลือก FP ของ XO เป็น display/filter-only และไม่เปลี่ยน Active FP, Fire Order, computation, DB state หรือ backend workflow
- Target List ของ Mobile Web อยู่ใน left sidebar เปิดด้วยปุ่ม hamburger ซ้ายสุดของ Header
- Sidebar ใช้ black scrim คลุมพื้นหลัง มีปุ่มปิด `X` และแสดงจำนวนรายการที่ match กับ FP ที่เลือก
- เมื่อแตะ target ใน sidebar ให้เลือก target นั้นและปิด sidebar ทันที เพื่อให้เหมาะกับการใช้งานบนโทรศัพท์
- Target List แสดงรายการ command/target ที่ match กับ FP ที่เลือก
- Target List ของ Gun กรองด้วย mapping `Scenario + Firing Unit + Gun No. + Active FP`; relational `GunlineCommand.firingUnitId` ต้องตรงกับ `commandData.firingUnitId` จาก Fire Order ล่าสุดเสมอ เมื่อ re-issue หรือเปลี่ยน Unit ของคู่ Mission + FP เดิม backend ต้องย้าย ownership ของ command เดิมไป Unit ล่าสุด เพื่อไม่ให้ target ถูกซ่อนจากปืนที่ได้รับคำสั่งจริง
- Target List เป็น single surface: ไม่มี subheader บริบท FP/grid/ALT และไม่ทำแต่ละ record เป็น card
- Target List แสดงค่าแบบ single line `Target Number | DF | QE`; selected row ใช้ underline สีเด่น
- ค่าในแต่ละ column อยู่กึ่งกลาง และใช้สี target เป็นเหลืองนีออน, DF/QE เป็นเขียวสว่าง
- เมื่อ command ของ target ปัจจุบันมี canonical EOM row ที่ตรง exact `Mission + Firing Unit + Active FP` หน้า role `GUN` คง layout เดิมและแสดงกรอบ/เรืองแดงค้างแบบ non-blocking พร้อมป้าย `จภ. / EOM`; Target List, SYNC, DF/QE, รายละเอียด และ Record ยังเปิดได้. ซ่อน footer READY/HOLD/FIRE ทั้งชุด. Target อื่นหรือ EOM ของ Unit/FP อื่นห้ามทำให้หน้าปัจจุบันแดง และ XO ไม่ใช้ state นี้
- Target List แสดง tag `EOM` ของ command ที่จบแล้ว; เลือก target อื่นแล้ว red state หาย. Gun ฟัง `mission:status` เพื่อเข้า/ออก EOM แบบ realtime และ backend ปฏิเสธทุก Gun status mutation ของ EOM command ด้วย `409 GUNLINE_END_OF_MISSION`
- ถ้า active record เป็น `ช.เวลา` ให้ทั้งการ์ด `ชนวน / ช.เวลา` และการ์ด `ว.` ของนัดเดียวกันใช้ surface เดียวกับ DF/QE (`lime-400` background, `lime-300` border, black label/value) พร้อม static glow รอบนอก; ค่า `ว.` ใน Record และ tag `ช.เวลา` ใช้ `lime-300`. คงข้อความ/accessible label เพื่อไม่พึ่งสีอย่างเดียว และ XO ไม่ใช้ cue นี้
- ถ้า Gun กระบอกนั้นอยู่ในสถานะ `บรรจุแต่ไม่ยิง` (`fireAllowedForGun=false`) ให้การ์ด `ชนวน` และ `ว.` ใช้เหลืองนีออน/เหลืองนีออน surface เดียวกับ DF/QE และให้ cue นี้มีลำดับสูงกว่าสีเขียวของ `ช.เวลา`; คง accessible label `บรรจุแต่ไม่ยิง`.

## Incoming Operational Alerts

- Gun แสดง persistent global Command Alert ทุกครั้งที่ได้รับ Fire Order issue/re-issue, evidence dispatch/re-dispatch, EOM, ยกเลิก EOM และ Active FP set/change/clear. Recipient ต้องตรง exact `Scenario + Firing Unit + Gun Number + Active FP`; ไม่ backfill เหตุการณ์เก่า.
- ใช้ surface เดียวกับ FDO/Observer: backdrop สีดำ block ทั้ง viewport, card อยู่กึ่งกลางขนาด `720 × 270px` บน desktop และสูง `250px` บน mobile พร้อม safe-area. คิวเรียงเก่าสุดก่อน, แสดงซ้อนสูงสุด 3 ชั้นพร้อม `+N ALERTS` และรับ interaction เฉพาะ card หน้า.
- แตะ card/backdrop หรือกด Enter/Space/Escape แล้ว optimistic fade ภายใน `150 ms`; ใช้ focus trap/body scroll lock, ACK ล้มเหลวต้องคืน card พร้อม error และ pending API ต้องกู้คิวหลัง refresh/reconnect/กลับ foreground.
- Fire Order/หลักฐาน/ยกเลิก EOM/Active FP ใช้ blue dispatch surface; EOM ใช้ red fire surface. Kicker ใช้ `END OF MISSION`, `END OF MISSION CANCELLED` และ `FIRING POINT UPDATE` ตาม event. Active FP แสดง `FP <ชื่อ>` แทน Target และ sender ใช้ Fire Station ที่ actor เป็น Owner ที่ยืนยันได้ มิฉะนั้น `ไม่ระบุ`.
- ห้ามสร้าง persistent Gun alert จาก polling, manual `SYNC`, chart/entity refresh, raw Firing Sheet write หรือ READY/FIRE ที่ Gun กดเอง. Target List `NEW`/unread ไม่ถูกล้างด้วย stack acknowledgement.
- หลักฐาน target ปัจจุบันยังสลับนัดล่าสุดอัตโนมัติและ flash เขียว 10 ครั้ง; target อื่น flash เหลืองนีออน 1 ครั้ง, ขึ้น `NEW` ที่ปุ่ม/Target List และไม่สลับ target. Command Alert อยู่เหนือ flash ขณะ pending; Reduced Motion ใช้ static frame.
- Backend ต้อง persist alert ใน transaction เดียวกับ canonical Fire Order/dispatch/EOM/Active FP write และ emit หลัง commit; หาก persist ล้มเหลว canonical write ต้อง rollback.

## Fire Command Display

- DF และ QE เป็นข้อมูลหลักของหน้าจอเครื่องปืน
- ใน Mobile Web การ์ด DF/QE ใช้สีพื้นหลังเพื่อสื่อหน้าที่ของปืน: สีเขียวหมายถึงปืนนี้ต้องตั้งหลักฐานและต้องยิง, เหลืองนีออนหมายถึงต้องตั้งหลักฐานแต่ไม่ต้องยิง, และเมื่อไม่มี target ใช้พื้นเข้ม/กลาง
- หลังสถานะ `FIRED` การ์ด DF/QE ยังคงสีตามหน้าที่เดิม ส่วนสถานะยิงแล้วดูจากปุ่ม `FIRED`
- Panel ขวา header แสดง target number และ Method คำเต็มตรงกลาง เช่น `AA1019 : ยิงหาผล` โดยไม่เติม `TGT`, ไม่แสดงเวลา `CMD`, และไม่ใช้ badge/card ซ้อน
- Method คำเต็มใช้ mapping จาก warning order เช่น `ปรับการยิง`, `ยิงหาผล`, `ยิงข่ม`, `ยิงข่มฉับพลัน`, `ควันฉับพลัน`, `แนวยิงป้องกันขั้นสุดท้าย`
- รายละเอียดประกอบอยู่ใต้ header และเรียงตาม Firing Sheet: `หน่วยยิง`, `จำนวน`, `กส.`, `งวดงาน`, `บจ.`, `ชนวน`, `ว.`, `ว.แล่น`
- ภารกิจ `ADJUST FIRE` ต้องแสดง `หน่วยยิง + Adjusting Element` เช่น `ร้อย.472 #2` เพื่อให้รู้ว่าปืนใดเป็น adjusting element
- `จำนวน` แสดงเป็นเลขวงกลม เช่น `①` โดยหมายถึงจำนวนต่อกระบอกตาม Fire Order ไม่ใช่ยอดรวมทั้งหน่วย
- `ว.แล่น` ต้องอ่าน source เดียวกับ Firing Sheet Cell 117: `computationSnapshot.values.tableReadings.F.tof` ก่อน แล้ว fallback ไป `computedData.tableReadings.tof`
- ภารกิจ `ADJUST FIRE` แสดง `ใน ยผ.` ในพื้นที่เดียวกับ `ว.` เมื่อไม่มี time fuze เพื่อไม่เพิ่ม card ใหม่
- ปุ่ม `แผ่นบันทึกการยิง` แสดงเฉพาะภารกิจ `ADJUST FIRE` ใน Footer เหนือปุ่ม READY/FIRE; เมื่อ EOM ให้ซ่อน READY/FIRE แต่คงปุ่ม Record ไว้. ปุ่มเปิด Record modal แบบ near-full viewport พร้อม black shade; modal เป็น scroll owner ทั้งแนวนอนและแนวตั้ง โดยไม่บังคับหมุนอุปกรณ์
- Record modal อ่านค่าแบบ read-only จาก `FiringSheet.cellValues` ล่าสุดของ mission โดยนับคำสั่งยิงเริ่มแรกของ `ADJUST FIRE` เป็น `นัดที่ 1` ก่อน แล้วจึงตามด้วย record row ปัจจุบัน
- `นัดที่ 1` ใช้ initial fire command cells เช่น `Cell 106` สำหรับ `DF`, `Cell 89` สำหรับ `CHT DF`, `Cell 87` สำหรับ `RG`, `Cell 91` สำหรับ `QE`, `Cell 121` สำหรับจำนวน และ `Cell 96/102` สำหรับชนิดกระสุน/ชนวน
- record row ปัจจุบันยังเริ่มที่ `Cell 144` และ stride `16` cell ต่อหนึ่งนัด แต่แสดงเป็น `นัดที่ 2, 3, ...` เพราะ `นัดที่ 1` ถูกใช้กับคำสั่งยิงเริ่มแรกแล้ว
- จำนวนของ `นัดที่ 2+` ต้องอิง `MissionRound.ammo.count` จาก modal บันทึกผลการยิงฝั่ง observer; ถ้าเป็น legacy ไม่มี `MissionRound` ให้ fallback เป็น count จาก worksheet cell เดิม
- Record modal ของ Mobile Web เป็น single table surface 9 คอลัมน์ `บรรทัดที่ | ประเภทการยิง | กส. | ชนวน | จำนวน | ว. | DF | QE | จำหน่ายสะสม`; จัดกึ่งกลางทุกช่อง มีเส้นแบ่งทุกวรรค และใช้ sticky header/คอลัมน์แรก. `บรรทัดที่` เป็นลำดับแถว 1..N; `ว.` แสดงเฉพาะ `ช.เวลา`.
- `จำหน่ายสะสม` นับเฉพาะ actual shot ของ Gun นี้ที่มี per-shot status `FIRED` และแยกตาม normalized `Shell + Fuze`; ใต้ Record มีตารางสรุปยอดแยกชนิด. Pending state ไม่นับ และ legacy ที่ขาด status ต้องเตือนโดยไม่เดายอด.
- FIRE ที่ไม่มี Record พร้อม `Shell + Fuze` ตรงกันต้องขึ้นคำเตือนและไม่นำไปปนกับชนิดล่าสุด. ถ้า EOM ให้ต่อแถว `จบภารกิจ` เป็นบรรทัดถัดไปโดยไม่เพิ่มยอดกระสุน.
- เมื่อเลือก record แล้ว detail block หลักยังคง layout เดิม แต่ `จำนวน`, `กส.`, `ชนวน` และ `ว.` ต้องอ่านจาก record นัดเดียวกับ DF/QE; `หน่วยยิง`, `งวดงาน`, `บจ.` และ `ว.แล่น` ยังคงมาจาก issued Fire Order. ถ้านัดนั้นเป็น `ช.เวลา` ให้แสดง `ว.` จาก dispatch snapshot ของ record และห้ามแสดงค่า `ใน ยผ.` แทน; ถ้าเป็น `ช.ไว` จึงแสดง `ใน ยผ.` ตาม Fire Order เดิม.
- เมื่อเลือก record แล้ว การ์ด DF/QE หลักต้องแสดง `DF/QE` ของ record ที่เลือก; ถ้ายังไม่เลือก record ให้แสดง `DF/QE` จาก command เดิม
- สำหรับ record ที่ `MissionRound.corrections.fireType` เป็น `ยิงหาผล` ให้ DF/QE เป็นสีเขียว และหลัง READY แล้วปืนทุกกระบอกที่ได้รับ command สามารถกด FIRE ได้
- สถานะ `READY/HOLD/FIRE` ของ Mobile Web ในภารกิจ `ADJUST FIRE` เป็นรายนัด โดยเก็บใน `GunlineCommand.commandData.shotStatuses` เพื่อไม่ให้การยิงนัดหนึ่งปิดการทำงานของนัดอื่น
- Header ของ Adjust Fire แสดงเลขนัดเสมอ โดยเริ่ม `AA1020 : ปรับการยิง นัดที่ 1` เมื่อยังไม่เลือก record และเปลี่ยนเป็นเลข `shotNumber` ของ record ที่เลือก
- เมื่อ offline ให้ค้างงานล่าสุดไว้ และแสดงสถานะ `Offline / Reconnecting`
- Local log เก็บเหตุการณ์เช่น login, received, ready, hold, fire และ offline แต่แสดงผ่าน modal `LOG` ไม่ใช่ panel หลัก

## Touchscreen Behavior

- สำหรับ Mobile Web ใช้ touch target ขนาดใหญ่และ sticky bottom action เพื่อให้ใช้งานบนโทรศัพท์ได้โดยไม่พึ่ง hover
- Target row ใน `TARGET LIST` ต้องแตะครั้งเดียวแล้ว select และแสดงรายละเอียดด้านขวาทันที
- ปุ่มหลัก `READY/HOLD`, `FIRE`, `LOG`, `ออก`, `ยกเลิก`, `ออกจากระบบ`, และ `ปิด` รวมถึงปุ่ม `FP` ของ XO ต้องรองรับ touch activation ครั้งเดียว
- App ป้องกัน duplicate action จาก touch event และ mouse event ที่ตามหลังกันด้วย short throttle เฉพาะ Gunline App
- ปิด press-and-hold/flick behavior บนปุ่มและ list row เท่าที่ WPF รองรับ

## READY/HOLD/FIRE Flow

- สถานะเริ่มต้นของ command คือ `NOT_READY` หรือ `RECEIVED`
- ก่อน READY ปุ่ม `FIRE` ต้อง disabled
- เมื่อปุ่ม `READY/HOLD` disabled ให้คงชื่อ action บรรทัดแรก และแทน progress บรรทัดรองด้วย `รอคำสั่งจากศูนย์อำนวยการยิง`; ปุ่มยิงที่ disabled แสดงเพียง `FIRE` โดยไม่มีบรรทัดรอง และหลังยิงแล้วแสดงเพียง `FIRED`. กฎนี้เปลี่ยนเฉพาะข้อความ ไม่เปลี่ยน workflow หรือ backend gate
- เมื่อกด `READY` แล้ว status เป็น `READY`, ปุ่มซ้ายเปลี่ยนเป็น `HOLD`, และเปิดปุ่ม `FIRE`
- `HOLD` หมายถึงยกเลิก Ready กลับเป็น `NOT_READY`
- `FIRE` เพิ่ม `completedRounds` ครั้งละ 1 เป็น Phase 2A status-only ยังไม่กระทบ Record of Fire หรือ computation; ถ้ายังไม่ครบจำนวนต่อกระบอกให้กลับ `NOT_READY` และบังคับ `READY → FIRE` ใหม่
- จำนวนที่ต้องยิงอ่านจาก active record ก่อน แล้ว fallback ไป Fire Order; ตัวอย่าง `③` หมายถึงปืน eligible กระบอกนั้นต้องกด `READY → FIRE` ครบ 3 รอบ และหน้า Gun ต้องแสดง progress `รอบ n/3`
- ตั้ง `FIRED` เฉพาะเมื่อ `completedRounds === requiredRounds`; status เดิมที่เป็น `FIRED` ก่อนมี counter ให้ถือว่าครบจำนวนเพื่อ backward compatibility
- สำหรับภารกิจ `ADJUST FIRE` ปุ่ม `FIRE` เปิดเฉพาะเครื่องปืนที่ gun number ตรงกับ `Adjusting Element`; เครื่องปืนอื่นใน Unit to Fire กดได้เฉพาะ `READY/HOLD`
- Mobile Web ไม่แสดงข้อความ block เช่น `FIRE เฉพาะปืน ...` บนหน้าหลัก เพราะใช้สี DF/QE ควบคุมความหมายแทน แต่ backend ยังต้องตรวจสิทธิ์ซ้ำ
- สำหรับภารกิจที่ไม่ใช่ `ADJUST FIRE` ให้ใช้พฤติกรรมเดิม คือหลัง `READY` แล้วปืนใน Unit to Fire สามารถกด `FIRE` ได้
- Backend `/api/gunline/commands/:id/fire` ต้องตรวจซ้ำเสมอว่าคำสั่งอยู่ในสถานะ `READY` และถ้าเป็น `ADJUST FIRE` ต้องตรงกับ `Adjusting Element` ก่อนตั้งสถานะ `FIRED`

## HUB Gunline Status Graphic

- HUB `GUNLINE STATUS` ใช้ข้อมูลเดิมจาก `/api/gunline/status` และ event `gunline:commands:updated`; HUB ไม่เปลี่ยน Fire Order, Record of Fire หรือ computation
- เมื่ออยู่ใน HUB ให้ส่ง `missionId` เข้า `/api/gunline/status` เพื่อให้ tile grid แสดงสถานะของ active mission เดียวกับปุ่ม `RESET`; caller เก่าที่ไม่ส่ง `missionId` ยังได้ behavior latest command เดิม
- ปุ่ม `RESET` ใน header ขวาเป็น FDC display/control action สำหรับ active mission + active firing unit เท่านั้น; ต้อง confirm ก่อน และเรียก `POST /api/gunline/status/reset`
- ปุ่ม `FIRE` ใน HUB `GUNLINE STATUS` ยิงหนึ่งรอบของกลุ่มปืน eligible ที่ READY ครบ; ถ้าจำนวนมากกว่า 1 ทุกปืนต้อง READY ใหม่ก่อน group FIRE รอบถัดไป และ persist `MissionFireEvent`/แจ้ง Observer เฉพาะรอบสุดท้ายที่ทุกกระบอกครบจำนวน
- FIRE รายกระบอกจาก Gun page สร้าง event เดียวกันเมื่อปืน eligible ทุกกระบอกมี `completedRounds === requiredRounds`; red `mission:fire-alert` ยังคงส่งทุกครั้งที่ FIRE สำเร็จแต่ไม่ปลด Observer ก่อนครบ
- `RESET` เปลี่ยน readiness ของ command ที่ match `scenarioId + firingUnitId + missionId (+ firingPointId)` กลับเป็น `NOT_READY` และล้าง `readyAt` แต่ต้องคง `completedRounds` ของนัดปัจจุบัน; การส่งหลักฐานทดแทน/ตรวจใหม่เท่านั้นที่ rewind counter ของ shot นั้น
- Panel ต้องแสดงเป็น grid 4 column ต่อแถว และ wrap แถวใหม่เมื่อมีมากกว่า 4 กระบอก โดยห้ามล้นแนวนอน
- Panel body และ tile ต้องย่ออยู่ในกรอบ panel; ถ้าแถวเยอะให้ scroll ภายใน grid ไม่ดัน panel ออก
- Tile ต่อกระบอกแสดง `G<n>`, สถานะ `READY` สีเขียว/`FIRED` สีแดง/`NOT READY` สีเทา และ progress `ยิงแล้ว x/y` เมื่อจำนวนมากกว่า 1
- สถานะ `NO_CMD`, `NOT_READY`, `RECEIVED`, ค่าว่าง หรือค่าอื่นที่ยังไม่พร้อม ต้อง normalize เป็น `NOT READY`
- ห้ามแสดง summary line เช่น `GUNLINE`, `READY x / FIRED y / TOTAL z` ใน body ของ panel
- ห้ามแสดง Target, DF/QE, username, time หรือรายละเอียด command ใน tile status graphic

## Gun User Assignment

- Gun User เป็น optional mapping รายกระบอกด้วย identity `scenarioId + firingUnitId + gunNumber`; หนึ่งบัญชี GUN อยู่ได้หนึ่ง mapping และหนึ่งกระบอกมีผู้ใช้ได้ไม่เกินหนึ่งคน.
- หน้า Firing Unit แสดง DDL `Gun User` ในทุกแถวปืน. `ADMIN/FDO` เปลี่ยนได้, `COMPUTER/HCO` อ่านอย่างเดียว, Unit ใหม่ต้องบันทึกก่อนจึงกำหนดผู้ใช้ได้.
- XO กำหนด Gun User ได้จาก modal `เลือก Gun` เฉพาะ Firing Unit ที่ map ให้ตน. FDO/XO ย้ายผู้ใช้ได้ภายใน Scenario เดียวกัน; ADMIN ย้ายข้าม Scenario ได้.
- การย้ายหรือแทนที่ต้องยืนยันและบันทึกแบบ transaction; ผู้ใช้เดิมของกระบอกปลายทางถูกปลดโดยไม่ลบบัญชี. ค่า `ไม่กำหนด Gun User` ลบเฉพาะ mapping.
- ห้ามลด `gunCount` จนต่ำกว่า Gun Number ที่ยังมี active mapping; ต้องปลดหรือย้ายก่อน. Assignment change ส่ง realtime ให้ Firing Unit, XO และ Gun page โหลด mapping ใหม่.
- กฎนี้ไม่เปลี่ยน command, Unit to Fire, READY/HOLD/FIRE หรือ Adjusting Element; Gun User ยังคงเห็นและกระทำได้เฉพาะ Unit/Gun Number ที่ map ให้.

## Windows WPF Legacy / Fallback

- `gunline-app/` ยังอยู่ใน repo เพื่อเป็น legacy/fallback ของ Phase 2A
- หลังจากเริ่ม Mobile Web แล้ว งาน UI เครื่องปืนใหม่ให้ทำบน `/gunline` เป็นหลัก ไม่ขยาย WPF เพิ่ม เว้นแต่มีคำสั่งเฉพาะ
- รายละเอียด dev watcher ด้านล่างใช้เฉพาะกรณีต้องกลับไปทดสอบ WPF บนเครื่องปืน Windows

## Dev Watcher

- ระหว่าง prototype บนเครื่องปืนให้ใช้ `Gunline.Dev.bat` เป็น Auto Restart Runner
- watcher ตรวจ `.xaml`, `.cs`, และ `.csproj` ด้วย content-hash polling เพื่อให้ทำงานกับ SMB share จาก Mac ได้เสถียร
- watcher อ่าน source จาก SMB share แล้ว sync เป็น local mirror ต่อเครื่องที่ `%LOCALAPPDATA%\FDC\GunlineDev\<COMPUTERNAME>\source`
- watcher ใช้ `dotnet build --no-incremental` จาก local mirror และเปิด `.exe` จาก local mirror
- watcher ไม่ใช้ `BaseOutputPath` หรือ `BaseIntermediateOutputPath` เพื่อเลี่ยงปัญหา `NETSDK1005` จาก `project.assets.json`
- watcher ต้องปิด process `Fdc.Gunline.App` ที่ค้างอยู่บนเครื่องนั้นก่อน build เพื่อไม่ให้ไฟล์ `.exe/.dll` ใน local mirror ถูก lock
- หากแก้ `Run-Gunline-Watch.ps1` หรือ `Gunline.Dev.bat` ต้องปิดและเปิด dev watcher ใหม่ เพราะสคริปต์ที่กำลังรันอยู่ไม่ reload ตัวเอง
- dev auto-login ใช้ environment variables เฉพาะ process และไม่บันทึก password ลงไฟล์ถาวร

## Phase 2A Limits

- Phase 2A ยังไม่มีกล้อง, image processing, sensor หรือ motor control
- Phase 2A ยังไม่ควบคุมกลไกปืนจริง
- Phase 2A เก็บเวลายืนยันยิงระดับ mission/FP/shot ใน `MissionFireEvent.firedAt`; ยังไม่ใช่ข้อมูล sensor/ballistic verification ระดับกลไกปืน
- งาน camera verification, controller, encoder, limit switch และ motor bridge เป็นขอบเขตของ Phase 2B
