# Style Notes

## Core Direction
- ใช้ `single surface` เป็นหลัก ลด card ซ้อน card
- ให้ flow อ่านจากซ้ายไปขวา บนลงล่าง แบบโต๊ะงานจริง
- ข้อมูลอ่านอย่างเดียวให้เป็น `label` ก่อน ไม่แสดง input box รอ
- ช่องที่แก้ได้ค่อยเข้าสู่ `inline edit` เมื่อคลิก
- เน้น layout ที่นิ่ง สมมาตร และคุมขนาด element ให้คงที่ระหว่าง view/edit

## Layout Rules
- Main panel ใช้พื้นที่เต็ม `100%`
- Section แยกด้วย spacing, เส้นคั่น, หรือ heading สั้น
- ถ้าเป็น record ที่ต้องอ่านเทียบหลายค่า ให้ใช้ `table layout`
- Group ใหญ่ใน table ใช้ `soft bands` แทนเส้นแรง
- เส้นคั่นคอลัมน์ใช้โทนคากี/เหลืองนีออนพอให้เห็นแนว ไม่เด่นเกิน
- ค่าและ label จัดให้อยู่ `center` ใน grid/cell ของตัวเอง

## Modal Rules
- Modal ข้อมูลหลักใช้ panel ขนาดคงที่ ไม่ยืดหดตาม content
- โหมดดูข้อมูล:
  - ใช้ label ล้วน
  - หัวข้อสีเทา
  - ค่าข้อมูลใช้สี `military-neon-yellow`
- โหมดแก้ไข:
  - แสดงเฉพาะ field ที่แก้ได้จริง
  - field ที่ lock ไว้ยังคงเป็น label
- Modal ที่เป็นงานปฏิบัติ เช่น `Adjust Fire` ใช้พื้นที่กว้างประมาณ `80%` หน้าจอ

## Edit Behavior
- `Label-first editing`
  - ค่าเริ่มต้นเป็น label
  - คลิกแล้วแก้ตรงนั้นเลย
  - ไม่แสดงกรอบ input หนัก ๆ ไว้ล่วงหน้า
- `Inline edit`
  - cursor อยู่กลางช่อง
  - ตัวอักษรอยู่กึ่งกลางทั้งแนวนอนและแนวตั้ง
- `Cycle label`
  - field แบบเลือกจากชุดสั้น ๆ ให้คลิกสลับค่าได้
- `Direct toggle`
  - ใช้กับค่าคู่ตรงข้าม เช่น `น/ล`, `ซ/ข`
  - ปุ่มวางติดกัน ขนาดเล็ก กระชับ

## Visual Language
- ใช้ palette ทหาร:
  - พื้นหลังกรมท่า/เขียวเข้ม
  - ตัวอักษรอ่านค่าเป็น `military-neon-yellow`
  - หัวข้อรองเป็นเทาอ่อน
  - accent เขียวสำหรับค่า active/บันทึก
  - accent แดงสำหรับลบ
- ปุ่ม action ใช้ทรงเดียวกัน ต่างกันด้วยสีเท่านั้น
- วงกลมใช้กับค่าประเภท `นัด` หรือค่าที่ต้องการความหมายแบบ round marker

## Table / Record Conventions
- หนึ่ง record = `single line`
- ส่วนหัว table ใช้ได้ 3 ระดับ:
  - หัวกลุ่มใหญ่
  - หัวย่อย
  - แถวข้อมูลจริง
- ปุ่ม `บันทึก` และ `ลบ` อยู่ใน record line เดียวกัน
- ปุ่ม `เพิ่มบรรทัด` ล็อกไว้ขวาล่างของ block

