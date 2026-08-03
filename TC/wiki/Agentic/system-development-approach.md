---
tags: [agentic, planning, system-development, architecture]
source: session
---

# System Development Approach — Session Notes

บันทึกนี้ใช้เป็นสมุดจดข้อสรุปหลักของ Session ที่เกี่ยวกับแนวทางในการพัฒนาระบบ ภาพรวมสถาปัตยกรรม และ Big Picture ของโครงการ Fire Direction Center เพื่อให้การสนทนา การตัดสินใจ และการทำงานต่อเนื่องมีหลักฐานอ้างอิงเดียวกันใน Obsidian Wiki

## Purpose

- จดข้อสรุปทุกเรื่องที่ได้รับการยืนยันระหว่างการคุยแนวทางพัฒนาระบบ
- ใช้เป็นฐานอ้างอิงก่อนเริ่มคุย Big Picture, Enterprise Architecture, Software Architecture, Workflow, Data, Safety, MET, Fire Order, Firing Sheet และหัวข้อที่เกี่ยวข้อง
- ลดการตีความซ้ำหรือเปลี่ยนแนวทางโดยไม่มีหลักฐานย้อนหลัง
- ทำให้ผู้พัฒนาและผู้ตรวจงานเห็นว่าการตัดสินใจแต่ละเรื่องยึดโยงกับ Wiki และกฎ Agentic ที่เกี่ยวข้อง

## Operating Rules

- ทุกข้อสรุปที่ผู้ใช้ยืนยันแล้วต้องเพิ่มในหัวข้อ `Confirmed Decisions` พร้อมวันที่
- หากมีข้อสรุปใหม่ที่แก้ไขข้อเดิม ให้เพิ่มเป็นรายการใหม่และระบุว่าทับข้อสรุปใด ไม่ลบประวัติเดิมโดยไม่มีเหตุจำเป็น
- หากเป็นหัวข้อที่เกี่ยวข้องกับระบบเดิม ต้องตรวจ Obsidian Wiki ก่อนสรุปหรือเสนอแนวทาง
- หากหัวข้อเกี่ยวข้องกับกฎเฉพาะ เช่น Safety, Fire Order, MET หรือ Firing Sheet ต้องอ่าน Agentic rule page ของหัวข้อนั้นก่อน
- หากเป็นการคุยภาพรวมที่ยังไม่ลงรายละเอียด implementation ให้บันทึกเป็นแนวคิดเชิงระบบ ไม่ลงชื่อไฟล์ โค้ด หรือเทคโนโลยีลึกเกินความจำเป็น
- หากมีประเด็นที่ยังไม่ยืนยัน ให้บันทึกไว้ใน `Open Questions` แทนการสรุปเป็นข้อเท็จจริง

## Session Q&A Behavior

- หัวข้อที่เป็น Big Picture, architecture, phase planning, workflow ใหม่, interface ระหว่างระบบ, หรือแนวทางพัฒนาระยะถัดไป ต้องถามตอบแบบ submit ก่อนสรุป
- คำถามต้องให้ตัวเลือกที่มีผลต่อแนวทางจริง และต้องมีตัวเลือก `ไม่รู้เรียกว่าอะไร` เมื่อเป็นหัวข้อที่ผู้ใช้อาจยังไม่แน่ใจคำเรียกทางเทคนิค
- ห้ามสรุปเป็นข้อยืนยันแทนผู้ใช้ หากยังไม่ได้รับคำตอบหรือยังมี conflict ระหว่างคำตอบเดิมกับคำตอบใหม่
- เมื่อคำตอบมี conflict ต้องถามเพื่อ reconcile ก่อน เช่น แยกเป็น phase ย่อย, เลือก scope ใหม่, หรือเปลี่ยนนิยามงาน
- หลังผู้ใช้ยืนยันแล้ว ให้บันทึกคำตอบเป็น `Confirmed Decisions` และเก็บประเด็นที่ยังไม่ยืนยันไว้ใน `Open Questions`

## Obsidian Wiki Check Protocol

