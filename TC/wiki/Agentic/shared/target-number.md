---
tags: [agentic, shared, fire-order, firing-sheet]
source: TC-3-09.81
---

# Shared — Target Number Assignment & Preservation

กฎกลาง (canonical): การ assign และ preserve `targetNumber` ตอนออก Fire Order และตลอด lifecycle ของ mission

## Assignment Rule

- ออก Fire Order ต้อง assign `targetNumber` **ทันที** ไม่รอ EOM
- ถ้า CFF ขอด้วยหมายเลขเป้าหมายเดิม (`cff.targetNumber`) → ใช้เลขนั้น
- ถ้าไม่มี → backend increment `scenario.missionCounter` แบบ atomic ภายใน transaction เดียวกับ Fire Order, ใช้ค่า pre-increment ร่วมกับ `scenario.targetPrefix`, แล้ว persist ลง `mission.targetNumber` และ `fireOrder.targetNumber`
- UI ห้ามแสดงเลข TGT คาดการณ์ก่อน commit; หลัง issue สำเร็จให้แสดงเลขจริงใน success modal และค่อยทำ Firing Sheet flow ต่อเมื่อผู้ใช้ปิด modal
- Counter ไม่ลดและเลขที่เคย commit แล้วไม่ใช้ซ้ำแม้ Mission หรือ Fire Order ถูกลบ; transaction ที่ rollback ต้องไม่ใช้เลข

## Preservation Rule

- เมื่อจบภารกิจ (`จภ.` / `END_OF_MISSION`) ห้ามออกหมายเลขเป้าหมายใหม่ ถ้า `mission.targetNumber` หรือ `cff.targetNumber` มีค่าอยู่แล้ว
- CFF หลายใบที่อ้างหมายเลขเป้าหมายเดียวกัน → แยกภารกิจด้วย `DTG / หมู่วันเวลา` และ `CFF number` ไม่ใช่เปลี่ยน target number
- Firing Sheet ต้องใช้หมายเลขเป้าหมายนี้เสมอ

> **Duplicated in (root standing-rule files):**
> - `FireMissionProcessing.md` — Operating Rule (assign on issue + EOM preserve)
> - `firingsheet.md` — "Target Number Preservation"
> - `FireOrder.md` — Element 10 `TARGET NUMBER` + Five Requirements §1

## ดูเพิ่มเติม / See Also

- [[../dtg|DTG Rule]]
- [[issue-snapshot|Shared — Issue Snapshot]]
- [[../fire-mission-processing|Fire Mission Processing Rule]]
- [[../../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
