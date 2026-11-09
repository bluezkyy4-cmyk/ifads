# กฎและประวัติ — agents

## หน้าที่และขอบเขต

ทีม Agent: บทบาท คู่มือ แม่แบบ ทะเบียนงาน และตัวตรวจการตั้งค่า

## กฎที่สืบทอด

- [กฎโฟลเดอร์แม่](../FOLDER.md)
- อ่าน AGENTS.md ที่ root และคู่มือ agents/WORKFLOW.md ก่อนทำงาน

## กฎเฉพาะ

- กระจายงานผ่าน Coordinator เท่านั้น ไม่แตก Agent ต่อเอง และไม่แก้ไฟล์ที่อีก Agent เป็นเจ้าของ
- Coordinator เป็นผู้รวบรวมทะเบียนงานและประวัติส่วนกลาง ผู้ตรวจรายงานผลโดยไม่แก้ไฟล์ต้นทาง
- รักษาไฟล์เดิมที่ผู้ใช้แก้ไว้ บันทึกข้อจำกัดตามจริง และห้ามอ้างว่ากฎบทบาทแยกสิทธิ์ runtime
- โฟลเดอร์ย่อยใหม่ต้องมี FOLDER.md; ตัวตั้งค่า Agent สืบทอดโมเดลและสิทธิ์ของ session

## ประวัติการอัปเดต

- 2026-11-09: AGT-20261109-007: บันทึก implementation, independent review และ source-level QA retest ของสี neutral สำหรับ inactive HUB FP markers
- 2026-11-09: AGT-20261109-006: บันทึก QA diagnosis, display-only fix, independent code review และ source-level retest สำหรับ HUB active FP ที่ค้างหลังออกจาก DUAL
- 2026-11-09: AGT-20261109-005: บันทึก implementation และ independent review ของ DUAL Safety-T auto-execute แยกฝั่ง ทำให้ SAFE/UNSAFE glow แสดงพร้อมกันได้ พร้อม persistence race guards และข้อจำกัด canonical snapshot key
- 2026-11-09: AGT-20261109-004: บันทึก read-only diagnosis ของ DUAL Safety preview trigger, shared FP pairing, snapshot key และ dummy ALT source โดยไม่แก้สูตรหรือ product code
- 2026-11-09: AGT-20261109-003: บันทึกงานแก้ DUAL Unit+FP context, independent audit และ code review ใน tasks.json/report
- 2026-11-09: AGT-20261109-002: บันทึกงาน active FP crosshair unit label ใน tasks.json และรายงานตรวจรับ
- 2026-11-09: AGT-20261109-001: บันทึกงาน DUAL FP list visibility ใน tasks.json และรายงานตรวจรับ
- 2026-11-06: AGT-20261106-001 follow-up: เพิ่ม baseline, CSS delegation และ independent DUAL FP/layout review ใน task registry/report
- 2026-11-06: AGT-20261106-001: บันทึก DUAL follow-up fixes, agent reviews และข้อจำกัดใน task registry/report

## ประวัติการอัปเดต

- 2026-11-06: AGT-20261106-001: บันทึก DUAL layout implementation, responsive verification ที่ทำจริง, agent review และข้อจำกัดใน task registry/report
- 2026-11-05: AGT-20261105-002: บันทึก implementation refinement, independent review และ verification report สำหรับ DUAL
- 2026-11-05: AGT-20261105-001: ปิดงาน HUB DUAL พร้อม report, code review ผ่าน และบันทึกข้อจำกัด live two-unit/mobile QA
- 2026-11-05: AGT-20261105-001: บันทึกการมอบหมาย AppHeader/Safety docs และ independent code/UX reviews ใน tasks.json
- 2026-11-03: AGT-20261103-004: บันทึก Writer→Evidence/Innovation→Document Editor→QA/Coordinator จริง และการส่งมอบProposalv4ในtasks.json

- 2026-11-03: AGT-20261103-002: บันทึก task/report ของการตรวจซอฟต์แวร์ทั่วไป พร้อม3ปัญหาUIที่ยังไม่ได้แก้ และผลตรวจอิสระ; ไม่มีการแก้สาระProposal
- 2026-11-03: AGT-20261103-001: สร้างคำสั่ง 9 บทบาท WORKFLOW.md TEMPLATES.md README.md tasks.json เครื่องมือ sync/validate และ 13 regression tests พร้อมรายงานตรวจอิสระ ไม่มีการแก้โปรแกรมหรือ Proposal
- 2026-11-03: เริ่มจัดตั้งทีม Agent ตามแผนที่ผู้ใช้ยืนยัน งาน AGT-20261103-001
