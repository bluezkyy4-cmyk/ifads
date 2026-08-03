# Ch.7 — Firing Tables

## Section I: Tabular Firing Table (TFT)

### Standard Conditions (Figure 7-1)

| หมวด | เงื่อนไขมาตรฐาน |
|------|--------------|
| **WEATHER** | Air Temperature 100% (ICAO) |
|  | Air Density 100% (ICAO) |
|  | No Wind |
| **POSITION** | Gun, Target, MDP ที่ความสูงเดียวกัน |
|  | Accurate Range |
|  | No Rotation of the Earth |
| **MATERIAL** | Standard Weapon, Projectile, Fuze |
|  | Propellant Temperature 70°F |
|  | Level Trunnions + Precision Settings |
|  | Firing Table Muzzle Velocity |
|  | No Drift |

ทุก correction ใน [[ch08-site|Ch.8 Site]], [[ch11-meteorological-techniques|Ch.11 Met]], [[ch10-registration|Ch.10 Registration]] คือการปรับจาก **standard → actual conditions**

---

## Cover Information ของ TFT

| ส่วน | เนื้อหา |
|------|--------|
| **Table of Contents** | โครงสร้าง TFT |
| **Symbols & Abbreviations** | เช่น AD=Air Density, AT=Air Temp, CAS=Complementary Angle of Site, CW=Cross Wind, D=Decrease/Deflection |
| **General Information** | อธิบาย standard weapon + ammunition; อธิบาย weapon อื่นที่ใช้ได้โดยปรับแก้ MV หรือ projectile weight |
| **Interchangeability of Ammunition** | NATO ammo combinations — shaded = combat only |
| **Weapon Characteristics** | Max/Min elevation, traverse, handwheel change per turn |
| **Projectile-Fuze Combinations** | Fuze types per projectile + weight (squares) |
| **Equivalent Full Service Rounds** | EFC table — fatigue/erosion per charge |

### Weapon Characteristics (FT-155-AM-3 ตัวอย่าง)

| Howitzer | M109A1 | M198 | M109A5/A6 | M777/A1/A2 |
|---------|--------|------|-----------|------------|
| Cannon | M185 | M199 | M284 | M776 |
| Max Elevation (mils) | 1300 | 1275 | 1344 | 1275 |
| Min Elevation (mils) | -36 | -75 | -38 | -43 |
| Traverse | 6400 | L400/R400 | 6400 | L400/R400 |

---

## Section II: TFT Part 1 — Tables A ถึง K

### Table A: Met Line Number (Concurrent Met)
**Entry**: Adjusted QE → **Extract**: Line Number ของ Ballistic Met Message  
ใช้เลือก line number สำหรับ concurrent met solution

| Adj QE (mils) | Line Number |
|--------------|-------------|
| 0.0 – 68.9 | 0 |
| 69.0 – 137.3 | 1 |
| 137.4 – 213.0 | 2 |
| ... | ... |
| 1068.1 – 1260.0 | 11 |

**หมายเหตุ**: Table A แม่นยำกว่า Table B สำหรับ [[ch11-meteorological-techniques|concurrent met]]

---

### Table B: Complementary Range + Met Line (Concurrent/Subsequent Met)
**Entry**: Chart Range (nearest 100m) + Height of Target Above/Below Gun (VI, nearest 100m)  
**Extract**: Complementary Range (meters) = range correction สำหรับ CAS  
ใช้รวม: **Entry Range = Chart Range + Complementary Range** เพื่อเข้า Table F  
Also extracts **Line Number** สำหรับ subsequent met

---

### Table C: Wind Components (ทุก charge/weapon)
**Entry**: Chart Direction of Wind = มุมจาก direction of fire → direction of wind  
**Extract**: Cross Wind (knots) + Range Wind (knots) ต่อ **1-knot wind**

| Chart Dir of Wind | Cross Wind | Range Wind |
|------------------|-----------|-----------|
| 0 (tailwind) | 0 | T1.00 |
| 1600 (crosswind R) | R1.00 | 0 |
| 3200 (headwind) | 0 | H1.00 |
| 4800 (crosswind L) | L1.00 | 0 |

**หมายเหตุ**: ค่าใน Table C เหมือนกันทุก charge

---

### Table D: Temperature & Density Corrections
**Entry**: DH (height of unit above/below MDP, hundreds of meters) + Tens of meters  
**Extract**: DT (Temperature correction %) + DD (Density correction %)  
ปรับค่าจาก altitude ของ MDP ให้เหมือนวัดจาก unit altitude

---

