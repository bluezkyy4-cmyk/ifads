# Agent Handoff Templates

## คำสั่งมอบหมาย

```text
Task / subtask ID:
Role และ role instruction file:
Objective:
Source paths + version/hash:
Allowed read scope / write_paths (exclusive owner):
Dependencies / prior evidence:
Expected output:
Acceptance checks:
Environment / data / UI surface (ถ้ามี):
Proposal impact / batch ID:
Constraints: no sub-delegation; report to Coordinator; no unsupported claims.
```

## ผลตอบกลับ

```text
Task ID / role / actual runtime agent ID:
Status:
Actions and changed files:
Baseline inspected:
Evidence and checks (actual/expected):
Findings with severity / references:
Unverified items / blockers:
Proposal claims affected and supported wording:
Recommended next owner:
```

## รายงาน QA

```text
Issue ID / task ID / baseline:
Type: reproducible_bug | user_report | ux_suggestion
Priority: P0 | P1 | P2 | P3
Surface / user role / viewport / environment / sample data:
Steps:
Expected / actual:
Evidence (screenshot/log/file reference):
User impact:
Suggested correction:
Acceptance criterion:
Retest: not_run | pass | fail / reviewer / baseline / evidence
```

## หลักฐานและผลกระทบ Proposal

```text
Claim ID / task ID / batch ID:
Claim / proposed wording / section:
State: implemented | tested | planned | unverified
Source path/version/hash and evidence location:
Evidence type: automated_check | agent_inspection | tabletop_simulation | human_user_trial
Evidence reviewer / findings:
Innovation criteria affected / reviewer / findings:
Content impact: yes | no (reason):
Candidate path / render checks / independent review:
Source stable and saved:
Published version/path/hash or pending reason:
```

## ทะเบียนงาน

Coordinator ใช้ tasks.json เป็นทะเบียนหลัก ผู้ช่วยคืนผลให้ Coordinator เพิ่มข้อมูล ไม่แก้ทะเบียนพร้อมกัน บันทึก baseline ของงานย่อยก่อนอ่าน/แก้และหลังแก้เมื่อจำเป็น ไม่บันทึก secret หรือข้อมูลภารกิจจริงในทะเบียน

ไฟล์รายงาน task สามารถอยู่แบบเรียบใน agents/ ใช้ชื่อที่มี task ID; evidence ขนาดใหญ่เก็บในพื้นที่ QA ที่มีกฎของตนเอง รายงาน/แม่แบบไม่ใช่หลักฐานว่าการตรวจเกิดขึ้นแล้ว
