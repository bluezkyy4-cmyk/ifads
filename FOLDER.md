# กฎโฟลเดอร์ — เริ่มจาก repository root

## ขอบเขตและการสืบทอด

ไฟล์นี้เป็นจุดเริ่มต้นของกฎโฟลเดอร์ทั้งโปรเจกต์ ใช้ร่วมกับ [AGENTS.md](AGENTS.md) และ [schema ฉบับเต็ม](TC/wiki/Agentic/schema.md)
อ่านตามลำดับ: root FOLDER.md → FOLDER.md ของโฟลเดอร์แม่แต่ละระดับ → FOLDER.md ของโฟลเดอร์เป้าหมาย รวมถึง AGENTS.md และ standing rules ที่เกี่ยวข้อง กฎลูกเพิ่มรายละเอียดได้แต่ไม่ขัดคำสั่งผู้ใช้หรือกฎส่วนกลาง

## กฎที่ทุกโฟลเดอร์งานต้องสืบทอด

1. ทุกโฟลเดอร์งานที่โปรเจกต์ดูแลต้องมี `FOLDER.md` ของตนเอง สร้างพร้อมโฟลเดอร์ใหม่ โดยไม่เขียนทับ README เดิม
2. แต่ละไฟล์ต้องระบุหน้าที่/ขอบเขต ลิงก์กฎแม่ กฎเฉพาะ และประวัติอัปเดต เมื่อเปลี่ยนกฎกลางให้แก้ schema ก่อน แล้วปรับ root FOLDER.md และ compact AGENTS.md/CLAUDE.md ให้สอดคล้องกัน
3. เมื่อเพิ่ม แก้ ย้าย หรือลบไฟล์ ให้เพิ่มบันทึกใน FOLDER.md ของโฟลเดอร์นั้น ระบุวันที่ YYYY-MM-DD ตาม Asia/Bangkok งานและไฟล์ที่เกี่ยวข้อง เพิ่มรายการใหม่ด้านบนและคงประวัติเดิม โฟลเดอร์แม่บันทึกด้วยเมื่อกฎหรือรายการลูกเปลี่ยน
4. สรุปการเปลี่ยนแปลงแต่ละ session ใน [TC/wiki/log.md](TC/wiki/log.md) ด้วย ห้ามแต่งประวัติย้อนหลังจากเวลาไฟล์
5. การมีไฟล์กฎไม่ขยายขอบเขตงานที่ผู้ใช้อนุญาต และไม่ยกเลิกกฎการอ่านอย่างเดียวของ `TC/raw/`
6. เว้น Git internals, dependencies/installed skills, local tool configuration และ build/cache/runtime output ตามรายการด้านล่าง ให้โฟลเดอร์แม่ควบคุมข้อยกเว้น ไม่แทรกไฟล์ลงในข้อมูลต้นฉบับหรือไฟล์ที่เครื่องมือสร้าง และไม่เดินตาม symlink ซ้ำ
7. ก่อนจบงาน ตรวจว่าโฟลเดอร์ที่เพิ่มมี FOLDER.md ลิงก์กฎแม่เปิดได้ และประวัติตรงกับการเปลี่ยนแปลงจริง

## การใช้ทีม Agent

ทุกงานผ่าน Coordinator และการกระจายงานจริงตาม [agents/WORKFLOW.md](agents/WORKFLOW.md) ใช้ทะเบียนและแม่แบบใน agents/ ผู้ช่วยไม่แก้ทะเบียนรวมพร้อมกัน จำกัด 3 ผู้ช่วยและผู้เขียนหนึ่งรายต่อไฟล์ ตรวจรับอย่างอิสระและอัปเดต Proposal อัตโนมัติเฉพาะชุดงานที่มีผลต่อเนื้อหาและผ่านเกณฑ์

## การจัดเก็บ Proposal

ใช้ `proposals/` เก็บไฟล์ DOCX ทุกเวอร์ชันเรียงกันโดยตรง ระบุเวอร์ชันในชื่อไฟล์ ไม่สร้างโฟลเดอร์ย่อยซ้อน เก็บสคริปต์และ QA เดิมเป็น ZIP ที่ `TC/wiki/qa/` อ่าน [กฎ DOCX](TC/wiki/Agentic/docx-formatting-rules.md) ก่อนแก้เอกสาร ไม่เขียนทับข้ามเวอร์ชัน การย้ายไฟล์ต้องตรวจ SHA-256 และแก้ลิงก์/เส้นทางที่เกี่ยวข้อง คง manifest เก่าเพื่อการตรวจย้อนหลัง

## พื้นที่ยกเว้น

