# กฎและประวัติ — frontend/src/components/FiringChart

## หน้าที่และขอบเขต

กำกับไฟล์และโฟลเดอร์ย่อยใน `frontend/src/components/FiringChart/` โดยใช้ README หรือเอกสารเฉพาะพื้นที่ประกอบเมื่อมี

## กฎที่สืบทอด

- [กฎโฟลเดอร์แม่](../FOLDER.md)
- [กฎหลักที่ root](<../../../../FOLDER.md>)
- [AGENTS.md ของโปรเจกต์](<../../../../AGENTS.md>)

## กฎเฉพาะโฟลเดอร์

- อ่าน README, AGENTS.md และกฎเฉพาะงานที่เกี่ยวข้องก่อนแก้เนื้อหา การตั้งกฎโฟลเดอร์ครั้งนี้ไม่เปลี่ยนพฤติกรรมซอฟต์แวร์หรือข้อมูลเดิม
- โฟลเดอร์งานใหม่ต้องมี FOLDER.md; บันทึกการเพิ่ม แก้ ย้าย หรือลบไฟล์ในประวัติด้านล่าง และสรุป session ใน TC/wiki/log.md

## ประวัติการอัปเดต

- 2026-11-09: AGT-20261109-007: เปลี่ยน FP ที่ไม่ active ใน HUB explicit context เป็นสี neutral dim แทนสี Unit โดยคง active/hover/selection และ DUAL colors
- 2026-11-09: AGT-20261109-006: เพิ่ม display-only active FP override ให้ HUB preview/fullscreen เน้นเฉพาะ HUB context และคง DUAL highlighted-ID behavior เดิม
- 2026-11-09: AGT-20261109-003: ให้ active FP label ใน DUAL ใช้ Unit จาก side context และไม่ fallback ไป legacy FP owner
- 2026-11-09: AGT-20261109-002: ปรับ FiringChart.jsx ให้ active FP crosshair แสดงชื่อหน่วยที่มุมขวาบน โดยไม่วาดเส้นเชื่อมเป้าหมาย
- 2026-11-06: AGT-20261106-001 follow-up: เพิ่ม DUAL-only FP marker mode เพื่อไม่เอา global HUB active มาปนและให้ FP อื่นยังมองเห็นชัด
- 2026-11-06: AGT-20261106-001: คงตัวอักษรแกน Chart ขั้นต่ำ 11px และปรับความถี่ตามระยะ grid เพื่อเลี่ยง label ทับกัน พร้อมตัวเลขบนทั้งสี่ด้าน
- 2026-11-05: AGT-20261105-002: เพิ่มสี override สำหรับ marker ของ Firing Point ที่ DUAL เลือกสองฝั่ง โดยไม่เปลี่ยนสี target
- 2026-11-03: เริ่มใช้ FOLDER.md สำหรับกฎและประวัติของโฟลเดอร์นี้ ประวัติก่อนวันนี้คงอยู่ในเอกสารเดิมและ log กลาง
