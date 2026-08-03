# Sheaf Corrections & AOL — การแปลง Observer Correction เป็น Gun Deflection

> **Source:** TM 9-1220-223-14 para 2-9c; TC 3-09.81 Ch.15; FM 6-40 Ch.1 & Ch.4  
> **Sections:** AOL Geometry · M17 Mil Relation · Sheaf Types · Worked Examples

---

## ส่วนที่ 1: AOL คืออะไร ^aol-definition

**AOL (Azimuth Of Lay / Axis Of Line of fire)** = ทิศที่ปืนหันไปเมื่อตั้ง deflection  

เมื่อ FDC set deflection ให้ปืนแล้ว ปืนหันไปทาง AOL ความหมายของ "ซ้าย/ขวา" จึงขึ้นกับว่าใคร reference:

| ผู้ reference | "ซ้าย" หมายถึง |
|-------------|--------------|
| **Observer (OT line)** | ซ้ายของ OT line (เส้นสายตา Observer → Target) |
| **ปืน (GT line)** | ซ้ายของ GT line (เส้น Gun → Target) |

> **ปัญหา:** Observer รายงานใน OT reference; ปืนต้องแก้ใน GT reference  
> M17 แก้ปัญหานี้แบบ graphical โดยไม่ต้องคำนวณ trigonometry

---

## ส่วนที่ 2: เรขาคณิตของ Correction ^aol-geometry

```
                     T (target)
                    /|
                   / |
              R_OT/  | lateral (perpendicular to OT)
                 /   |
                /θ   |
               O-----+
              (OP)

          G (gun position)
           \
            \ R_GT
             \
              T (target)
```

**Observer รายงาน "LEFT 30m"** หมายถึง:
- กระสุนตกห่างจาก T ไป **30m ทางซ้ายของ OT line** (perpendicular to OT)
- ต้องการแก้ไขให้กระสุนไปทาง **RIGHT 30m on OT reference**

**FDC ต้องแปลง** → deflection change บน gun (mils ใน GT reference):

```
ΔDF (mils) = (lateral_meters_at_OT / R_GT) × 1000
```

หรือ equivalent:
```
ΔDF (mils) = deviation_in_mils_at_OT × (R_OT / R_GT)
           = deviation_mils × (r/R)
```

โดย:
- `r` = OT range (Observer-to-Target)
- `R` = GT range (Gun-to-Target)
- `r/R` = Angle T correction factor

### กรณีพิเศษ: Small T (T < 30 mils)