ก่อนคุยหัวข้อที่เกี่ยวข้องกับระบบ ให้ใช้ลำดับตรวจ Wiki ดังนี้

| Topic | Read first |
|---|---|
| ภาพรวมระบบ / Architecture / Big Picture | [[../index]], [[../log]], [[system-development-approach]] |
| Gun App / เครื่องปืน / Phase 2A | [[gunapp]] |
| Mission / HUB / CLASSIC / CFF | [[fire-mission-processing]] |
| Fire Order / MTO / Fire Commands | [[fire-order]] |
| Firing Sheet / Worksheet / Cell Mapping | [[firing-sheet]] |
| MET / Weather Correction / DA Form 3677 / DA4200 | [[metsection]] |
| Safety / Safety Area / Safety-T / Safety Diagram | [[safety/safety-rule]] และ [[safety/changelog]] |
| Firing Table / CSV Import / Table B-K | [[firetableimport]] |
| M17 Adjust Fire | [[m17adjustfiringmode]] |
| Hip Shoot / Emergency FP | [[hipshoot]] |
| Rounding / numeric rule | [[rounding-rule]] |
| DTG date-time format | [[dtg]] |

หากไม่พบหน้าที่ตรงกับหัวข้อ ให้เริ่มจาก [[../index]], [[../log]], และ [[00-overview]] ก่อน แล้วจึงบันทึกข้อสรุปใหม่ในหน้านี้เมื่อผู้ใช้ยืนยันแล้ว

## Phase Roadmap

- **Phase 1 — FDC Computation Core:** ระบบคำนวณหลักฐานยิง ทำหน้าที่เป็น “สมอง” ของระบบ โดยรับข้อมูลภารกิจ ตรวจความพร้อม คำนวณ DF/QE และออก Fire Order
- **Phase 2 — Gun Line Automation Layer:** ระบบปลายทางของแนวปืน ทำหน้าที่เป็น “แขนขา” ของระบบ โดยรับ Fire Command จาก FDC แล้วช่วยตั้ง/ตรวจ DF และ QE รายกระบอก
- **Phase 3 — Drone Forward Observer Layer:** ระบบตรวจการณ์ผ่าน Drone ทำหน้าที่เป็น “ดวงตา” ของระบบ โดยส่งพิกัดเป้าหมายผ่าน network เข้าสู่ FDC เพื่อให้ระบบคำนวณต่อ

## Confirmed Decisions

### 2026-06-24 — Session note and Big Picture workflow

- เปิดบันทึก Session นี้เป็นแหล่งอ้างอิงหลักสำหรับการคุยแนวทางพัฒนาระบบและ Big Picture ต่อจากนี้
- ทุกข้อสรุปสำคัญที่คุยใน Session ต้องจดไว้ในไฟล์นี้ เพื่อให้ย้อนตรวจและนำไปทำเอกสารต่อได้
- เมื่อต้องคุยหัวข้อที่เกี่ยวข้องกับระบบเดิม ต้องตรวจ Obsidian Wiki และ Agentic rule page ที่เกี่ยวข้องก่อนเสมอ

### 2026-06-24 — Software Architecture presentation direction

- แนวทางสถาปัตยกรรมหลักที่ใช้สำหรับนำเสนอโครงการวิจัยคือ `Layered Architecture with Modular Components`
- มุมมองนี้เป็น logical software architecture หรือภาพรวมเชิงตรรกะของระบบ ไม่ใช่ deployment architecture
- การนำเสนอในหัวข้อนี้จะไม่ลงรายละเอียดว่าใช้ฐานข้อมูลใด เครือข่าย LAN/WAN เป็นอย่างไร ใช้อินเทอร์เน็ตภายนอกหรือภายใน หรือใช้เทคโนโลยี deployment ใด เว้นแต่ผู้ใช้ขอเพิ่มโดยตรง
- โครงสร้างหลักแบ่งเป็น 4 ชั้น ได้แก่ `Presentation Layer`, `Workflow Layer`, `Computation Layer`, และ `Data Layer`
- ลำดับ workflow หลักที่ยืนยันแล้วคือ `Firing Point Selection` → `Call for Fire` → `Fire Data Computation` → `Safety Check` → `Issue Fire Order` → `Record of Fire`
- `Safety Check` เป็นด่านตรวจสอบก่อน `Issue Fire Order`
- `MET` เป็นข้อมูลและโมดูลสนับสนุนการคำนวณ ไม่ใช่ขั้นตอนหลักแยกต่างหากใน workflow ของผู้ใช้
- Graphic overview สำหรับนำเสนอควรเป็น single-page 16:9, ใช้ภาษาอังกฤษในแผนภาพ และเน้นภาพรวมของชั้นระบบมากกว่ารายละเอียดเทคนิคเชิงลึก