### Table E: Propellant Temperature Effect on MV
**Entry**: Propellant Temperature (°F หรือ °C)  
**Extract**: Effect on MV (m/s) — change จาก standard 70°F

| Temp (°F) | Effect (m/s) |
|-----------|-------------|
| -40 | -17.1 |
| 0 | -10.7 |
| 50 | 3.2 |
| 70 | 0.0 (standard) |
| 100 | +5.6 |
| 130 | +12.4 |

---

### Table F: Basic Firing Data + Correction Factors (19 Columns)
**Entry**: Chart Range (nearest 10m for Col 1-8; nearest 100m for Col 9-19)

**Columns 1-8: Basic Data**

| Col | ข้อมูล | หน่วย | Entry |
|-----|--------|------|-------|
| 1 | Range | m | — |
| 2 | **Elevation** | mil | Range → nearest 10m |
| 3 | **Fuze Setting** (graze burst, M582/M767/ET) | sec (0.1) | Elevation → nearest mil |
| 4 | **ΔFS per 10m decrease in HOB** | sec (0.01) | Fuze Setting |
| 5 | **ΔRange per 1-mil change in Elevation** (DR) | m | Elevation |
| 6 | **Fork** | mil | Range/Elevation |
| 7 | **TOF** (also VT fuze setting M728/M732A2) | sec | Elevation |
| 8 | **Drift** (to left) | mil | Elevation |

^table-f-cols-1-8

**Columns 9-19: Correction Factors (Range corrections)**

| Col | ข้อมูล |
|-----|--------|
| 9 | Azimuth corr for 1-knot **cross wind** (mil) |
| 10 | Range corr per 1 m/s MV **decrease** (m) |
| 11 | Range corr per 1 m/s MV **increase** (m) |
| 12 | Range corr for 1-knot **head wind** (m) |
| 13 | Range corr for 1-knot **tail wind** (m) |
| 14 | Range corr per 1% **air temp decrease** (m) |
| 15 | Range corr per 1% **air temp increase** (m) |
| 16 | Range corr per 1% **air density decrease** (m) |
| 17 | Range corr per 1% **air density increase** (m) |
| 18 | Range corr per 1 sq **projectile wt decrease** (m) |
| 19 | Range corr per 1 sq **projectile wt increase** (m) |

^table-f-cols-9-19

**กฎการอ่าน Table F**:
- Elevation = f(Range) → Col 1 → Col 2
- Fuze Setting = f(Elevation) → Col 2 → Col 3
- ΔFS per 10m HOB = f(Fuze Setting) → Col 3 → Col 4
- DR = f(Elevation) → Col 2 → Col 5
- Fork, TOF, Drift = f(Elevation) → Col 2 → Col 6,7,8

---

### Table G: Supplementary Data
**Entry**: Range (nearest 10m) → **Extract**: (13 columns)

| Col | ข้อมูล |
|-----|--------|
| 3 | **PE_R** — Probable Error in Range (m) |
| 4 | **PE_D** — Probable Error in Deflection (m) |
| 5 | PE_HB — Probable Error in Height of Burst (m) |
| 6 | PE_TB — Probable Error in Time to Burst (sec) |
| 7 | PE_RB — Probable Error in Range to Burst (m) |
| 8 | **Angle of Fall** (mil) |
| 9 | Cotangent of Angle of Fall |
| 10 | Terminal Velocity (m/s) |
| 11 | Maximum Ordinate (m) — ความสูงสูงสุดของวิถี |
| 12 | Complementary Site Factor — +1 mil angle of site |
| 13 | Complementary Site Factor — -1 mil angle of site |

^table-g-columns

---

### Table H: Earth Rotation Correction to Range
**Entry**: Range (nearest 500m) + Azimuth to target (nearest listed value)  
**Extract**: Range correction (m) for 0° latitude  
**Adjustment**: Multiply by latitude factor (10°=0.98, 20°=0.94, 30°=0.87, 40°=0.77, 50°=0.64, 60°=0.50, 70°=0.34)

---

### Table I: Earth Rotation Correction to Azimuth (Deflection)
**Entry**: Range (nearest 500m) + Azimuth to target  
**Extract**: Deflection correction (mils R or L) ต่อ latitude  
แยก table ต่อทุก 10° latitude (0°-70°)

---

### Table J: Fuze Correction Factors
**Entry**: Fuze Setting (nearest whole increment)  
**Extract**: Corrections to FS for nonstandard conditions:

| Col | ข้อมูล |
|-----|--------|
| 2,3 | FS corr per 1 m/s MV decrease/increase |
| 4,5 | FS corr for 1-knot head/tail wind |
| 6,7 | FS corr per 1% air density decrease/increase |
| 8,9 | FS corr per 1% air temp decrease/increase |
| 10,11 | FS corr per 1 sq projectile wt decrease/increase |

