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
- UI mobile เป็น portrait-first: header บริบทปืน, Target List ใน left sidebar, DF/QE ขนาดใหญ่, detail block, modal เลือก FP, modal บันทึกการยิง และ sticky footer `READY/HOLD` + `FIRE`
- ปุ่ม `ออก` ของ Mobile Web ต้องเปิด modal ยืนยันก่อน logout จริง เพื่อกันการแตะพลาดบนโทรศัพท์
- Windows WPF ใน `gunline-app/` ถูกพักไว้เป็น legacy/fallback และไม่ใช่แนวทางพัฒนาหลักหลัง Mobile Web พร้อมใช้งาน

## Current Phase 2A Behavior

- Gun App เป็น receiver/confirmation app สำหรับเครื่องปืนรายกระบอก โดยยึดแนวคิด `1 user mapping = 1 gun`
- ผู้ใช้ login ด้วย `ID` และ `Password`; ไม่กรอก Gun No. เอง เพราะ Admin map user กับ `Scenario + Unit + Gun No.`
- App ดึง Fire Command จากเครื่องแม่ผ่าน `/api/gunline` และใช้ Socket.IO realtime พร้อม polling fallback
- App แสดงเฉพาะ Fire Order ที่ออกแล้ว ไม่แสดง compute preview หรือ draft
- เครื่องปืนไม่อ่านฐานข้อมูลโดยตรง และไม่เปลี่ยน Fire Order, computation หรือ workflow หลัก

## Header And FP Context

- Header แสดงรูปแบบ `Gun#<n> <ชื่อหน่วย> | <ชื่อ FP> <EEEE NNNN> ALT <สูง>`
- ตัวอย่างที่ต้องการ: `Gun#1 ร้อย.ป.472 | รด.1 9296 8664 ALT 366`
- ชื่อ FP ใช้จาก FP ที่เลือกใน modal ไม่ใช่ชื่อ FP ใน command detail ด้านขวา
- หากไม่มี FP ให้ fallback เป็น `Gun#<n> <ชื่อหน่วย> | FP - ---- ---- ALT -`
- Header ใช้สีตัดกันเพื่อให้ผู้ใช้แยกบริบทได้เร็ว: gun/unit เป็นทอง, separator เป็น muted, FP เป็นเขียว/ฟ้า, grid/ALT เป็นสีอ่อน

## FP Modal And Target List

- ปุ่ม `FP` เปิด modal สำหรับเลือก Firing Point ของ firing unit
- Modal ของ Gun App ทุกตัวที่เปิดผ่าน `ShowModal(...)` ต้องมี black shade คลุมพื้นหลัง เพื่อแยก modal ออกจากหน้าหลักอย่างชัดเจน
- เมื่อเลือก FP แล้ว modal ต้องปิดทันที รวมถึงกรณีแตะ FP เดิมซ้ำบน touchscreen
- การเลือก FP เป็น display/filter-only: ใช้กรอง Target List และเปลี่ยน header เท่านั้น
- การเลือก FP ไม่เปลี่ยน active FP, Fire Order, computation, DB state หรือ backend workflow
- Target List ของ Mobile Web อยู่ใน left sidebar เปิดด้วยปุ่ม hamburger ซ้ายสุดของ Header
- Sidebar ใช้ black scrim คลุมพื้นหลัง มีปุ่มปิด `X` และแสดงจำนวนรายการที่ match กับ FP ที่เลือก
- เมื่อแตะ target ใน sidebar ให้เลือก target นั้นและปิด sidebar ทันที เพื่อให้เหมาะกับการใช้งานบนโทรศัพท์
- Target List แสดงรายการ command/target ที่ match กับ FP ที่เลือก
- Target List เป็น single surface: ไม่มี subheader บริบท FP/grid/ALT และไม่ทำแต่ละ record เป็น card
- Target List แสดงค่าแบบ single line `Target Number | DF | QE`; selected row ใช้ underline สีเด่น
- ค่าในแต่ละ column อยู่กึ่งกลาง และใช้สี target เป็นทอง, DF/QE เป็นเขียวสว่าง

## Fire Command Display