### 2026-06-24 — Phase 2 Gun Line decisions

- Phase 2 ใช้ชื่อเชิงแนวคิดว่า `Gun Line Automation Layer`
- เป้าหมายของ Phase 2 คือรับ Fire Command จาก FDC แล้วช่วยตั้งและตรวจ DF/QE รายกระบอก โดยยังยึด FDC เป็นแหล่งคำนวณหลัก
- แบ่ง Phase 2 เป็น 2 ช่วงหลัก ได้แก่ `2A Gun App Prototype` และ `2B Motor Bridge`
- โครงสร้างปลายทางใช้แนวคิด `1 Windows machine = 1 gun`; แต่ละเครื่องมี IP และผูกกับ `Gun No.` ของตัวเอง
- แนวคิดตั้งต้นเคยวางให้เครื่อง Gun line ตั้งค่า `Master IP + Gun No.` แต่ข้อสรุปล่าสุดของ Phase 2A เปลี่ยนเป็นให้ผู้ใช้กรอก `Master IP + ID/Password` เท่านั้น และให้ Admin เป็นผู้ map user กับ `Scenario + Unit + Gun No.`
- Gun App แสดง Fire Command แบบย่อ โดยให้ DF และ QE เป็นข้อมูลหลัก และแสดง Charge, Projectile, Fuze, Method เป็นบริบทประกอบ
- เครื่องปลายทางประมวลผลภาพเอง ไม่ส่งภาพกลับ DB
- ข้อมูลที่ส่งกลับเครื่องแม่เป็นสถานะและค่าที่อ่านได้ เช่น gun number, command id, target DF/QE, read DF/QE, ready/not ready และ timestamp
- หากกล้องอ่าน DF/QE ไม่ตรงกับค่าที่สั่ง สถานะต้องยังไม่เป็น `Ready`
- เมื่อภาพและการตรวจสอบตรงแล้ว ผู้ใช้ที่ Gun line ต้องกด Confirm ก่อนส่งสถานะ `Ready`
- FDC จะรองรับการดึงข้อมูลสถานะกลับไปวาดภาพสถานะเชิงภาพภายหลัง

### 2026-06-24 — Phase 2A Windows Gun App Prototype implementation direction

- Phase 2A เริ่มจาก `WPF .NET 10` Windows application ใน `gunline-app/`
- ต่อจากนี้ให้ใช้คำว่า `เครื่องปืน` หมายถึง Windows machine ปลายทางที่ประจำอยู่กับปืนแต่ละกระบอก
- เครื่องประจำปืนเป้าหมายคือ Windows 10/11, Intel i7-1265U, RAM 16GB, จอ 1920×1200 scale 150%, touchscreen และ LAN fixed IP
- ผู้ใช้ที่เครื่องปืนกรอก `Master IP + ID/Password`; ไม่กรอก Gun No. เอง เพราะ Admin จะผูก user กับ `Scenario + Unit + Gun No.`
- Phase 2A เป็น receiver/confirmation app เท่านั้น: ยังไม่มีกล้อง, image processing, sensor, motor control และไม่อ่านฐานข้อมูลโดยตรงจากเครื่องปืน
- รายละเอียด runtime ของ Gun App, header, FP modal, Target List, READY/HOLD/FIRE และ dev watcher แยกไปไว้ที่ [[gunapp|Gun App — Phase 2A]]

