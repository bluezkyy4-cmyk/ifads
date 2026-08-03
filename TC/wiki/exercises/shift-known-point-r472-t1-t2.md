# Exercise — ร้อย.ป.472 Shift From Known Point: ต.1 / ต.2

## Section I: Purpose

แบบฝึกนี้ให้ จนท. ฝึก **ย้ายจากจุดที่ทราบที่ตั้ง** จาก Known Point เดียวกัน แล้วหา target grid จากข้อมูล `Direction / LEFT-RIGHT / ADD-DROP`

FDO frame:
- **Accurate target location**: Known Point ต้องอยู่ถูกพิกัด และ shift ต้องลงตามทิศของผู้ตรวจการณ์ที่ร้องขอ
- **Accurate computational procedures**: ใช้ขั้นตอน Shift from Known Point ตาม [[../TC-3-09.81/ch06-chart|Ch.6 Firing Chart]] และ CFF shift fields ใน [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- **Accurate firing unit location**: ไม่ใช้ในโจทย์นี้โดยตรง เพราะโจทย์จำกัดที่ target-location plotting

---

## Section II: Conditions

Known Point:

| Known Point | E | N |
|---|---:|---:|
| KP-1 | 9200 | 9700 |

Observer basis:

| Observer | E | N |
|---|---:|---:|
| ต.1 | 9216 | 9478 |
| ต.2 | 9351 | 9449 |

Unit discipline:
- พิกัด chart ใช้ `1 coordinate unit = 10 m`
- Shift values ในโจทย์เป็น **meters**
- เมื่อลง chart ให้แปลง shift เป็น coordinate units โดยหาร 10

Student task for each example:

1. วาง pin ที่ `KP-1`
2. Orient target grid ตาม `Direction`
3. Plot `ซ้าย/ขวา` ตาม lateral shift
4. Reorient target grid แล้ว plot `เพิ่ม/ลด` ตาม range shift
5. บันทึก target grid สุดท้าย

---

## Section III: ต.1 Shift Examples

| Ex | KP E | KP N | Direction | L/R | Lateral (m) | ADD/DROP | Range Shift (m) |
|---|---:|---:|---:|---|---:|---|---:|
| ต.1-01 | 9200 | 9700 | 0000 | RIGHT | 200 | ADD | 300 |
| ต.1-02 | 9200 | 9700 | 0100 | LEFT | 150 | ADD | 400 |
| ต.1-03 | 9200 | 9700 | 6200 | RIGHT | 250 | DROP | 200 |
| ต.1-04 | 9200 | 9700 | 6000 | LEFT | 300 | ADD | 250 |
| ต.1-05 | 9200 | 9700 | 0400 | RIGHT | 100 | DROP | 350 |
| ต.1-06 | 9200 | 9700 | 5800 | RIGHT | 350 | ADD | 150 |
| ต.1-07 | 9200 | 9700 | 0300 | LEFT | 250 | DROP | 300 |
| ต.1-08 | 9200 | 9700 | 6100 | RIGHT | 150 | ADD | 450 |
| ต.1-09 | 9200 | 9700 | 0000 | LEFT | 400 | DROP | 100 |
| ต.1-10 | 9200 | 9700 | 0500 | RIGHT | 300 | ADD | 200 |

---

## Section IV: ต.2 Shift Examples

| Ex | KP E | KP N | Direction | L/R | Lateral (m) | ADD/DROP | Range Shift (m) |
|---|---:|---:|---:|---|---:|---|---:|
| ต.2-01 | 9200 | 9700 | 5900 | LEFT | 200 | ADD | 300 |
| ต.2-02 | 9200 | 9700 | 5700 | RIGHT | 250 | DROP | 200 |
| ต.2-03 | 9200 | 9700 | 6100 | LEFT | 150 | ADD | 450 |
| ต.2-04 | 9200 | 9700 | 0000 | RIGHT | 300 | DROP | 250 |
| ต.2-05 | 9200 | 9700 | 5500 | LEFT | 350 | ADD | 150 |
| ต.2-06 | 9200 | 9700 | 6200 | RIGHT | 200 | ADD | 400 |
| ต.2-07 | 9200 | 9700 | 5800 | LEFT | 100 | DROP | 300 |
| ต.2-08 | 9200 | 9700 | 6000 | RIGHT | 400 | ADD | 250 |
| ต.2-09 | 9200 | 9700 | 6300 | LEFT | 250 | DROP | 150 |
| ต.2-10 | 9200 | 9700 | 5600 | RIGHT | 150 | ADD | 500 |

---

## ดูเพิ่มเติม / See Also

- [[shift-known-point-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Shift From Known Point]]
- [[observer-grid-plot-r472-t1-t2|Exercise — ร้อย.ป.472 Observer Grid Plot]]
- [[../TC-3-09.81/ch06-chart|Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