เมื่อ Angle T < 30 mils → OT line ≈ GT line → `r/R ≈ 1`  
→ **ΔDF ≈ deviation_mils** โดยตรง (ไม่ต้องคูณ r/R)  
→ M17 ใช้ exaggeration 10:1 เพื่อความแม่น (ดู [[ch02-operation#mil-relation-m17|para 2-9c]])

---

## ส่วนที่ 3: M17 แปลง Correction อย่างไร ^m17-correction-method

### เมื่อ Observer รายงานเป็น **mils** (FDC ที่ OP ด้วย M17)

```
1. ตรวจ Angle T:
   T < 30 mils → Small T method
   T ≥ 30 mils → Large T method

Small T:
2. หมุน disk = observed_mils × 10
3. ที่ R_OT บน index line → วัด offset perpendicular = lateral meters
4. Correction = ตรงข้ามทิศที่ burst ตก
```

### เมื่อ Observer รายงานเป็น **meters** (FDC ที่ FDC ด้วย M17)

```
1. Set disk ที่ 0 (centerline = index line)
2. หา R_GT บน index line
3. วัด correction_meters perpendicular จาก index line
   (วัดไปทาง opposite ของ burst — burst ซ้าย → วัดซ้าย)
4. หมุน centerline ให้ผ่านจุดนั้น
5. อ่าน mils ที่ index mark = ΔDF

ΔDF นี้ apply ตรงให้ปืน (base piece)
```

---

## ส่วนที่ 4: Sheaf Types และการแปลง Correction ^sheaf-types

### 4A — Parallel Sheaf (กรวยขนาน — default)

```
ปืนทุกกระบอก deflection เท่ากัน → กระสุนตกขนานกัน
ระยะห่าง burst = ระยะห่างระหว่างปืน (interval ปืน)
```

**Observer correction:** ใช้ ΔDF ปกติ  
**ΔDF apply:** ทุกปืนเปลี่ยนเท่ากัน

---

### 4B — Converged Sheaf (กรวยปิด) ^converged-sheaf

```
ทุกปืนยิงไปที่จุดเดียวกัน (single point)
แต่ละปืนมี deflection ต่างกัน
```

**คำนวณ initial ΔDF ต่อปืน:**
```
ΔDF_per_gun = round( (lateral_offset_of_gun_from_base / chart_range) × 1000 )
```

โดย `lateral_offset` = ระยะห่างของปืนนั้นจาก base piece (วัด perpendicular ต่อ GT line)  
ปืน **ซ้าย** base piece → `offset` เป็น + → ΔDF = **Right** (เพื่อหักเข้าหากัน)  
ปืน **ขวา** base piece → `offset` เป็น - → ΔDF = **Left**

**M17 ใช้หา initial DF:**
1. Plot base piece ที่ pivot
2. Plot ตำแหน่งปืนแต่ละกระบอกตาม lateral offset จริง
3. Plot T (target) = จุดเดียวกันทุกปืน
4. อ่าน azimuth WT ของแต่ละปืน → convert เป็น deflection

**Observer correction ระหว่าง adjust:**
- Observer ส่ง correction สำหรับ base piece
- FDC แปลง meters → mils ผ่าน M17
- **ΔDF apply เท่ากันทุกปืน** (เลื่อน sheaf ทั้งหมดพร้อมกัน โดยไม่เปลี่ยน relative offset ระหว่างปืน)

---

### 4C — Open Sheaf (กรวยเปิด) ^open-sheaf

```
ปืนแต่ละกระบอก burst ห่างกัน = EBW (Effective Burst Width)
ครอบคลุม front ของเป้าหมาย
```

**EBW มาตรฐาน:**
| ปืน | EBW |
|-----|-----|
| 155mm | 50 m |
| 105mm | 35 m |

**คำนวณ ΔDF ต่อปืน:**
```
ΔDF_per_gun = round( (EBW / chart_range) × 1000 )
```

**M17:**
1. Set disk = 0
2. ที่ chart_range บน index line → วัด EBW perpendicular
3. หมุน centerline → อ่าน mils = ΔDF per gun
4. ปืน 1, 2, 3, … รับ deflection เพิ่ม/ลด ทีละ ΔDF จาก base piece

**Observer correction:** เหมือน parallel sheaf — apply เท่ากันทุกปืน

---

### 4D — Special Sheaf / Linear Target (กรวยพิเศษ / เป้าหมายเป็นแนว) ^special-sheaf

```
Orient sheaf ตาม axis ของเป้าหมาย (ไม่ใช่ perpendicular กับ GT line)
กระสุนตกเป็นเส้นตรงตาม target axis
```

**ขั้นตอน:**
1. หา **target azimuth** (ทิศของแนวเป้าหมาย) จาก observer หรือแผนที่
2. Plot T_near (ปลายใกล้) และ T_far (ปลายไกล) ของเป้าบน M17
3. หมุน disk ให้ T_near และ T_far อยู่บน vertical line เดียวกัน → อ่าน target line azimuth
4. กำหนด **range interval** ระหว่างปืน:
   ```
   Range_interval = target_length / (n_guns - 1)
   ```
5. ปืนแต่ละกระบอกได้ deflection เหมือนกัน (ยิง azimuth เดียวกัน = target azimuth)  
   แต่ **range ต่างกัน** (เพิ่มทีละ range_interval)

> **ข้อแตกต่างจาก sheaf ชนิดอื่น:** ปรับ **range** (QE) ต่างกัน ไม่ใช่ deflection

---

## ส่วนที่ 5: ทิศทาง ซ้าย/ขวา/หน้า/หลัง ในบริบท AOL ^direction-in-aol

### คำถามหลัก: "ห่าง 30m" ห่างอย่างไร?

เมื่อ FDC set deflection (AOL) แล้ว:

```
           N
           |
    AOL →  ↑  (ทิศที่ปืนหัน)
           |
    ซ้าย   |   ขวา
    ←------+------→   (perpendicular to AOL)
           |
           ↓  (หลัง)
```

**Observer ที่ OP เห็น:**
- ซ้าย/ขวา = **perpendicular to OT line** (ไม่ใช่ AOL โดยตรง)
- หน้า/Add = **ตาม OT line** (ไกลขึ้น)
- หลัง/Drop = **ตาม OT line** (ใกล้ลง)

**ปืนต้อง:**
- ซ้าย/ขวา (OT reference) → แปลงเป็น **ΔDF mils** ผ่าน M17
- Add/Drop → แปลงเป็น **ΔQE mils** หรือ **ΔRG meters** ผ่าน Firing Table / computer

### สรุป: 30m คือ 30m ในทิศอะไร?

| Observer บอก | ความหมาย | M17 แปลงเป็น |
|-------------|----------|-------------|
| **LEFT 30m** | กระสุนตกซ้ายของ T 30m (⊥ OT) | ΔDF = +Right (mils) ≈ (30/R_GT)×1000 |
| **RIGHT 30m** | กระสุนตกขวาของ T 30m (⊥ OT) | ΔDF = +Left (mils) |
| **ADD 30m** | กระสุนตกสั้น 30m (ตาม OT) | ΔRG = +30m (เพิ่ม range) |
| **DROP 30m** | กระสุนตกไกล 30m (ตาม OT) | ΔRG = −30m |

> **สำคัญ:** "30m" ที่ observer รายงานวัดใน OT reference เสมอ  
> FDC แปลงผ่าน M17 (lateral) หรือ Firing Table (range) ก่อน apply ให้ปืน

---

## ตัวอย่างรวม: Observer Correction ผ่าน M17 ^worked-example

**Situation:**
- Base piece → Target = 2,800m; Deflection = 2850
- Angle T = 18 mils (Small T)
- Observer: "RIGHT 40m"

**Solution:**

```
Step 1 — ตรวจ T: 18 mils < 30 mils → Small T method

Step 2 — M17:
  Set disk = 0
  ที่ 2,800m บน index line
  วัด 40m (8 กริดเล็ก × 5m? หรือ scale ที่ใช้) ไปทาง LEFT ของ index line
    (Observer บอก RIGHT → burst ตกซ้าย → ต้องแก้ขวา → วัดซ้าย)
  หมุน centerline ผ่านจุดนั้น
  อ่านที่ index mark = 14 mils

Step 3 — Apply:
  Observer บอก RIGHT → ปืนต้องยิงไปทาง RIGHT มากขึ้น
  Deflection ลดลง (Right = ลด deflection ใน U.S. convention)
  New DF = 2850 − 14 = 2836 → round = 2835

ΔDF ตรวจสอบ = (40 / 2800) × 1000 = 14.3 ≈ 14 mils ✓
```

---

## ดูเพิ่มเติม / See Also

- [[ch02-operation|Ch.2 M17 Operations — Mil Relation detail]]
- [[00-overview|M17 Overview]]
- [[../TC-3-09.81/ch15-techniques-of-fire|TC 3-09.81 Ch.15 Sheaf, TOT, SEAD, FPF]]
- [[../TC-3-09.81/ch18-special-correction|TC 3-09.81 Ch.18 Special Correction — Converge Correction]]
- [[../TC-3-09.81/ch09-fire-mission-processing|TC 3-09.81 Ch.9 Fire Mission Processing]]
- [[../FM 6-40/ch01-firing-battery|FM 6-40 Ch.1 Firing Battery — Sheaf Commands]]
- [[../FM 6-40/ch04-conduct-of-fire|FM 6-40 Ch.4 Conduct of Fire — Lateral/Combined (d,s,c formulas)]]