- DF และ QE เป็นข้อมูลหลักของหน้าจอเครื่องปืน
- ใน Mobile Web การ์ด DF/QE ใช้สีพื้นหลังเพื่อสื่อหน้าที่ของปืน: สีเขียวหมายถึงปืนนี้ต้องตั้งหลักฐานและต้องยิง, สีเหลืองหมายถึงต้องตั้งหลักฐานแต่ไม่ต้องยิง, และเมื่อไม่มี target ใช้พื้นเข้ม/กลาง
- หลังสถานะ `FIRED` การ์ด DF/QE ยังคงสีตามหน้าที่เดิม ส่วนสถานะยิงแล้วดูจากปุ่ม `FIRED`
- Panel ขวา header แสดง target number และ Method คำเต็มตรงกลาง เช่น `AA1019 : ยิงหาผล` โดยไม่เติม `TGT`, ไม่แสดงเวลา `CMD`, และไม่ใช้ badge/card ซ้อน
- Method คำเต็มใช้ mapping จาก warning order เช่น `ปรับการยิง`, `ยิงหาผล`, `ยิงข่ม`, `ยิงข่มฉับพลัน`, `ควันฉับพลัน`, `แนวยิงป้องกันขั้นสุดท้าย`
- รายละเอียดประกอบอยู่ใต้ header และเรียงตาม Firing Sheet: `หน่วยยิง`, `จำนวน`, `กส.`, `งวดงาน`, `บจ.`, `ชนวน`, `ว.`, `ว.แล่น`
- ภารกิจ `ADJUST FIRE` ต้องแสดง `หน่วยยิง + Adjusting Element` เช่น `ร้อย.472 #2` เพื่อให้รู้ว่าปืนใดเป็น adjusting element
- `จำนวน` แสดงเป็นเลขวงกลม เช่น `①` โดยหมายถึงจำนวนต่อกระบอกตาม Fire Order ไม่ใช่ยอดรวมทั้งหน่วย
- `ว.แล่น` ต้องอ่าน source เดียวกับ Firing Sheet Cell 117: `computationSnapshot.values.tableReadings.F.tof` ก่อน แล้ว fallback ไป `computedData.tableReadings.tof`
- ภารกิจ `ADJUST FIRE` แสดง `ใน ยผ.` ในพื้นที่เดียวกับ `ว.` เมื่อไม่มี time fuze เพื่อไม่เพิ่ม card ใหม่
- ปุ่ม `บันทึกผลการยิง` แสดงเฉพาะภารกิจ `ADJUST FIRE` ใต้ detail card ใบสุดท้าย และเปิด Record modal กลางหน้าจอพร้อม black shade
- Record modal อ่านค่าแบบ read-only จาก `FiringSheet.cellValues` ล่าสุดของ mission โดยนับคำสั่งยิงเริ่มแรกของ `ADJUST FIRE` เป็น `นัดที่ 1` ก่อน แล้วจึงตามด้วย record row ปัจจุบัน
- `นัดที่ 1` ใช้ initial fire command cells เช่น `Cell 106` สำหรับ `DF`, `Cell 89` สำหรับ `CHT DF`, `Cell 87` สำหรับ `RG`, `Cell 91` สำหรับ `QE`, `Cell 121` สำหรับจำนวน และ `Cell 96/102` สำหรับชนิดกระสุน/ชนวน
- record row ปัจจุบันยังเริ่มที่ `Cell 144` และ stride `16` cell ต่อหนึ่งนัด แต่แสดงเป็น `นัดที่ 2, 3, ...` เพราะ `นัดที่ 1` ถูกใช้กับคำสั่งยิงเริ่มแรกแล้ว
- จำนวนของ `นัดที่ 2+` ต้องอิง `MissionRound.ammo.count` จาก modal บันทึกผลการยิงฝั่ง observer; ถ้าเป็น legacy ไม่มี `MissionRound` ให้ fallback เป็น count จาก worksheet cell เดิม
- Record modal ของ Mobile Web แสดงแต่ละนัดแบบ single line เช่น `นัดที่ 1 รบ./ช.ไว ① DF 4411 QE 0332`
- เมื่อเลือก record แล้ว detail block หลักยังคงใช้รูปแบบเดิมจากคำสั่งยิง (`หน่วยยิง`, `จำนวน`, `กส.`, `งวดงาน`, `บจ.`, `ชนวน`, `ว.`, `ว.แล่น`) ไม่ถูกแทนด้วย block ของ record
- เมื่อเลือก record แล้ว การ์ด DF/QE หลักต้องแสดง `DF/QE` ของ record ที่เลือก; ถ้ายังไม่เลือก record ให้แสดง `DF/QE` จาก command เดิม
- สำหรับ record ที่ `MissionRound.corrections.fireType` เป็น `ยิงหาผล` ให้ DF/QE เป็นสีเขียว และหลัง READY แล้วปืนทุกกระบอกที่ได้รับ command สามารถกด FIRE ได้
- สถานะ `READY/HOLD/FIRE` ของ Mobile Web ในภารกิจ `ADJUST FIRE` เป็นรายนัด โดยเก็บใน `GunlineCommand.commandData.shotStatuses` เพื่อไม่ให้การยิงนัดหนึ่งปิดการทำงานของนัดอื่น
- Header ของ Adjust Fire แสดงเลขนัดเสมอ โดยเริ่ม `AA1020 : ปรับการยิง นัดที่ 1` เมื่อยังไม่เลือก record และเปลี่ยนเป็นเลข `shotNumber` ของ record ที่เลือก
- เมื่อ offline ให้ค้างงานล่าสุดไว้ และแสดงสถานะ `Offline / Reconnecting`
- Local log เก็บเหตุการณ์เช่น login, received, ready, hold, fire และ offline แต่แสดงผ่าน modal `LOG` ไม่ใช่ panel หลัก

## Touchscreen Behavior

