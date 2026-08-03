# Ch.6 — Firing Charts

## Section I: คำศัพท์ทิศทาง

### Direction (ทิศทาง)

| คำ | ความหมาย |
|----|---------|
| **Direction** | ทิศทาง — วัดตามเข็มนาฬิกาจาก North (0–6399 mils) |
| **Azimuth** | ทิศทางจากจุดใดจุดหนึ่งไปยังจุดอ้างอิง — วัด clockwise จาก North |
| **Deflection** | ทิศทางที่ตั้งบน howitzer sight — วัด counterclockwise จาก Azimuth of Lay |
| **Mils** | หน่วยวัดทิศทาง — 1/6400 ของวงกลม (360° = 6400 mils) |
| **Degrees** | 1 degree = 17.78 mils |

### Cardinal Directions (มิล)

| ทิศ | Mils |
|-----|------|
| North | 0 / 6400 |
| East | 1600 |
| South | 3200 |
| West | 4800 |

### กฎ LARS และ RALS

| กฎ | ใช้กับ | สูตร |
|----|-------|------|
| **LARS** | **Deflection** | **L**eft **A**dd, **R**ight **S**ubtract — ขยับ MPI ซ้าย = เพิ่ม deflection |
| **RALS** | **Azimuth** | **R**ight **A**dd, **L**eft **S**ubtract — เพิ่ม azimuth = เลี้ยวขวา |

**Common Deflection** = 3200 mils (standard initial setting)

^lars-rals

---

## Section II: เส้น OTL และ GTL

| เส้น | ความหมาย |
|------|---------|
| **OTL** (Observer-Target Line) | เส้นจาก Observer ไปยัง Target |
| **GTL** (Gun-Target Line) | เส้นจาก Gun Position ไปยัง Target |
| **Angle T** | มุมภายในที่ Target ระหว่าง OTL กับ GTL — ส่งใน [[ch05-fire-mission-messages\|MTO]] ถ้า ≥500 mils |

### Angle T

```
Angle T = AzimuthFromGun − AzimuthFromObserver
          (ปรับ ±3200 ถ้าจำเป็น)
```

^angle-t-formula

- **Angle T < 500 mils**: ปรับแก้ deflection ตาม observer ได้ปกติ
- **Angle T ≥ 500 mils**: ต้องประกาศ `ANGLE T xxx` ใน MTO (nearest 100 mils) — lateral correction มีผลต่อ range ด้วย

^angle-t-threshold

---

## Section III: ชนิดของ Firing Charts

| ชนิด | เงื่อนไข | ความแม่นยำ |
|------|---------|-----------|
| **Surveyed** | GP + target บน common survey control | สูงสุด — ใช้ปกติ |
| **Observed** | GP หรือ target ไม่มี survey — ใช้ registration | รองลงมา |
| **Emergency** | ไม่มีทั้ง survey และ registration | ต่ำสุด — ใช้ในสถานการณ์ฉุกเฉิน |

---

## Section IV: Surveyed Firing Chart

### อุปกรณ์การ plot

| อุปกรณ์ | ใช้งาน |
|---------|-------|
| **Plotting Pins** | ยึดกระดาษ overlay บนแผนที่ |
| **Plotting Scale** | วัดระยะ 1:25,000 (1cm = 250m) |
| **RDP (Range-Deflection Protractor)** | วัด chart range + chart deflection จากจุด GP |
| **Target Grid (DA Form 4176)** | กระดาษตารางสำหรับ plot target |

### การเลือก Lower-Left Hand Corner (LLHC) — Table 6-1

| เงื่อนไข | การกระทำ |
|---------|---------|
| ทราบ AHD (Azimuth of Howitzer Direction) | เลือก LLHC ตาม Table 6-1 ให้ GP อยู่บนแผนที่ถูกต้อง |
| LLHC ต้องใช้ good map coverage | เลือก Grid square ที่ครอบคลุม GP + target area |

### การเตรียม Firing Chart — Table 6-2

