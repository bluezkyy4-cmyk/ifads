# กฎและประวัติ — frontend/src/pages

## หน้าที่และขอบเขต

กำกับไฟล์และโฟลเดอร์ย่อยใน `frontend/src/pages/` โดยใช้ README หรือเอกสารเฉพาะพื้นที่ประกอบเมื่อมี

## กฎที่สืบทอด

- [กฎโฟลเดอร์แม่](../FOLDER.md)
- [กฎหลักที่ root](<../../../FOLDER.md>)
- [AGENTS.md ของโปรเจกต์](<../../../AGENTS.md>)

## กฎเฉพาะโฟลเดอร์

- อ่าน README, AGENTS.md และกฎเฉพาะงานที่เกี่ยวข้องก่อนแก้เนื้อหา การตั้งกฎโฟลเดอร์ครั้งนี้ไม่เปลี่ยนพฤติกรรมซอฟต์แวร์หรือข้อมูลเดิม
- โฟลเดอร์งานใหม่ต้องมี FOLDER.md; บันทึกการเพิ่ม แก้ ย้าย หรือลบไฟล์ในประวัติด้านล่าง และสรุป session ใน TC/wiki/log.md

## ประวัติการอัปเดต

- 2026-11-09: AGT-20261109-006: ส่ง selected HUB FP ไป fullscreen Chart เพื่อไม่ให้ active FP ของ Unit อื่นเรืองค้างหลังออกจาก DUAL
- 2026-11-06: AGT-20261106-001 follow-up: ปรับ ScenarioPage.jsx ให้ modal แก้ FP ที่เปิดจาก DUAL ไม่แสดง ACTIVE badge ของ HUB ปกติ
- 2026-11-05: AGT-20261105-002: ส่ง unit/CHG context ของ DUAL ไป +FP/Hip Shoot และซ่อน status footer เฉพาะ DUAL
- 2026-11-05: AGT-20261105-001: ส่งต่อ selected unit ของ DUAL side ไปยัง Fire Order modal และผูกสถานะ modal กับ Mission + Firing Point
- 2026-11-03: เริ่มใช้ FOLDER.md สำหรับกฎและประวัติของโฟลเดอร์นี้ ประวัติก่อนวันนี้คงอยู่ในเอกสารเดิมและ log กลาง