- สำหรับ Mobile Web ใช้ touch target ขนาดใหญ่และ sticky bottom action เพื่อให้ใช้งานบนโทรศัพท์ได้โดยไม่พึ่ง hover
- Target row ใน `TARGET LIST` ต้องแตะครั้งเดียวแล้ว select และแสดงรายละเอียดด้านขวาทันที
- ปุ่มหลัก `READY/HOLD`, `FIRE`, `FP`, `LOG`, `ออก`, `ยกเลิก`, `ออกจากระบบ`, และ `ปิด` ต้องรองรับ touch activation ครั้งเดียว
- App ป้องกัน duplicate action จาก touch event และ mouse event ที่ตามหลังกันด้วย short throttle เฉพาะ Gunline App
- ปิด press-and-hold/flick behavior บนปุ่มและ list row เท่าที่ WPF รองรับ

## READY/HOLD/FIRE Flow

- สถานะเริ่มต้นของ command คือ `NOT_READY` หรือ `RECEIVED`
- ก่อน READY ปุ่ม `FIRE` ต้อง disabled
- เมื่อกด `READY` แล้ว status เป็น `READY`, ปุ่มซ้ายเปลี่ยนเป็น `HOLD`, และเปิดปุ่ม `FIRE`
- `HOLD` หมายถึงยกเลิก Ready กลับเป็น `NOT_READY`
- `FIRE` ส่ง status `FIRED` กลับ FDC เป็น Phase 2A status-only ยังไม่กระทบ Record of Fire หรือ computation
- สำหรับภารกิจ `ADJUST FIRE` ปุ่ม `FIRE` เปิดเฉพาะเครื่องปืนที่ gun number ตรงกับ `Adjusting Element`; เครื่องปืนอื่นใน Unit to Fire กดได้เฉพาะ `READY/HOLD`
- Mobile Web ไม่แสดงข้อความ block เช่น `FIRE เฉพาะปืน ...` บนหน้าหลัก เพราะใช้สี DF/QE ควบคุมความหมายแทน แต่ backend ยังต้องตรวจสิทธิ์ซ้ำ
- สำหรับภารกิจที่ไม่ใช่ `ADJUST FIRE` ให้ใช้พฤติกรรมเดิม คือหลัง `READY` แล้วปืนใน Unit to Fire สามารถกด `FIRE` ได้
- Backend `/api/gunline/commands/:id/fire` ต้องตรวจซ้ำเสมอว่าคำสั่งอยู่ในสถานะ `READY` และถ้าเป็น `ADJUST FIRE` ต้องตรงกับ `Adjusting Element` ก่อนตั้งสถานะ `FIRED`

## HUB Gunline Status Graphic

- HUB `GUNLINE STATUS` ใช้ข้อมูลเดิมจาก `/api/gunline/status` และ event `gunline:commands:updated`; HUB ไม่เปลี่ยน Fire Order, Record of Fire หรือ computation
- เมื่ออยู่ใน HUB ให้ส่ง `missionId` เข้า `/api/gunline/status` เพื่อให้ tile grid แสดงสถานะของ active mission เดียวกับปุ่ม `RESET`; caller เก่าที่ไม่ส่ง `missionId` ยังได้ behavior latest command เดิม
- ปุ่ม `RESET` ใน header ขวาเป็น FDC display/control action สำหรับ active mission + active firing unit เท่านั้น; ต้อง confirm ก่อน และเรียก `POST /api/gunline/status/reset`
- `RESET` เปลี่ยน Gunline command ที่ match `scenarioId + firingUnitId + missionId` ทุกสถานะรวม `FIRED` กลับเป็น `NOT_READY`, ล้าง `readyAt`, และคง `receivedAt`, `commandData`, `df`, `qe`, `createdAt`
- Panel ต้องแสดงเป็น grid 4 column ต่อแถว และ wrap แถวใหม่เมื่อมีมากกว่า 4 กระบอก โดยห้ามล้นแนวนอน
- Panel body และ tile ต้องย่ออยู่ในกรอบ panel; ถ้าแถวเยอะให้ scroll ภายใน grid ไม่ดัน panel ออก
- Tile ต่อกระบอกแสดงเฉพาะ `G<n>` และสถานะ: `READY` สีเขียว, `FIRED` สีแดง, หรือ `NOT READY` สีเทา
- สถานะ `NO_CMD`, `NOT_READY`, `RECEIVED`, ค่าว่าง หรือค่าอื่นที่ยังไม่พร้อม ต้อง normalize เป็น `NOT READY`
- ห้ามแสดง summary line เช่น `GUNLINE`, `READY x / FIRED y / TOTAL z` ใน body ของ panel
- ห้ามแสดง Target, DF/QE, username, time หรือรายละเอียด command ใน tile status graphic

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
- Phase 2A ยังไม่เพิ่ม schema สำหรับเวลายิงละเอียด เช่น `firedAt`
- งาน camera verification, controller, encoder, limit switch และ motor bridge เป็นขอบเขตของ Phase 2B