| ขั้น | การกระทำ |
|------|---------|
| 1 | วาด Grid lines ทุก 1,000m (MGRS) |
| 2 | Plot GP จาก survey coordinates |
| 3 | Orient chart โดยวาด GTL จาก GP ไปทิศ AHD |
| 4 | ติด RDP ที่ GP ให้ baseline ตรงกับ GTL |
| 5 | Plot target ด้วย Four-Step Method |
| 6 | วัด chart range + chart deflection ด้วย RDP |

### Four-Step Plotting Method — Table 6-3 (ความแม่นยำ 10m)

| ขั้น | การกระทำ |
|------|---------|
| 1 | หา Grid square ที่ target อยู่ (4-digit grid) |
| 2 | วัด Easting ด้วย plotting scale — decimal ของ km |
| 3 | วัด Northing ด้วย plotting scale — decimal ของ km |
| 4 | Plot จุด target ด้วย pin |

**ความแม่นยำ**: ±10 เมตร บน 1:25,000 map

### Tick Marks (3-5-7 Method)

Tick marks ใช้ตรวจสอบว่า plot ถูกต้อง:

```
รูปแบบ Tick Mark:
      |
   -------  (160m cross)
      |
```

- **3 km**: tick mark แรก
- **5 km**: tick mark ที่สอง
- **7 km**: tick mark ที่สาม
- แต่ละ tick = 160m × 160m cross pattern
- ใช้ตรวจสอบระยะห่าง GP-Target บนชาร์ต

---

## Section V: Indexes บน Firing Chart

### North Index — Table 6-5 (ช่วย Shift from Known Point)

| ขั้น | การกระทำ |
|------|---------|
| 1 | ใส่ pin กลาง Target Grid → วาง pin ที่ Known Point |
| 2 | หมุน Target Grid ให้ grid lines ขนานกับชาร์ต (arrow ชี้ North) |
| 3 | ใส่ pin ที่ขีด azimuth 0 → นี่คือ **temporary north index** |
| 4 | ถอด Target Grid → ใส่ pin กลับที่ Known Point |
| 5 | วาง RDP vertex ที่ Known Point ให้ arm ตรงกับ pin north index |
| 6 | ถอด north index pin |
| 7 | ลาก line ด้วย 6H pencil จาก range 2050 ถึง 3300 ผ่าน pinhole |
| 8 | label ว่า **"N"** เหนือปลาย line |

### Azimuth Index — Table 6-6 (ช่วย Polar Plot)

**CLUE Memory Aid** — อ่าน 4 หลักของ deflection/azimuth:
- **C** = Chart index/pin → หลักแรก (thousands)
- **L** = Label บน RDP arc → หลักที่สอง
- **U** = Unit graduation → หลักที่สาม
- **E** = Estimate (visual) → หลักที่สี่

| ขั้น | การกระทำ |
|------|---------|
| 1 | วาง pin ที่ Observer location |
| 2 | วาง RDP vertex ที่ pin |
| 3 | Orient RDP arm ขนานกับ grid line ที่ใกล้ที่สุด |
| 4 | วาง pin ที่ arc ตรงกับ last 3 digits ของ azimuth ที่ arm ชี้ → **temporary index** |
| 5 | ถอด pin ตาม arm |
| 6 | วาง RDP arm ชิด temporary index pin |
| 7 | ถอด pin |
| 8 | ลาก line 6H pencil จาก range 8500 ถึง 9500 ผ่าน pinhole |
| 9 | เลื่อน RDP ออก |
| 10 | Label index ด้วยสีตาม unit + `AZ 0`, `AZ 1000`, ... |
| 11 | ทำซ้ำสำหรับทุก Observer location |

**หมายเหตุ**: Deflections = red label, Azimuths = blue label บน RDP

### Deflection Index — Table 6-7 (ช่วยอ่าน Deflection ไปเป้า)

