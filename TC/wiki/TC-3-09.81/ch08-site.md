# Ch.8 — Site

## คำนิยาม

| คำ | ความหมาย |
|----|---------|
| **VI (Vertical Interval)** | ความต่างระดับ = TGT ALT − UNIT ALT (หน่วย: m, ±nearest 1m) |
| **∠SI (Angle of Site)** | มุมจาก horizontal plane ไปยังเส้นจาก gun ถึง target (mil) |
| **CAS (Complementary Angle of Site)** | การแก้ไขเพิ่มเติมจาก site สำหรับ trajectory curvature |
| **SI (Site)** | = ∠SI + CAS — ค่า site ที่ใช้จริง (nearest 1 mil) |
| **QE (Quadrant Elevation)** | = EL + SI — มุมกระบอกปืนสุดท้าย (nearest 1 mil) |
| **VA (Vertical Angle)** | มุม site สำหรับ observer location |

---

## Section I: Vertical Interval (VI)

```
VI = TGT ALT − UNIT ALT
```

^vi-formula

- บวก (+) = target สูงกว่า gun
- ลบ (−) = target ต่ำกว่า gun
- ปัดเศษ: nearest 1 meter

### การหา Target Altitude ตามประเภท CFF

| ประเภท CFF | วิธีหา TGT ALT |
|-----------|--------------|
| **Grid CFF** | อ่านจาก map ที่ grid coordinate ของ target |
| **Polar Plot** | อ่านจาก map ที่จุดที่คำนวณ polar plot |
| **Shift from Known Point** | KN PT ALT ± VI ที่ observer รายงาน |
| **Observer รายงาน ALT โดยตรง** | ใช้ค่าที่รายงาน |

---

## Section II: Angle of Site (∠SI)

### สูตรมาตรฐาน

```
vertical angle = VI / RG
∠SI (mils) = vertical angle × 1000 × 1.0186
           = (VI / RG_thousands) × 1.0186
```

^angle-si-formula

- RG = chart range (เมตร)
- RG_thousands = RG ÷ 1000
- ปัดเศษ: nearest 0.1 mil
- **1.0186** = ค่าแก้ไขจาก flat-earth assumption (เท่ากับ 1/cos(mean QE) โดยประมาณ)

### เมื่อ |∠SI| > ±100 mils

ใช้ arctan แทน:

```
∠SI = arctan(VI / RG) [แปลงเป็น mils: × 1000/tan(1mil)]
```

ในทางปฏิบัติ: ดู TFT Table F หรือ GST เมื่อ site สูงผิดปกติ

---

## Section III: Complementary Angle of Site (CAS)

### สูตร

```
CAS = |∠SI| × CSF
```

^cas-formula

- **CSF** = Complementary Site Factor
  - บวก (+): จาก Table G Col 12 — เมื่อ ∠SI เป็น +
  - ลบ (−): จาก Table G Col 13 — เมื่อ ∠SI เป็น −
- CAS มี **sign เดียวกับ CSF**
- ปัดเศษ: nearest 0.1 mil

### ตัวอย่าง

| ∠SI | CSF | CAS |
|-----|-----|-----|
| +14.9 | +0.068 | +1.0 |
| −20.0 | −0.085 | −1.7 |

---

## Section IV: Site (SI) และ QE

```
SI = ∠SI + CAS   (nearest 1 mil)
QE = EL + SI      (nearest 1 mil)
```

^si-qe-formula

### ตัวอย่างการคำนวณ Site (Manual)

| ขั้น | การกระทำ | ตัวอย่าง |
|------|---------|--------|
| 1 | คำนวณ VI | VI = TGT 435 − GUN 236 = +199m |
| 2 | คำนวณ ∠SI | 199 / 13.590 × 1.0186 = **+14.9 mil** |
| 3 | อ่าน CSF จาก Table G Col 12 (∠SI บวก) | CSF = +0.068 |
| 4 | คำนวณ CAS | 14.9 × 0.068 = 1.01 ≈ **+1.0 mil** |
| 5 | คำนวณ SI | 14.9 + 1.0 = **+16 mil** |
| 6 | คำนวณ QE | EL + 16 = QE |

---

## Section V: Vertical Angle (VA) สำหรับ Observer

```
VA = (VI_obs / DIST_obs_thousands) × 1.0186
```

- VI_obs = TGT ALT − OBS ALT
- DIST_obs = ระยะจาก observer ถึง target (เมตร)
- ปัดเศษ: nearest 0.1 mil

| ขั้น | Table 8-2 |
|------|----------|
| 1 | หา VI (TGT − OBS) |
| 2 | คำนวณ VA = VI/dist × 1.0186 |

---

## Section VI: Graphical Site Table (GST)

### โครงสร้าง GST

| Scale/ส่วน | ใช้งาน |
|-----------|--------|
| **C scale** (Range) | ใส่ range (เมตร) |
| **D scale** (Log) | ใส่ VI หรือ อ่าน ∠SI |
| **M gauge point (MGP)** | จุดที่ offset จาก MHL ด้วยค่า 1.0186 |
| **TAG scale** | Site-range scale สำหรับ high-angle |
| **TBG scale** | Site-range scale สำหรับ low-angle |
| **Cursor/MHL** | เส้นอ้างอิงหลัก |

### Magic T — การใช้ GST