- `TC/raw/`: อ่านอย่างเดียว
- ชื่อโฟลเดอร์เครื่องมือ/ผลลัพธ์: `.git`, `node_modules`, `.venv`, `venv`, `__pycache__`, `.next`, `dist`, `build`, `coverage`, `bin`, `obj`, `.cache`, `font-cache`
- การตั้งค่าเฉพาะเครื่อง/แพ็กเกจติดตั้ง: `.obsidian`, `.vscode`, `.idea`, `.agents`, `.claude` และส่วนอื่นของ `.codex`
- ข้อยกเว้นที่ทีมดูแล: `.codex/config.toml`, `.codex/FOLDER.md`, `.codex/agents/` ต้องติดตามไฟล์และกฎโฟลเดอร์เหมือนพื้นที่งานทั่วไป
- Symlink: ใช้กฎของปลายทาง ไม่สร้างไฟล์ซ้ำตามลิงก์
- หากพื้นที่ที่ยกเว้นเปลี่ยนเป็นพื้นที่งานที่ทีมดูแล ให้ทบทวนข้อยกเว้นและเพิ่ม FOLDER.md ในการเปลี่ยนแปลงเดียวกัน

## ประวัติการอัปเดต

- 2026-11-09: AGT-20261109-007: เพิ่มกฎ neutral dim สำหรับ FP ที่ไม่ active ใน HUB โดยไม่เปลี่ยน DUAL หรือ persisted activation
- 2026-11-09: AGT-20261109-006: แยก display-active FP ของ HUB จาก DUAL และ active FP ที่ persist แยกราย Unit พร้อมอัปเดต Fire Mission Processing rules
- 2026-11-09: AGT-20261109-005: เพิ่มกฎและ frontend reactivity ให้ DUAL Safety-T ทั้งสองฝั่ง execute/render verdict glow พร้อมกันโดยไม่รอ Detail
- 2026-11-09: AGT-20261109-004: บันทึกผลตรวจ read-only ของ DUAL Safety runtime/persistence ใน agents report และ wiki log โดยไม่มี product change
- 2026-11-09: AGT-20261109-003: ปรับ FireMissionProcessing.md ให้ DUAL จับคู่ Unit DDL ปัจจุบันกับ FP ที่ ACTIVE โดยไม่สลับกลับไป legacy owner
- 2026-11-09: AGT-20261109-002: ปรับ FireMissionProcessing.md เรื่องชื่อหน่วยมุมขวาบนของ crosshair ที่ ACTIVE โดยไม่เพิ่มเส้นไปเป้าหมาย
- 2026-11-09: AGT-20261109-001: ปรับ FireMissionProcessing.md ให้ DUAL แสดง FP ทุกจุดตลอดโดยไม่กรองตาม Unit DDL
- 2026-11-06: AGT-20261106-001 follow-up: แยก DUAL ACTIVE FP จาก HUB ปกติ และกำหนดกฎ full-width card/Safety-T header ใน root Fire Mission Processing และ Safety rules
- 2026-11-06: AGT-20261106-001: ปรับ HUB DUAL ให้ unit selector เป็น DDL เปล่า, chart context ตามฝั่งที่โต้ตอบล่าสุด และ Safety-T/Primary Computation ใช้พื้นที่กระชับขึ้น; แก้ source findings เรื่อง action access, metadata fit และ chart label minimum; QA retest ปิดโดยไม่มีผลกลับมา จึงคงข้อจำกัด browser acceptance ไว้ในรายงาน
- 2026-11-05: AGT-20261105-002: ปรับ root Fire Mission Processing และ Safety rules ให้ครอบคลุม layout/interaction ของ HUB DUAL
- 2026-11-05: AGT-20261105-001: เพิ่มกฎ Fire Mission Processing สำหรับ DUAL-side unit authority และจำกัด legacy Fire Order fallback ให้ไม่กำกวม
- 2026-11-03: ตั้งทีม 9 บทบาท บังคับ Coordinator routing เพิ่ม agents/ และ allowlist .codex/config.toml, .codex/FOLDER.md, .codex/agents/; ปรับ AGENTS.md/CLAUDE.md/.gitignore ตาม schema
- 2026-11-03: ปรับกฎ AGENTS.md, CLAUDE.md และ FOLDER.md ให้ Proposal เป็นไฟล์เรียงใน proposals/ โดยไม่มีโฟลเดอร์ย่อย
- 2026-11-03: ตั้งกฎเริ่มที่ root และสืบทอดสู่ทุกโฟลเดอร์งาน เพิ่ม FOLDER.md; ปรับ schema, AGENTS.md, CLAUDE.md และย้าย Proposal 5 เวอร์ชันมาใต้ proposals/ พร้อมตรวจความครบถ้วนและรักษาทางเข้าเดิม
