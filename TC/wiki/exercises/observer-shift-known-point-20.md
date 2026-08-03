# Exercise — Observer Shift From Known Point: 40 Examples

## Section I: Purpose

แบบฝึกนี้สำหรับ **ผู้ตรวจการณ์** ที่ต้องการร้องขอยิงแบบ **Shift From Known Point** โดยไม่ต้องใช้พิกัด ต.1/ต.2

ผู้ตรวจการณ์รู้:
- RP ที่จะย้ายจาก
- มุมภาค RP ที่จะประกาศ
- ระยะจาก ต. ไป RP
- ทิศทาง ซ้าย/ขวา
- Lateral เป็น mils
- TGT RG
- ผลการแก้ทางดิ่ง `U/D`

FDO frame:
- **Accurate target location**: ผู้ตรวจการณ์ต้องแปลง deviation mils เป็น meters ถูกต้องก่อนส่ง CFF
- **Accurate computational procedures**: ใช้ mil relation และ range difference เพื่อสร้าง `LEFT/RIGHT` และ `ADD/DROP` ตาม CFF shift fields ใน [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- **Accurate firing unit location**: ไม่ใช้ในโจทย์ฝั่งผู้ตรวจการณ์นี้โดยตรง

---

## Section II: Student Task

สำหรับแต่ละรายการ ให้ผู้ฝึกคำนวณและเขียน shift elements:

```text
RP, DIR xxxx, LEFT/RIGHT xxx, ADD/DROP xxx, UP/DOWN xxx
```

Computation rules:

```text
LEFT/RIGHT meters = ระยะจาก ต. ไป RP × Lateral mils / 1000
ADD/DROP meters   = TGT RG − ระยะจาก ต. ไป RP

Positive range difference = ADD
Negative range difference = DROP
```

Rounding: `LEFT/RIGHT meters` ปัด nearest 10m.

---

## Section III: Observer Shift Problems

| Ex | RP | มุมภาค RP | ระยะ (m) | ทิศทาง | Lateral (mils) | TGT RG (m) | ผลการแก้ทางดิ่ง (U/D) |
|---|---|---:|---:|---|---:|---:|---|
| OSKP-01 | RP-1 | 0115 | 2650 | LEFT | 27 | 3350 | UP 55 |
| OSKP-02 | RP-2 | 0285 | 3150 | RIGHT | 39 | 2850 | DOWN 45 |
| OSKP-03 | RP-3 | 0465 | 2050 | RIGHT | 52 | 2600 | UP 85 |
| OSKP-04 | RP-4 | 0635 | 3750 | LEFT | 67 | 4200 | DOWN 65 |
| OSKP-05 | RP-5 | 0815 | 2950 | LEFT | 31 | 2300 | UP 95 |
| OSKP-06 | RP-6 | 0995 | 4250 | RIGHT | 76 | 4700 | DOWN 75 |
| OSKP-07 | RP-7 | 1165 | 3450 | RIGHT | 44 | 3050 | UP 45 |
| OSKP-08 | RP-8 | 1345 | 2350 | LEFT | 83 | 2900 | DOWN 115 |
| OSKP-09 | RP-1 | 1515 | 2850 | RIGHT | 59 | 3650 | UP 65 |
| OSKP-10 | RP-2 | 1685 | 4050 | LEFT | 36 | 3500 | DOWN 85 |
| OSKP-11 | RP-3 | 1865 | 2550 | LEFT | 71 | 2100 | UP 105 |
| OSKP-12 | RP-4 | 2045 | 3650 | RIGHT | 48 | 4450 | DOWN 55 |
| OSKP-13 | RP-5 | 2225 | 4450 | RIGHT | 64 | 5000 | UP 125 |
| OSKP-14 | RP-6 | 2405 | 2750 | LEFT | 29 | 2400 | DOWN 35 |
| OSKP-15 | RP-7 | 2585 | 3350 | RIGHT | 87 | 4100 | UP 75 |
| OSKP-16 | RP-8 | 2765 | 3950 | LEFT | 54 | 4550 | DOWN 105 |
| OSKP-17 | RP-1 | 2945 | 2150 | LEFT | 42 | 2800 | UP 45 |
| OSKP-18 | RP-2 | 3125 | 4550 | RIGHT | 73 | 3900 | DOWN 95 |
| OSKP-19 | RP-3 | 3305 | 3050 | LEFT | 33 | 3450 | UP 115 |
| OSKP-20 | RP-4 | 3485 | 3850 | RIGHT | 69 | 4500 | DOWN 65 |
| OSKP-21 | RP-5 | 3665 | 2450 | RIGHT | 57 | 3000 | UP 85 |
| OSKP-22 | RP-6 | 3845 | 3250 | LEFT | 46 | 2750 | DOWN 45 |
| OSKP-23 | RP-7 | 4025 | 4150 | RIGHT | 81 | 4800 | UP 135 |
| OSKP-24 | RP-8 | 4205 | 2250 | LEFT | 38 | 3100 | DOWN 75 |
| OSKP-25 | RP-1 | 4385 | 3550 | LEFT | 62 | 2950 | UP 55 |
| OSKP-26 | RP-2 | 4565 | 4650 | RIGHT | 25 | 5200 | DOWN 125 |
| OSKP-27 | RP-3 | 4745 | 2850 | LEFT | 79 | 2150 | UP 95 |
| OSKP-28 | RP-4 | 4925 | 3750 | RIGHT | 35 | 4300 | DOWN 85 |
| OSKP-29 | RP-5 | 5105 | 2350 | RIGHT | 67 | 3600 | UP 65 |
| OSKP-30 | RP-6 | 5285 | 4350 | LEFT | 51 | 3900 | DOWN 115 |
| OSKP-31 | RP-7 | 5465 | 3150 | RIGHT | 74 | 4700 | UP 75 |
| OSKP-32 | RP-8 | 5645 | 2650 | LEFT | 28 | 2200 | DOWN 55 |
| OSKP-33 | RP-1 | 5825 | 4050 | LEFT | 56 | 3500 | UP 105 |
| OSKP-34 | RP-2 | 6005 | 3450 | RIGHT | 89 | 5050 | DOWN 95 |
| OSKP-35 | RP-3 | 6185 | 2950 | LEFT | 43 | 2500 | UP 45 |
| OSKP-36 | RP-4 | 0075 | 4550 | RIGHT | 66 | 4100 | DOWN 135 |
| OSKP-37 | RP-5 | 0235 | 2250 | RIGHT | 32 | 2950 | UP 65 |
| OSKP-38 | RP-6 | 0395 | 3850 | LEFT | 77 | 4550 | DOWN 75 |
| OSKP-39 | RP-7 | 0555 | 2750 | RIGHT | 49 | 3300 | UP 115 |
| OSKP-40 | RP-8 | 0715 | 4250 | LEFT | 85 | 5000 | DOWN 105 |

---

## ดูเพิ่มเติม / See Also

- [[observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]]
- [[shift-known-point-r472-t1-t2|Exercise — ร้อย.ป.472 Shift From Known Point]]
- [[../TC-3-09.81/ch06-chart|Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
