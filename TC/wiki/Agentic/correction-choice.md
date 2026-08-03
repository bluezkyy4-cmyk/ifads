---
tags: [agentic, mirror, ui, correction]
---

# Correction Choice Rule (Mirror)

> **Root source-of-truth:** `CorrectionChoice.md` — page นี้ mirror + cross-link

กฎ UI สำหรับช่องเลือกค่าตัวแก้ (direction/sign choice) ใน worksheet/table

## Trigger

- ทำช่องเลือกค่าตัวแก้
- สร้าง/แก้ช่อง `L / R`, `+ / -`, `T / H`, `D / I`, หรือช่องเลือกทิศทาง/เครื่องหมายของ correction
- ย้าย/merge/split/จัด layout ช่อง correction choice

## Rule

- ช่องเลือกต้องแสดงตัวเลือกทั้งหมดเสมอ แม้ยังไม่มี filled value
- ตัวเลือกทิศทาง `L / R` แสดงเป็น `L / R` ใน label; วงกลมเฉพาะตัวที่ถูกเลือก (วง `L` หรือ `R`)
- filled value ด้านล่างแสดง**เฉพาะตัวเลข** ไม่ใส่ `L`, `R`, `mils`, หรือข้อความทิศทางซ้ำ
- ยังไม่มีค่า/ยังไม่รู้ตัวเลือก → แสดงตัวเลือกทั้งหมดโดยไม่วงตัวใด
- ช่อง label-only (`DRIFT CORR`, `CROSS WIND CORR`, `MET DEFL CORR`, `ROTATION CORR`) ต้องไม่มี filled value; ตัวเลขไปอยู่ช่อง choice ถัดไป
- สำหรับ deflection correction math ให้ normalize ทิศทางเป็น `L/ซ้าย = +` และ `R/ขวา = -` เสมอ เช่น `ขวา 4` = `-4`, `ซ้าย 4` = `+4`

## Display Pattern

```text
Label row:
L / R     โดยวงตัวที่ถูกต้อง

Filled value row:
เฉพาะตัวเลข
```

## Example

```text
DRIFT CORR      L / (R)
                12

CROSS WIND CORR (L) / R
                4.5
```

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[fire-mission-processing|Fire Mission Processing Rule]] (direction correction display path)
- [[../TC-3-09.81/ch11-meteorological-techniques|Ch.11 Met corrections (cross wind, deflection)]]