## Phase 2A / 2B Draft

### Phase 2A — Gun App Prototype

- สร้างแนวคิด Windows App + background service สำหรับเครื่องปลายทางรายกระบอก
- UI แสดง Fire Command แบบย่อให้พลประจำปืนเห็นข้อมูลที่ต้องใช้ตั้งปืน
- background service ดึงงานจาก `Master IP` โดยใช้บัญชี `GUN` ที่ Admin map กับ `Scenario + Unit + Gun No.`
- 2A ยังไม่มีกล้อง, image processing, sensor หรือการขับมอเตอร์จริง
- ผู้ใช้ที่เครื่องปืนต้องกด Confirm/Ready ต่อ command record เพื่อส่งสถานะกลับ FDC
- 2A เตรียม data flow และ status flow ให้ต่อกับ 2B ได้ โดยยังไม่เพิ่มความเสี่ยงจาก hardware control

### Phase 2B — Motor Bridge

- เพิ่ม controller แยกจาก Windows เพื่อขับมอเตอร์จริง
- Windows App/Service ทำหน้าที่รับงานจาก FDC, แสดงผล, อ่านกล้อง, ประมวลผลภาพ และส่งคำสั่งไป controller
- Controller รับคำสั่ง DF/QE แล้วควบคุมกลไกหมุนแกนที่เกี่ยวข้องกับ DF และ QE
- ใช้ sensor พื้นฐานร่วมกับกล้อง:
  - encoder สำหรับวัดการหมุนของแกน DF/QE
  - home/limit switch สำหรับจุดอ้างอิงและสุดระยะ
  - current/load sensor สำหรับจับอาการมอเตอร์ฝืด ติดขัด หรือรับภาระผิดปกติ
  - angle/inclinometer sensor สำหรับช่วยตรวจมุม QE ทางกายภาพ
  - กล้องเป็น final verification เพื่อยืนยันว่าเลข DF/QE และหวอดระดับตรงตามที่เห็นจริง
- ต้องมี E-Stop, manual override และ block เมื่อ sensor หรือ camera verification ไม่ผ่าน

## Technology References For Phase 2

- Windows desktop application: https://learn.microsoft.com/en-us/dotnet/desktop/
- Windows background service / Worker Service: https://learn.microsoft.com/en-us/dotnet/core/extensions/windows-service
- Image processing library: https://opencv-opencv.mintlify.app/
- Raspberry Pi / controller reference: https://www.raspberrypi.com/documentation/

## Open Questions

- Big Picture ที่จะคุยต่อไปควรเน้นมุมมองผู้บังคับบัญชา มุมมองผู้ใช้งาน หรือมุมมองผู้พัฒนาระบบเป็นหลัก
- ต้องการให้เอกสาร Big Picture ต่อจากนี้ออกเป็น Markdown, Word, SVG/Figma prompt หรือหลายรูปแบบพร้อมกัน
- ต้องกำหนดภายหลังว่า Phase 2 จะใช้ controller รุ่นใดจริง และ interface ระหว่าง Windows App กับ controller จะเป็น serial, USB, network หรือ protocol อื่น
- ต้องกำหนดภายหลังว่า FDC จะรองรับข้อมูลสถานะ Gun line ด้วย table/API/queue รูปแบบใด
- ต้องกำหนดภายหลังว่า graphic status ที่ FDC วาดจากข้อมูล Gun line ต้องแสดงละเอียดระดับใด

## Next Discussion

- สรุป Big Picture ของระบบด้วยภาษาทางการและศัพท์เทคนิคเท่าที่จำเป็น
- แยกมุมมอง Application, Data, Technology และ Software Architecture ให้ไม่ปะปนกัน
- เตรียม context สำหรับทำแผนภาพ single-page ที่อธิบายระบบทั้งชุดได้ในภาพเดียว
- ร่าง Phase 2 Gun Line diagram โดยยังแยกให้ชัดระหว่าง `Gun App Prototype`, `Motor Bridge`, controller, sensors และ camera verification