| ขั้น | การกระทำ |
|------|---------|
| 1-4 | วาง RDP ที่ Base Piece, orient arm ขนานกับ grid line ใกล้ azimuth of lay |
| 5 | วาง **temporary index pin** ที่ arc ตรงกับ 3 หลักท้ายของ azimuth of lay |
| 6 | หมุน RDP จนอ่าน 3 หลักท้ายของ azimuth of lay ตรงกับ temporary pin |
| 7 | ถอด pin ตาม arm |
| 8 | ถอด temporary azimuth index pin → วาง pin ที่ red **2** (common deflection = 3200) |
| 9 | วาง RDP arm ชิด temporary deflection index |
| 10 | ถอด pin |
| 11 | ลาก line 6H จาก range 8500 ถึง 9500 → **primary deflection index** |
| 12 | เลื่อน RDP ออก |
| 13 | ลาก arrowhead 1/8 นิ้ว เหนือ pinhole ชี้ไปทาง Base Piece |
| 14 | Label: unit designation (ซ้าย), หลักแรกของ deflection (ขวา) — ใช้สีตาม unit |

**Supplementary deflection indexes**: สร้างทุก 1,000 mils ซ้าย/ขวาจาก primary; ใช้ LARS (left add, right subtract)

---

## Section VI: วิธี Plot Target (3 วิธี)

### วิธีที่ 1: Grid Coordinate Method (Table 6-8 = Four-Step)
*(เหมือน Four-Step Plotting Method ใน Section IV)*

### วิธีที่ 2: Polar Plot Method (Table 6-9)

| ขั้น | การกระทำ |
|------|---------|
| 1 | วาง pin ที่ Observer location |
| 2 | วาง RDP vertex ที่ pin |
| 3 | Orient RDP ตาม azimuth ที่ observer ประกาศ (ใช้ azimuth index ของ observer นั้น) |
| 4 | วาง pin ตาม arm ที่ระยะ (distance) ที่ observer ระบุ → จุดนี้คือ target |

### วิธีที่ 3: Shift from Known Point (Table 6-10)

| ขั้น | การกระทำ |
|------|---------|
| 1 | ใส่ pin กลาง Target Grid |
| 2 | วาง pin ที่ Known Point ที่ observer ระบุ shift มาจาก |
| 3 | Orient Target Grid ให้ขนานกับ grid lines (หรือ 0 ตรง north index ถ้ามี) |
| 4 | วาง temporary north index pin ที่ outer scale ตรง 0 |
| 5 | หมุน Target Grid จนทิศทาง (direction) ที่ประกาศอยู่ที่ north index |
| 6 | Plot left/right shift ตาม square (1 sq = 100m, interpolate ถึง 10m) |
| 7 | Plot add/drop correction — **reorient Target Grid** เหนือจุดนั้นก่อน plot |
| → | จุดสุดท้าย = target location; **reorient Target Grid เหนือ target เพื่อหา Angle T** |

**หมายเหตุ**: ถ้า target เคลื่อนที่ เปลี่ยนทิศ > 100 mils → HCO reorient target grid บน direction ใหม่

---

## Section VII: Chart Range และ Chart Deflection

### สูตร Chart Deflection

```
Chart Deflection = AzimuthOfLay − GridAzimuthToTarget + 3200
```

หรือใช้ RDP โดยตรง — วาง RDP ที่ GP ให้ 0-line ตรงกับ GTL (AHD) แล้วอ่าน deflection ไปยัง target

### สูตร Chart Range

```
Chart Range = ระยะ horizontal จาก GP ถึง Target (อ่านจาก RDP หรือคำนวณจากพิกัด)
```

**หมายเหตุ**: Chart range ≈ map range ในภูมิประเทศปกติ ถ้าพื้นที่สูงชันอาจต้องปรับแก้

---

## Section VIII: Determining and Announcing Chart Data — Table 6-11

**Chart data** = Chart Range + Chart Deflection + Angle T

### ค่า Tolerance ระหว่าง HCO กับ VCO

| ข้อมูล | Tolerance |
|--------|-----------|
| Range / Distance | ±30 meters |
| Azimuth / Deflection | ±3 mils |
| Angle T | ±30 mils |

