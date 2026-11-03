# ทีม Agent — Software & Proposal

เริ่มที่ [WORKFLOW.md](WORKFLOW.md) และ [ทะเบียนงาน](tasks.json) ทุกงานผ่าน Coordinator แล้วกระจายให้บทบาทที่เกี่ยวข้อง สูงสุดผู้ช่วย 3 ตัวต่อครั้ง

## บทบาท

- [coordinator](coordinator.md)
- [proposal_writer](proposal_writer.md)
- [evidence_reviewer](evidence_reviewer.md)
- [innovation_reviewer](innovation_reviewer.md)
- [document_editor](document_editor.md)
- [qa_ux_reviewer](qa_ux_reviewer.md)
- [frontend_developer](frontend_developer.md)
- [tooling_developer](tooling_developer.md)
- [code_reviewer](code_reviewer.md)

## เครื่องมือและแบบงาน

- [กฎโฟลเดอร์](FOLDER.md)
- [แม่แบบส่งงานและหลักฐาน](TEMPLATES.md)
- [รายงานตรวจรับการติดตั้ง](AGT-20261103-001-report.md)
- `python3.12 -B agents/sync_agents.py` — สร้าง/ปรับ TOML จากบทบาท
- `python3.12 -B agents/sync_agents.py --check` — ตรวจ drift โดยไม่แก้ไฟล์
- `python3.12 -B agents/validate_agents.py` — ตรวจโครงสร้างและลิงก์
- `python3.12 -B -m unittest discover -s agents -p 'test_*.py'` — ทดสอบเครื่องมือด้วยข้อมูลชั่วคราว

ต้องใช้ Python 3.11 ขึ้นไป (ใช้ tomllib ใน standard library) เครื่องนี้ Python ที่ทดสอบได้อยู่ที่ `/Users/skyeofficial/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3.12` หาก `python3.12` ไม่อยู่ใน PATH ให้ใช้ตำแหน่งนี้แทน ส่วน `python3` ของระบบยังไม่มี tomllib

## วิธีใช้งาน

สั่งงานตามปกติ เช่น “ตรวจความอ่านง่ายของหน้าเอกสารบนมือถือ” หรือ “ตรวจหลักฐานของข้อความใน Proposal” Coordinator ต้องระบุ task ID กระจายงานจริง และรายงานผลพร้อมข้อจำกัด

เมื่อผลพัฒนาที่ตรวจผ่านกระทบเนื้อหา Proposal ทีมจะตรวจหลักฐาน เกลาข้อความ ตรวจคุณค่านวัตกรรม และสร้าง Word รุ่นใหม่ตาม gate ในคู่มือ โดยไม่ขออนุญาตซ้ำในขอบเขตที่อนุมัติ ไม่มี daemon หรือระบบเฝ้ารันนอก session

คำสั่งและตัวตั้งค่าถูกจัดเก็บถาวร แต่ Agent ทำงานเมื่อถูกเรียก ไม่ใช่เก้ากระบวนการที่เปิดค้างตลอดเวลา Native custom-agent loading ต้องตรวจแยกจากการใช้เครื่องมือเรียก Agent ใน session ดูข้อจำกัดจริงในรายงานติดตั้ง

Proposal อยู่ใน [proposals/](../proposals/README.md) เป็นไฟล์เรียงโดยตรง การตั้งทีมครั้งนี้ไม่เปลี่ยนเนื้อหา Proposal หรือโค้ดระบบใช้งาน
