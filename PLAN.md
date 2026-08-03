# Chart Global Registration Correction Save

## Summary
ใช้ปุ่ม `บันทึกตัวแก้` เพื่อบันทึกตัวแก้เป็น **Chart Global Correction** ระดับ scenario แต่ไม่เอาไปใช้ทั้ง chart แบบลอย ๆ ทันที ให้เก็บเป็นรายการกลางที่เลือกใช้เองในหน้า `Computation` และผูก source CFF ไว้ตรวจสอบย้อนหลัง.

## Key Changes
- สร้างที่เก็บตัวแก้ registration กลางของ scenario โดยล็อก metadata สำคัญ:
  - `scenarioId`, `sourceMissionId`, `firingUnitId`
  - `weaponType`, `charge`, `curve`, `projectile/fuze` ถ้ามี
  - snapshot ค่า `RK`, `TK`, `DK`, `GFT DF Corr`, `total range correction`, `total fuze correction`, `SHD/DHD/Lazy Z`
- ปุ่ม `บันทึกตัวแก้` ใน `PRECISION REGISTRATION`:
  - กดแล้ว validate ว่ามี `precisionDiagramData` ครบ
  - save เป็น chart/global correction record
  - silent refresh scenario
  - toast แจ้งว่า “บันทึกตัวแก้เข้า Chart แล้ว”
- หน้า `Computation`:
  - เพิ่ม selector สำหรับ `Registration Correction`
  - แสดงเฉพาะรายการที่ match อย่างน้อย `scenario + firing unit + weaponType + charge + curve`
  - ค่า default = ไม่เลือก
  - เมื่อเลือกแล้วให้บันทึก `registrationCorrectionId` ใน `computedData.config`
- V1 behavior:
  - `Select Only` ก่อน: แสดงว่าใช้ correction set ไหนอยู่ แต่ยังไม่เปลี่ยน `DF/QE/TI`
  - ไม่ apply RK/TK/DK เข้า firing data จนกว่าจะล็อกสูตร GFT setting application แยกต่างหาก

## API / Data
- เพิ่ม backend endpoint สำหรับ correction records:
  - `GET /scenarios/:id/registration-corrections`
  - `POST /scenarios/:id/registration-corrections`
  - optional later: `DELETE /registration-corrections/:id`
- เพิ่ม Prisma model ใหม่แทนการยัด JSON ลง CFF:
  - เหตุผล: correction เป็น chart-level reusable data ไม่ใช่ข้อมูลของ CFF เดียว
  - `FireMission.computedData` ยังเก็บ snapshot/selected id ได้เหมือนเดิม
- Source CFF ยังเป็น audit trail:
  - correction record ต้องรู้ว่ามาจาก CFF/mission ไหน
  - CFF เดิมไม่ถูกแก้เป็น source-of-truth ของตัวแก้ global

## Doctrine / UI Rules
- อัปเดต wiki ว่าโปรแกรมเก็บ Precision Registration correction เป็น scenario-level chart correction แต่ต้อง match firing conditions ก่อนใช้
- เพิ่ม rule ใน `style.md`:
  - ตัวแก้ registration เป็น reusable chart correction
  - ห้าม auto-apply โดยไม่แสดง source และ firing-condition match
  - V1 selector เป็น select-only ไม่เปลี่ยน firing data

## Test Plan
- กด `บันทึกตัวแก้` แล้วมี correction record ถูกสร้างและยังผูกกับ CFF เดิม
- refresh scenario แล้ว correction ยังอยู่
- หน้า `Computation` เห็น correction เฉพาะเมื่อ firing unit / charge / curve match
- เลือก correction แล้ว `computedData.config.registrationCorrectionId` ถูกบันทึก
- เลือก correction แล้วค่า `DF/QE/TI` ยังไม่เปลี่ยนใน V1
- เปิด CFF/mission อื่นที่ไม่ match แล้วไม่เห็น correction นั้น
- รัน `cd frontend && npm run build`

## Assumptions
- Scope ที่ล็อกแล้ว: `Chart Global + Manual Select + Select Only`
- การ apply RK/TK/DK เข้า firing data จะทำเป็นงานถัดไปหลังล็อกสูตร GFT setting application
- Correction ไม่ควรเก็บแค่ใน CFF เพราะจะใช้ต่อไม่ได้ และไม่ควร global ทั้ง chart โดยไม่ match firing conditions