**หา ∠SI จาก VI และ Range:**
```
1. วาง MHL บน VI บน D scale
2. เลื่อน C scale ไปที่ range ที่ต้องการ
3. อ่าน ∠SI ที่ M gauge point บน D scale
```

**หา SI จาก VI และ Range (พร้อม CAS):**
```
1. วาง M gauge point บน VI บน D scale
2. เลื่อน SI-Range scale (charge) ไปที่ range
3. อ่าน SI ที่ M gauge point บน D scale
```

### ขั้นตอน GST Site (Table 8-4)

| ขั้น | การกระทำ |
|------|---------|
| 1 | วาง MHL บน VI บน D scale |
| 2 | เลื่อน C scale ไปที่ Chart Range |
| 3 | อ่าน ∠SI ที่ M gauge point |
| 4 | เลื่อน SI-Range scale ไปที่ Chart Range |
| 5 | อ่าน SI ที่ M gauge point |
| 6 | QE = EL + SI |

---

## Section VII: High-Angle Site

### หลักการ

- High-angle site มี **sign ตรงข้าม** กับ VI
  - Target สูงกว่า gun (VI +) → SI ลบ (กดปากกระบอก)
  - Target ต่ำกว่า gun (VI −) → SI บวก

### วิธี 10-Mil Site Factor (Table 8-5)

```
ถ้า VI บวก:   10-mil site factor = 10 × (1 + CSF)
ถ้า VI ลบ:    10-mil site factor = 10 × (1 − CSF)
```

**ขั้นตอน**:
1. หา ∠SI จาก VI และ Range (เหมือน low-angle แต่ใช้ sign ตรงข้าม)
2. อ่าน 10-mil site factor จาก high-angle GFT scale หรือคำนวณ
3. SI (high-angle) = (∠SI / 10) × 10-mil site factor
4. เปลี่ยน sign ของ ∠SI ก่อน: ∠SI(HA) = −∠SI(LA)

### วิธี TFT (Table 8-6)

ใช้ Table F → Col 12 ของ high-angle charge → คำนวณ site ด้วย CSF จาก high-angle Table G

---

## Section VIII: ตาราง Quick Reference

### Table 8-1: Manual Site

| ขั้น | รายการ | สูตร/Entry |
|------|--------|----------|
| 1 | VI | TGT ALT − UNIT ALT |
| 2 | ∠SI | VI / (RG/1000) × 1.0186 |
| 3 | CSF | Table G Col 12(+) หรือ 13(−) ที่ Chart Range |
| 4 | CAS | \|∠SI\| × CSF (same sign as CSF) |
| 5 | SI | ∠SI + CAS (nearest 1 mil) |
| 6 | QE | EL + SI |

^manual-site-steps

### Table 8-3: ∠SI และ VA ด้วย GST

| ขั้น | ∠SI | VA |
|------|-----|----|
| 1 | MHL บน VI (D scale) | MHL บน VI_obs (D scale) |
| 2 | C scale ไปที่ RG | C scale ไปที่ DIST_obs |
| 3 | อ่าน ∠SI ที่ MGP | อ่าน VA ที่ MGP |

---

## Section IX: Average Site

**Average Site** = pre-computed site values per color-coded zone บนแผนที่ — ช่วยประหยัดเวลาในการประมวลผล mission

### วิธีสร้าง Average Site Map (VCO)

1. Plot contour intervals บนแผนที่ → color-code เป็น zone ตาม altitude
2. คำนวณ site สำหรับแต่ละ zone โดยใช้:
   - Mean altitude ของ zone
   - Range จากกลาง zone ถึง gun
   - Charge ที่ใช้บ่อยที่สุด
3. บันทึก **SITE + value** และ **ALT value** ใน zone นั้น

### ตัวอย่าง (Figure 8-8)

| Zone | ALT | SITE |
|------|-----|------|
| High hill | 801 | +9 |
| Ridge | 780 | +8 |
| Valley flat | 720 | +6 |
| Low area | 700 | +5 |

### การใช้งาน

- เมื่อ target ตกใน zone: VCO อ่านและประกาศ site ทันที
- **ข้อจำกัด**: ไม่เหมาะสำหรับภูมิประเทศขรุขระหรือสถานการณ์เคลื่อนที่เร็ว
- Site อาจ refine เพิ่มด้วยการคำนวณ site ต่อ range ภายใน zone เดียวกัน

---

## ความสัมพันธ์กับโปรแกรม FDC

- **VI** ต้องคำนวณจาก altitude ใน FiringUnit และ target record
- **CSF** ต้อง interpolate จาก Table G (Col 12/13) ตาม chart range
- **CAS** = |∠SI| × CSF — ต้องรักษา sign ของ CSF
- **High-angle** ต้อง negate ∠SI ก่อนรวม CAS
- GST simulation ต้องการ SI-Range scale per charge (ดึงจาก TFT database)
- เมื่อ |∠SI| > 100 mil: fallback ไป arctan computation

---

## ดูเพิ่มเติม

- [[ch03-ballistics|Ch.3 Ballistics (QE = EL + Site)]]
- [[ch06-chart|Ch.6 Firing Chart (Chart Range)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (Table G CSF, GST)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (Site in computation)]]
- [[ch10-registration|Ch.10 Registration (True Adj EL, CAS effect)]]
