---
tags: [agentic, shared, ammo, fire-order, firing-sheet]
source: TC-3-09.81
---

# Shared — Unit to Fire Mapping

Mapping กลาง (canonical) ระหว่าง canonical value, Thai display label, และจำนวนกระบอก ใช้ร่วมกันทุกจุด: Fire Order DDL, Fire Order Element 1, Firing Sheet display, worksheet label, repeat-fire label, และ ammo count

## Mapping Table

| Canonical value | Label ไทย | Gun count |
|---|---:|---:|
| `BATTERY` | ชื่อย่อของ Firing Unit ที่เลือก เช่น `ร้อย.471` | `firingUnit.gunCount` หรือ default `4` |
| `1ST_PLT` | `มว.1` | `2` |
| `2ND_PLT` | `มว.2` | `2` |
| `LEFT` | `คู่ซ้าย` | `2` |
| `CENTER` | `คู่กลาง` | `2` |
| `RIGHT` | `คู่ขวา` | `2` |
| `#1` | `#1` | `1` |
| `#2` | `#2` | `1` |
| `#3` | `#3` | `1` |
| `#4` | `#4` | `1` |

## Rules

- ถ้าเป็น `BATTERY`, `BTRY`, `กองร้อย`, `ร้อย`, `ร้อย.472`, หรือ `ร้อย.ป.472` และไม่มี `gunCount` จริง ให้ใช้ default `4`
- ใน Issue Fire Order modal ค่า `BATTERY` ต้องใช้ Unit context จาก override/computation snapshot ก่อน CFF legacy และ normalize prefix เช่น `ร้อย.ป.471` เป็น `ร้อย.471`; ถ้าไม่มี Unit context จึง fallback label เดิม `ร้อย.472`
- ข้อมูลเก่า `PLATOON` ให้ fallback เป็น `1ST_PLT` / `มว.1` และนับ `2 กระบอก`
- UI/DDL แสดง label ไทย แต่ payload เก็บ **canonical value** เพื่อ compatibility กับข้อมูลเดิมและ logic เดิม

> **Duplicated in (root standing-rule files):**
> - `Ammocount.md` — "Count Rule" mapping table (full)
> - `FireOrder.md` — Element 1 `UNIT TO FIRE` line discipline
> - `firingsheet.md` — "Initial Fire Order Ammo Count" + "Repeat Fire / ยซ." labels
>
> page นี้เป็น canonical statement ของ mapping เมื่อแก้ค่าใดให้ sync 3 ไฟล์ข้างบน

## ดูเพิ่มเติม / See Also

- [[ammo-count|Shared — Ammo Count (Cell120 formula)]]
- [[../fire-order|Fire Order Rule]]
- [[../firing-sheet|Firing Sheet Rule]]
- [[../../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
