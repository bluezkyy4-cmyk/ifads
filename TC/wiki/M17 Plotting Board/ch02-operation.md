# Ch.2 — การใช้งาน M17 Plotting Board

> **Source:** TM 9-1220-223-14 Ch.2 para 2-1 – 2-10  
> **Sections:** I Setup · II Theory · III Operations (Azimuth / Mil Relation / Survey)

---

## Section I: Setup และ Inspection (para 2-1–2-6)

**ก่อนใช้งาน:**
1. ตรวจ azimuth disk หมุนได้อิสระรอบ pivot
2. ตรวจ pivot point ไม่หลวมหรืองอ
3. ตรวจ alignment ของ grid lines, centerline, index line ตรงกัน
4. ถ้า disk หลวม: ใช้ดินสอปลายแหลมแซะ pivot hole ให้เปิดออกเล็กน้อย (ถ้ายังแก้ไม่ได้ → เปลี่ยนเครื่อง)

---

## Section II: หลักการ (Theory) — para 2-7

### การหา WT Azimuth และ WT Range

M17 ทำงานโดยหลักการ **geometric projection** บน horizontal plane:

```
pivot point = OP (Observer Post)
```

**ขั้นตอน:**

1. **Plot OP** = pivot point (origin)
2. **Plot W (Weapon):** จาก OP ใช้ azimuth + distance → plot จุด W บนกริด
3. **Plot T (Target):** จาก OP ใช้ azimuth + distance → plot จุด T บนกริด
4. **หมุน azimuth disk** จนกระทั่ง W และ T ตกบน **vertical line เดียวกัน** (centerline หรือเส้น parallel)
5. **อ่าน WT azimuth** ที่ index mark
6. **นับช่องกริด** ตาม vertical line จาก W ถึง T = **WT range** (เป็น meters)

> **หมายเหตุ:** vertical line บน M17 = เส้น parallel กับ index line; การที่ W และ T อยู่บน vertical เดียวกัน = WT อยู่ในทิศ gun lay

---

## Section III: Operations

### para 2-8 — Two-Position Rule

M17 มี 2 ท่า (position) ขึ้นกับงาน:

| Position | ลักษณะ | ใช้งาน |
|---------|--------|--------|
| **Arrow away from operator** | ลูกศรบนฐานชี้ออกจากผู้ถือ | หา initial direction และ range |
| **Arrow toward right** | ลูกศรชี้ขวา | หา angle of site |

---

### para 2-9a — หา Initial Direction และ Range (GT Azimuth/Range)

เมื่อ FDC ได้รับ CFF จาก observer:

1. Set pivot = OP location บน chart
2. Plot W (gun position) จาก OP ด้วย azimuth + distance
3. Plot T (target) จาก OP ด้วย azimuth + distance
4. หมุน disk ให้ W และ T อยู่บน vertical line เดียวกัน
5. อ่าน GT azimuth ที่ index mark
6. WT range = จำนวนช่องกริด × scale (50m ต่อช่อง)

---

### para 2-9b — Angle of Site

ใช้ position ที่ 2 (arrow right):
- อ่านจาก plus/minus site scale บน azimuth disk
- ค่าบวก = target สูงกว่า weapon
- ค่าลบ = target ต่ำกว่า weapon

---

### para 2-9c — Mil Relation (การแปลง mils ↔ meters) ^mil-relation-m17

**วัตถุประสงค์:** แปลง lateral deviation ที่ observer รายงาน (mils) เป็น meters ที่ target  
หรือแปลง correction ที่ต้องการ (meters) เป็น deflection change (mils) สำหรับปืน

#### กฎ T < 30 mils (Small T)

เมื่อมุม Angle T (มุมระหว่าง GT line และ OT line) **< 30 mils** — OT และ GT เกือบขนานกัน:

- ใช้ **10-mil graduation = 1 mil** (factor 10:1)
- หมุน disk ไป `observed_mils × 10` mils (เช่น 25 mils → หมุน 250 mils)
- วัด lateral offset บนกริดที่ระยะ OT
- ช่องกริดที่อ่านได้ = lateral displacement เป็น meters

#### Problem 1 — M17 ที่ OP (observer ใช้ M17 เอง)

```
Given:
  OP-to-BasePoint range = 400 m
  Observer: Burst is LEFT 25 mils
  Angle T < 30 mils

Solution:
  Small T → use 10-mil graduation
  Rotate disk: 25 × 10 = 250 mils
  At 400m on index line → measure perpendicular:
    = 2 small squares = 10 m to the LEFT of centerline
  Burst was LEFT of target → correction = RIGHT 10 m
```

> **Correction direction:** opposite of where burst fell  
> Burst LEFT → correction RIGHT

#### Problem 2 — M17 ที่ FDC (FDC แปลง meters → mils)

FDC ได้รับ correction เป็น meters แล้วต้องแปลงเป็น mils เพื่อส่งให้ปืน:

```
Given:
  W-to-BasePoint range = 1700 m
  Observer correction: RIGHT 10 m
  (Burst was LEFT 10 m → correct RIGHT 10 m)

Solution:
  Set azimuth disk: 0 on mil scale (centerline align with index line)
  Locate 1700m on index line
  Measure 10m (2 small squares) to the LEFT of index line
    (LEFT because correction is RIGHT = burst was LEFT)
  Rotate centerline to intersect that point
  Read: 6 mils at index mark

  Previous deflection: Right 30
  New deflection:     Right 30 + Right 6 = Right 36 → round to Right 35 (nearest 5 mils)
```

**สูตรตรวจสอบ:**
```
ΔDF (mils) = (lateral_meters / range_meters) × 1000
           = (10 / 1700) × 1000
           = 5.88 ≈ 6 mils  ✓
```

> M17 ทำสูตรนี้แบบ graphical — แม่น ±5 mils ตาม spec

---

### para 2-9d — Survey: หาตำแหน่ง Second Section

เมื่อ battery มี 2 section และต้องหาตำแหน่งของ section ที่ 2 เพื่อ fire:

1. **Leg 1:** ยิง azimuth A1 ระยะ D1 จาก pivot = OP → plot จุด P1
2. **Leg 2:** ยิง azimuth A2 ระยะ D2 จาก P1 → plot ตำแหน่ง section ที่ 2
3. อ่าน back-azimuth และ range จาก section ที่ 2 กลับมา OP = WT data สำหรับ section นั้น

---

### para 2-10 — Accuracy

| การใช้งาน | ความแม่น |
|----------|---------|
| WT azimuth | **±5 mils** |
| WT range | ขึ้นกับ plotting ความละเอียดกริด |
| Mil relation | ±1 mil (vernier) |

---

## ดูเพิ่มเติม / See Also

- [[00-overview|M17 Overview — Description & Components]]
- [[ch-sheaf-aol|Sheaf Corrections & AOL]]
- [[../TC-3-09.81/ch09-fire-mission-processing|TC 3-09.81 Ch.9 Fire Mission Processing]]
- [[../TC-3-09.81/ch06-chart|TC 3-09.81 Ch.6 Firing Chart]]