^chart-data-tolerance

ถ้า VCO เกิน tolerance → ประกาศ **"HOLD"** + ผลต่าง; ถ้าอยู่ใน tolerance → **"CHECK"**

### ขั้นตอน Table 6-11

| ขั้น | การกระทำ |
|------|---------|
| 1 | วาง pin ที่ Base Piece |
| 2 | วาง RDP vertex ที่ pin |
| 3 | เลื่อน RDP ให้ arm ชิด pin ที่ Target location |
| 4 | อ่าน Range ตาม arm — nearest 10m |
| 5 | HCO ประกาศ: `"1/A RANGE 3250"` |
| 6 | อ่าน Deflection จาก arc ที่ deflection index (ใช้ CLUE) |
| 7 | HCO ประกาศ: `"DEFLECTION 3288"` |
| 8 | เลื่อน RDP ออก |
| 9 | Orient Target Grid เหนือ target |
| 10 | วาง RDP arm ชิด target pin อีกครั้ง |
| 11 | อ่าน **Angle T** (Head-to-Head หรือ Tail-to-Tail) — nearest 10 mils; ไม่เกิน 3200 mils |
| 12 | HCO ประกาศ: `"ANGLE T 560"` |
| 13-15 | Plot subsequent corrections; ทำซ้ำ steps 1-7 เพื่อหา chart data ใหม่ |

---

## Section IX: GTL Orientation (การวาง Lay Line)

| ขั้น | การกระทำ |
|------|---------|
| 1 | รับ Azimuth of Lay (AHD) จาก Survey |
| 2 | วาง RDP ที่ GP — 0-line ตรงกับ AHD |
| 3 | วาดเส้น GTL จาก GP ในทิศ AHD บนชาร์ต |
| 4 | เส้น GTL นี้คือ baseline ของ RDP |
| 5 | Plot target ทั้งหมดอ้างอิงจาก GTL นี้ |

---

## Section X: [[ch12-terrain-gun-position-corrections|TGPC]] (Terrain Gun Position Corrections)

- ใช้เมื่อ GP ไม่ level — กระบอกแต่ละกระบอก deflection ต่างกัน
- คำนวณ TGPC ต่อกระบอกแล้วบันทึกไว้
- FDO ประกาศ `CTGPC` (Cancel TGPC) เพื่อยกเลิก

---

## Section XI: Observed Firing Chart (ไม่มี Survey)

**Observed Firing Chart** = plot unit/target สัมพันธ์กันจาก registration — ใช้ฉุกเฉินเท่านั้น

### วิธีหา Polar Plot Data

| วิธี | เงื่อนไข |
|------|---------|
| **Percussion Plot, VI Unknown** | Impact registration, ไม่รู้ VI → site = 0 |
| **Percussion Plot, VI Estimated** | Impact registration, ประมาณ VI ได้ → site มีค่า |
| **Time Plot, VI Unknown** | Time registration, ไม่รู้ VI |
| **Time Plot, VI Known** | Time registration + XO high-burst → VI แม่นยำ |

### ขั้นตอนสร้าง — Table 6-12

| ขั้น | การกระทำ |
|------|---------|
| 1 | สร้าง Emergency Firing Chart ก่อน (Ch.14) |
| 2 | กำหนด Center of Sector (COS) — arbitrary grid + altitude; ยิง 1 นัด WP mark COS |
|   | Fire Order ตัวอย่าง: `MARK COS FOR T03, RANGE 9500, #3, 1 RD, SHELL WP, LOT WH, CHG 3, AMC` |
|   | Computer: DF = 3200 + Drift; QE = Elevation (9500) + Site (0) |
| 3 | HCO สร้าง Known Point |
| 4 | นับ Grid Sheet จากพิกัด Known Point |
| 5 | ทำ Precision Registration → MPI = Known Point → chart สมบูรณ์ |

### Determination of Direction for Polar Plotting

