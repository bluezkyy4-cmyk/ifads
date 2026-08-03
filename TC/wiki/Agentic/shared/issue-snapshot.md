---
tags: [agentic, shared, fire-order, computation]
source: TC-3-09.81
---

# Shared — Issue Snapshot (Source of Truth)

กฎกลาง (canonical): หลังออก/เตรียมออก Fire Order แล้ว `issueSnapshot` คือ **source-of-truth** ห้ามให้ panel ใด recompute แล้วได้ค่าขัดกับคำสั่งยิงที่ออกไป

## Rule

- `PRIMARY COMPUTATION`, `PRIMARY COMPUTATION DETAIL`, และ `Firing Sheet` ต้องใช้ `issueSnapshot` ชุดเดียวกันเป็นแหล่งค่าหลัก
- Detail/Worksheet ทำหน้าที่ **display/format** ค่าจาก snapshot ก่อน แล้วค่อย fallback ไป compute logic เดิม **เฉพาะ** field ที่ snapshot เก่ายังไม่มี
- mission status หลังออก Fire Order = `FIRE_ORDER_ISSUED`

## Snapshot ที่ต้อง freeze (`useMissionComputation.issueSnapshot`)

- **correction identity**: correction label, selected correction policy, registration/met correction id, selected line
- **controls**: firing unit id/name, table key, charge, weapon type, curve, shell, fuze, correction mode/id, precision registration flag, firing point id/name/location
- **values**: chart range, expressed range, adjusted range, chart deflection, direction correction, deflection to fire, fuze setting, elevation, site, VI, CAS, angle T, drift, QE, range factors, Table F/G readings

นี่คือชุดข้อมูลที่ต้อง frozen เมื่อออก Fire Order เพื่อกัน recompute ขัดกับคำสั่งยิงที่ออกไปแล้ว

> **Duplicated in (root standing-rule files):**
> - `FireOrder.md` — "Computation Snapshot ที่มีอยู่" + Operating Rules
> - `FireMissionProcessing.md` — Primary Computation Correction State Rule
> - `firingsheet.md` — "Source of Truth"

## ดูเพิ่มเติม / See Also

- [[target-number|Shared — Target Number]]
- [[element-discipline|Shared — Fire Order Element Discipline]]
- [[../fire-order|Fire Order Rule]]
- [[../fire-mission-processing|Fire Mission Processing Rule]]
- [[../../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
