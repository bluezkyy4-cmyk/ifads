# Correction Choice Rule

## Trigger
- ทำช่องเลือกค่าตัวแก้
- สร้างหรือแก้ช่อง L / R, + / -, T / H, D / I, หรือช่องเลือกทิศทาง/เครื่องหมายของ correction
- ย้าย, merge, split, หรือจัด layout ช่อง correction choice ใน worksheet/table

## Rule
- ช่องเลือกค่าตัวแก้ต้องแสดงตัวเลือกทั้งหมดเสมอ แม้ยังไม่มีค่า filled value
- ถ้าเป็นตัวเลือกทิศทาง `L / R` ให้แสดงเป็น `L / R` ใน label
- ให้ทำวงกลมเฉพาะตัวเลือกที่ถูกเลือก เช่น วง `L` หรือวง `R`
- filled value ด้านล่างต้องแสดงเฉพาะตัวเลข ไม่ใส่ `L`, `R`, `mils`, หรือข้อความทิศทางซ้ำ
- ถ้ายังไม่มีค่าหรือยังไม่รู้ตัวเลือกที่ถูกต้อง ให้แสดงตัวเลือกทั้งหมดโดยไม่วงตัวใด
- ช่อง label-only สำหรับชื่อ correction เช่น `DRIFT CORR`, `CROSS WIND CORR`, `MET DEFL CORR`, `ROTATION CORR` ต้องไม่มี filled value
- ตัวเลข correction ต้องไปอยู่ในช่อง choice ถัดไปที่มีตัวเลือก เช่น `L / R`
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
```

```text
CROSS WIND CORR (L) / R
                4.5
```

## Observer operational correction

- ขั้นผลการแก้ของ Observer `บันทึกผลการยิง` ไม่แสดง switch หรือคอลัมน์ `ส่งแก้ / ON-OFF`; ทุกแกนที่ axis policy ของชนวนอนุญาตต้องส่งเสมอ.
- ช่องผลการแก้ที่เว้นว่าง persist เป็นศูนย์แบบ canonical: ทางทิศ `ไม่แก้`, ทางระยะ `0`, และ สกต. `<ทิศเดิม> 0`; แกนที่ `ช.เวลา` ปิดไว้คง `null`.
- กฎนี้ใช้เฉพาะ operational sequential workflow; editor ใน `ประวัติ` คง behavior การแก้ Record เดิมจนกว่าจะมีคำสั่งเปลี่ยนเฉพาะส่วนนั้น.
- ค่าอ้างอิงใต้ช่องเป็น display-only: ขั้นผลการตรวจใช้ผลตรวจล่าสุดก่อนหน้า และขั้นผลการแก้ใช้ผลแก้ล่าสุดก่อนหน้าเท่านั้น; ห้ามนำค่าอ้างอิงย้อนมาคำนวณหรือแก้ draft ปัจจุบัน และวางไว้ก่อน formula preview ของทางทิศ.