**วิธีที่ 1**: XO หรือ platoon leader วัด azimuth ของ line of fire (LOF) โดยตรง

**วิธีที่ 2**: คำนวณจาก adjusted deflection:
```
Chart DF  = Adj DF − Drift (at adj elevation)
Diff in DF = Chart DF − Common DF (3200)
             ถ้า Left → เป็น positive; ถ้า Right → เป็น negative
AZ of LOF = Grid AZ of Lay + Diff in DF

Polar Plot Direction = AZ of LOF ± 3200
  (ถ้า AZ of LOF < 3200 → บวก 3200; ถ้า > 3200 → ลบ 3200)
```

### สูตรสรุปทั้ง 4 วิธี Polar Plot

| วิธี | Polar Plot Range | Firing Unit ALT |
|------|-----------------|-----------------|
| **Percussion, VI Unknown** | Range at Adj QE (site = 0) | = Known Point ALT |
| **Percussion, VI Estimated** | Range at True Adj EL (successive approx) | KN PT ALT − VI |
| **Time Plot, VI Unknown** | Range at Adj TI (fuze setting) | KN PT ALT − VI (computed via GST) |
| **Time Plot, VI Known (XO HB)** | Range at Adj FS (fuze setting) | KN PT ALT − VI |

**สูตร Time Plot VI Unknown**:
```
∠SI = ADJ QE − (ADJ EL + CAS)
Polar Plot RG = Range at ADJ TI
VI = ∠SI × Polar Plot RG / 1000  (ใช้ GST C scale)
Unit ALT = KN PT ALT − VI
```

**GOT MINUS ASKED FOR Rule** (Time Plot VI Known):
```
∠SI to KN PT = GOT − ASKED FOR
(GOT = average XO's measured ∠SI; ASKED FOR = HOB correction announced)
```

### Setting Up Observed Chart — Table 6-16

| ขั้น | การกระทำ |
|------|---------|
| 1 | HCO เลือก Grid Intersection → tick mark = **Known Point 1** (arbitrary altitude) |
| 2 | Polar plot firing unit center จาก Known Point (ใช้ polar plot direction + range) |
| 3 | สร้าง tick mark ที่ firing unit location |
| 4 | Label: `FIRING UNIT ALT = KN PT ALT − VI` |
| 5 | สร้าง Deflection Index จาก adjusted deflection |
| 6-7 | Label deflection index ด้วยหลักแรกของ adjusted deflection |

### Map Spot Survey และ Transfer ไป Surveyed Chart

**Map Spot Survey**: ใช้เมื่อ survey ยังมาไม่ถึง — ระบุ GP coordinates จากแผนที่  
ต้องการ: (1) Assumed GP grid, (2) Assumed altitude, (3) Assumed AZ of Lay  
บันทึก **Orienting Angle** ไว้เมื่อ lay ครั้งแรก

**Transfer to Surveyed Chart**:
```
SURVEYED AZ TO EOL − ORIENTING ANGLE = AZ OF LINE OF FIRE
```
เมื่อ survey มา → สร้าง Surveyed Firing Chart ใหม่ทันที

---

## ความสัมพันธ์กับโปรแกรม FDC

- **HCO Panel**: รับ GP coordinates (grid), AHD, Target coordinates → คำนวณ Chart Range + Deflection + Angle T
- เตือนถ้า Angle T ≥ 500 mils
- TGPC บันทึกต่อกระบอกใน FiringUnit record
- ชนิด chart (Surveyed/Observed/Emergency) กำหนดว่าต้องมี [[ch10-registration|registration]] data หรือไม่

---

## ดูเพิ่มเติม

- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (CFF target location)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (GFT)]]
- [[ch08-site|Ch.8 Site (VI, ∠SI)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (chart data usage)]]
- [[ch10-registration|Ch.10 Registration (Observed Chart)]]
- [[ch12-terrain-gun-position-corrections|Ch.12 TGPC & Special Corrections]]
- [[ch14-safety|Ch.14 Safety (Safety Fan, Emergency Chart)]]
