# กฎและประวัติ — frontend/src/components/dashboard

## หน้าที่และขอบเขต

กำกับไฟล์และโฟลเดอร์ย่อยใน `frontend/src/components/dashboard/` โดยใช้ README หรือเอกสารเฉพาะพื้นที่ประกอบเมื่อมี

## กฎที่สืบทอด

- [กฎโฟลเดอร์แม่](../FOLDER.md)
- [กฎหลักที่ root](<../../../../FOLDER.md>)
- [AGENTS.md ของโปรเจกต์](<../../../../AGENTS.md>)

## กฎเฉพาะโฟลเดอร์

- อ่าน README, AGENTS.md และกฎเฉพาะงานที่เกี่ยวข้องก่อนแก้เนื้อหา การตั้งกฎโฟลเดอร์ครั้งนี้ไม่เปลี่ยนพฤติกรรมซอฟต์แวร์หรือข้อมูลเดิม
- โฟลเดอร์งานใหม่ต้องมี FOLDER.md; บันทึกการเพิ่ม แก้ ย้าย หรือลบไฟล์ในประวัติด้านล่าง และสรุป session ใน TC/wiki/log.md

## ประวัติการอัปเดต

- 2026-11-09: AGT-20261109-006: จำกัด ACTIVE styling ของ HUB FP list/Chart ให้เหลือ canonical HUB active FP เดียว ไม่ดึง active ของทุก Unit หรือ DUAL มาปน
- 2026-11-09: AGT-20261109-005: เพิ่ม DUAL Safety-T auto-execute แยก LEFT/RIGHT นอก Detail และ local execution override เพื่อให้ verdict/glow แสดงพร้อมกัน
- 2026-11-09: AGT-20261109-003: แก้ DUAL Unit/FP context ให้ ACTIVE เปลี่ยนเฉพาะ FP, เปลี่ยน Unit แล้วยังคง FP และไม่อิง point.firingUnitId แบบ legacy
- 2026-11-09: AGT-20261109-001: ปรับ HubSurface.jsx ให้ DUAL FP card แสดง scenario FP ทุกจุดแม้เลือก Unit แล้ว โดยไม่เปลี่ยน ACTIVE/EDIT
- 2026-11-06: AGT-20261106-001 follow-up: ปรับ HubSurface.jsx ให้ DUAL FP ACTIVE แยกฝั่ง, จำ unit/FP ตาม scenario/user, แถว FP มี EDIT/ACTIVE และ metadata Safety-T ไม่ย่อเล็กกว่า 11px
- 2026-11-06: AGT-20261106-001: เปลี่ยน Unit card เป็น DDL, Chart input ใช้ฝั่งที่โต้ตอบล่าสุด, คง context Conduct Safety Area และคืน Initial Data/Firing Sheet ใน footer DUAL
- 2026-11-05: AGT-20261105-002: แยก Firing Unit/Point cards, เพิ่ม side-scoped FP actions, ย่อ computation/Safety-T และเน้น FP สองฝั่งใน Chart
- 2026-11-05: AGT-20261105-001: เพิ่ม HUB DUAL side workspaces, independent context, shared chart focus และ per-side Safety-T
- 2026-11-03: เริ่มใช้ FOLDER.md สำหรับกฎและประวัติของโฟลเดอร์นี้ ประวัติก่อนวันนี้คงอยู่ในเอกสารเดิมและ log กลาง