---

### Table K: M564 Fuze Correction
**ใช้เมื่อ**: ยิง fuze M564 แต่ TFT ใช้ M582 เป็น baseline  
**Extract**: Correction เพิ่มเข้า M582 FS เพื่อให้ได้ M564 FS

---

## Section III: Charge Selection Table

**Charge Selection Table** ช่วย FDO เลือก charge ที่มี **PE_R ต่ำสุด** สำหรับ range นั้น

| Range (m) | Lowest PE_R Charge |
|-----------|------------------|
| 0–2000 | 1L–2L |
| 3000–5000 | 2L–3H |
| 6000–10000 | 4H M232A1 |
| 11000+ | 4H M232A1 |

**กฎ**: ดูชาร์ตที่ highlight (shaded) ในตาราง — แต่ตัวเลือกอาจเปลี่ยนตามสถานการณ์ (trajectory, safety, availability)

---

## Section IV: Conversion Factors

```
Percent of Standard Temperature = 100 − 0.1928 × (Air Temperature°F − 59°F)
```

| จาก | คูณด้วย | ได้ |
|-----|--------|-----|
| yards | 0.9144 | meters |
| mph | 0.8690 | knots |
| degrees | 17.7778 | mils |
| minutes | 0.2963 | mils |
| meters | 1.0936 | yards |
| knots | 1.1508 | mph |
| mils | 0.05625 | degrees |
| mils | 3.375 | minutes |

---

## Section V: Illuminating Projectiles

| Howitzer | ILLUM Projectile | Fuze |
|---------|-----------------|------|
| 105mm | M314A3 | Mechanical Time |
| 155mm | M458 series | Mechanical or ET Time |
| 155mm | M1066 (IR) | — |

- Part 2 ของ TFT 155-AM-2/3 ใช้สำหรับ **M485 series เท่านั้น**
- FDO เลือก lowest practical charge เพื่อป้องกัน parachute malfunction

---

## Section VI: Graphical Firing Table (GFT)

**GFT** = เครื่องมือคำนวณ firing data แบบกราฟิก (ใช้แทน TFT เมื่อต้องการความเร็ว)

| ส่วน | คำอธิบาย |
|------|---------|
| **Manufacturer's Hairline (MHL)** | เส้นบนกระจก GFT — วางทับตำแหน่งอ้างอิง |
| **Range Scale (C scale)** | อ่าน range — หน่วยเมตร |
| **Elevation Scale** | อ่าน elevation — หน่วย mil |
| **TOF Scale** | อ่าน time of flight |
| **Drift Scale** | อ่าน drift |

**การใช้ GFT (basic)**:
1. วาง MHL เหนือ chart range บน range scale
2. อ่าน Elevation, TOF, Drift ที่ MHL

---

## Section VII: Graphical Site Table (GST)

**GST** = ใช้คำนวณ Site, VI, HOB

| Scale | ใช้ |
|-------|-----|
| **C scale** (range) | วาง MHL เหนือ range/fuze setting |
| **D scale** | อ่าน site (M gauge point) หรือ VI |
| **M gauge point** | จุดอ้างอิง — วางที่ VI หรือ ∠SI |

**สูตร Site จาก GST**:
```
วาง M ที่ VI บน D scale
เลื่อน MHL ไป site-range scale (charge) ที่ range นั้น
อ่าน Site ที่ M บน D scale
```

---

## ความสัมพันธ์กับโปรแกรม FDC

- TFT data ต้องถูก **digitize** ลงใน database ต่อ charge/weapon system
- Columns สำคัญที่ต้องมีในโปรแกรม: Elevation, Range, Fork, TOF, Drift, PE_R, PE_D, CAS, Fuze Setting (Col 14)
- Corrections (Col 10-13) ใช้ใน **Met Correction** computation (Ch.8)
- GST simulation ต้องการ site-range function ต่อ charge
- โปรแกรมควร interpolate ระหว่างแถว TFT (linear interpolation ด้วย range เป็น basis)

---

## ดูเพิ่มเติม

- [[ch03-ballistics|Ch.3 Ballistics (Standard Conditions)]]
- [[ch04-mv-management|Ch.4 MV Management (EFC, MVV)]]
- [[ch08-site|Ch.8 Site (CAS, Table G)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch10-registration|Ch.10 Registration (GFT Setting)]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques (Table C/D/E/F)]]
- [[ch16-ammunition|Ch.16 Ammunition (Projectile-Fuze Combinations)]]
