---
tags: [agentic, shared, fire-order, firing-sheet]
source: TC-3-09.81
---

# Shared — Target Number Assignment & Preservation

กฎกลาง (canonical): การ assign และ preserve `targetNumber` ตอนออก Fire Order และตลอด lifecycle ของ mission

## Assignment Rule

- ออก Fire Order ต้อง assign `targetNumber` **ทันที** ไม่รอ EOM
- ถ้า CFF ขอด้วยหมายเลขเป้าหมายเดิม (`cff.targetNumber`) → ใช้เลขนั้น
- ถ้าไม่มี → backend assign จาก `scenario.targetPrefix + scenario.missionCounter`, increment counter, persist ลง `mission.targetNumber` และ `fireOrder.targetNumber`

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