## Computation Presentation
- ค่า computation แสดงเป็น `label + value`
- Main panel ของ Computation ต้องใช้พื้นที่ `100%`, `overflow-hidden`, และห้ามแก้ปัญหาด้วย scrollbar
- ทุกกลุ่มใน Computation ใช้ `single-line grid`: หัวข้ออยู่บน ตัวเลขอยู่ล่าง จัด center ใน cell
- ทุก section เป็น `single surface`; ห้ามใช้ card/box ซ้อนหลายชั้นใน section เดียวกัน
- Row เดียวกันต้องจัด label/value ให้อยู่ระนาบเดียวกัน ห้าม baseline หรือความสูง cell เหลื่อมกัน
- `Mission / Setup` แสดงเฉพาะ `CFF`, `Mission`, `Fire Unit`, `Charge`, `Angle`
- `Correction` แบ่งเป็น 2 row: แถวบน `MVV / Nonstandard MV` และ `Weight`; แถวล่าง `Chart Data`
- ถ้าข้อมูลแน่นเกินพื้นที่ ให้ลด typography/gap ด้วย responsive sizing แทนการล้นหรือเพิ่ม scroll
- ค่า `ADJ RG` ที่ต่างจาก `CHT RG` ต้องเรืองแสงเพื่อบอกว่ามี correction กระทบ range
- Footer formula `ADJ RG = CHT RG + MVV Corr + WT Corr = Result` ต้อง glow เมื่อมี correction จริง
- ค่า source จากตารางที่ถูกใช้จริงต้อง highlight เช่น `Col 10/11`, `Col 18/19`, `CSF+/CSF-`
- Lazy Z / ตัวแก้ แสดงใน `RECORD OF FIRE` เฉพาะเมื่อภารกิจ `ADJUST FIRE` ถูกติ๊ก `Precision Registration`
- Registration correction ที่บันทึกจาก Lazy Z เป็น reusable chart correction ระดับ scenario
- ห้ามใช้ registration correction กับ firing data โดยไม่แสดง source และ firing-condition match
- Registration correction ใช้แบบ manual select ก่อน apply: `ADJ RG = (CHT RG + MVV Corr + WT Corr) × RK`
- `Table Reading / Table F @ ADJ RG` แสดง `FS` ดิบจาก table ก่อนคูณ `TK`
- Firing Data แสดง `ADJ TI = TI_table at ADJ RG × TK` แยกจาก Table Reading
- Firing Data แสดง `DK` หลัง `DRIFT`; `ซ้าย` เป็น `+`, `ขวา` เป็น `-`, แล้วใช้ใน `DF = CHT DF + DRIFT + DK`
- ไม่ใช้ input box ซ้อนกัน
- สูตรไม่แสดงถาวรใต้ section
- ถ้าต้องอธิบายสูตร ใช้ `comment box` เล็ก
  - บรรทัดบน = สูตร
  - บรรทัดล่าง = ตัวเลขแทนค่า
- hover effect ใช้การ `ตีกรอบค่า` ที่เกี่ยวข้องเท่านั้น
- behavior แบบ `ลากตัวเลข` ถูกจดจำไว้ แต่ยังไม่เปิดใช้

## Chart / Plot Behavior
- Marker ใช้ภาษาภาพแบบเรียบ กระชับ
- Control ใกล้ marker ให้เล็ก ชิด และไม่บังข้อมูล
- การคลิกเลือกจุด แยกจาก flow การลาก `pol()`
- comment box บน chart ต้องหลบขอบและไม่บัง object สำคัญ

## Registration / Adjust Fire
- Header เรียงข้อมูล mission แบบ `single line summary`
- `Mode` อยู่บน header ข้างปุ่มปิด
- `Adjust Fire Record` ใช้ table layout เต็มตัว
- `ผลการแก้` บางค่า derive จาก `ผลการตรวจ` โดยตรง:
  - ทิศ = ฝั่งตรงข้าม x `OT Factor`
  - ระยะ = ฝั่งตรงข้ามจากผลการตรวจ
- `นัด` ด้านบนแสดงเป็นวงกลม และ record แรกเริ่มจากนัดถัดไป

## Naming / Terminology
- ใช้คำสั้นและตรงงาน
- ชื่อ section ควรสั้น เช่น `Adjust Fire Record`
- หลีกเลี่ยงคำซ้ำหรือคำอธิบายยาวในหัว block

## What To Preserve
- ความแน่นแบบ military worksheet
- ความนิ่งของ layout ระหว่างดู/แก้ไข
- การจัดกึ่งกลางที่สม่ำเสมอ
- ปฏิสัมพันธ์ที่กระชับ ไม่รกด้วย modal/card ย่อยเกินจำเป็น
