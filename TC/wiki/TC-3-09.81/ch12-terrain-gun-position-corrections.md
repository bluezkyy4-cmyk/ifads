# Ch.12 — Terrain Gun Position Corrections and Special Corrections

## Section I: Types of Corrections

### ประเภทของ Corrections

| ประเภท | คำนิยาม |
|--------|--------|
| **TGPC (Terrain Gun Position Correction)** | corrections เฉพาะบุคคลที่ตั้งค่าบน pantel (gunner's aid), correction counter บน range quadrant, และ fuze setting ของแต่ละ howitzer เพื่อชดเชยตำแหน่งและ MV |
| **Special Corrections** | corrections เฉพาะบุคคลสำหรับ fuze setting, deflection, และ QE เพื่อวาง FFE bursts ในตำแหน่งที่แน่นอนบน target |

**วัตถุประสงค์แยก**:
- **TGPCs**: ได้ sheaf ที่ยอมรับได้ใน target area (ชดเชย terrain positioning + MV differences)
- **Special Corrections**: สร้าง aimpoints ที่ตรงกับขนาด/รูปร่าง/ทิศทาง target

---

## Section II: M17/M19 Plotting Board

### M19 Plotting Board

**ส่วนประกอบ**:

| ส่วน | คำอธิบาย |
|------|---------|
| **Base** | พลาสติกขาว scale 1:25,000; grid 100m × 100m; vertical centerline graduated 0-3,200m (hundreds of m) |
| **Azimuth Disk** | จาน plastic หมุนได้ 0-6400 mils, graduated 10-mil increments; มี 2 centerlines ตัดกัน |
| **Range Scale Arm** | แขนวัด range; scale 0-6,000m บนขอบขวา; Vernier scale สำหรับอ่าน azimuth/deflection |
| **Index Mark** | จุดที่อ่าน azimuth/deflection ถึง nearest 1 mil |
| **Pivot Point** | จุดศูนย์กลาง = ตำแหน่ง base piece |

**Accuracy**: plotting error ≤25m range, >10 mils deflection

**ขนาด Grid Scale ตามการใช้งาน**:

| Operation | Scale (1 Square) |
|-----------|-----------------|
| TGPC | 10 meters |
| Special Corrections | 10 meters |
| Laser Adjustment | 100 meters |
| Target Location | 100 meters |

### M17 Plotting Board

**ส่วนประกอบหลัก**:
- **Base**: plastic สี่เหลี่ยม; pivot ตรงกลาง; index line = จุดที่ deflection ทั้งหมดอ่าน; scale triple map 1:50,000 / 1:25,000 / 1:5,000
- **Azimuth Disk**: semi-rigid plastic; graduated 0-6400 mils (10-mil increments); centerline พร้อม ± site scale (middle mil scale, hundreds of mils)
- Index mark, Vernier scale บน top edge ของ base

> หมายเหตุ: "M17" ในบทนี้หมายถึงทั้ง M17 และ M19 plotting board

---

## Section III: การ Plot Piece Locations

### M100-Series Sight (Table 12-1)

| ขั้น | Action |
|------|--------|
| 1 | Plot aiming circle (AC): รับ XO report → rotate disk ถึง lay deflection BP → count distance → plot AC ("AC") |
| 1b | Rotate disk: lay deflection BP บน outer black scale ↔ Vernier index |
| 1c | Count distance (BP→AC) toward **top** of board — plot AC |
| 2 | Plot pieces laid from AC: rotate ถึง lay deflection → count distance **from AC toward bottom** |
| 3 | Plot pieces laid from other pieces |
| 4 | Establish azimuth index: rotate disk ถึง 32 (outer black) ↔ Vernier → draw arrow = azimuth scale |
| 5 | Number deflection scale ต่อจาก 32 เพิ่มขึ้นไปทาง left |
| 6 | Measure piece displacement: rotate disk ถึง 32 → count L/R (nearest 5m) = lateral; count F/B (nearest 5m) = range displacement |

**ตัวอย่าง Howitzer Displacement**:

| Howitzer | Lateral | Range |
|---------|---------|-------|
| 1 | R75 | 0 |
| 2 | R35 | +35 |
| 3 (BP) | 0 | 0 |
| 4 | L50 | +15 |

### M12-Series Sight (Table 12-3)

- M12-series: deflection scale 0-3200 (ทำซ้ำ 2 รอบ = full circle) → มี "back deflection"
- **กฎสำคัญ**: piece ที่อยู่ **left** ของ 0-3200 line → ใช้ **inner black scale**; piece ที่อยู่ **right** → ใช้ **outer black scale**
- ขั้นตอน: เหมือน M100-series ยกเว้นการเลือก scale

### Determination of Base Piece Grid (Table 12-4)

```
L/R displacement: LEFT = decrease Easting; RIGHT = increase Easting
F/B displacement: FORWARD = increase Northing; BEHIND = decrease Northing
```

ตัวอย่าง:
- AC Grid: E37783 N40821
- Displacement: R90, B20
- BASE PIECE GRID: E(37783+90)=37873, N(40821−20)=40801

---

## Section IV: Terrain Gun Position Corrections (TGPCs)

### Transfer Limits และ Sectors

**TGPC Transfer Limits (Figure 12-11)**:
- **Deflection**: CENTER DF ±400 mils
- **Range**: CENTER RG ±2,000 meters
- **Position box**: 400m wide × 200m deep (centered on firing unit center)

**หากพื้นที่รับผิดชอบใหญ่กว่า transfer limits**: คำนวณ TGPCs สำหรับ sector เพิ่มเติม — range center ต่าง sector อาจต่างกัน + overlapping sectors ต่าง charge อาจจำเป็น

### Fire Order / Fire Commands

- **Primary sector**: ใช้เป็น standard — ไม่ต้องระบุใน special instructions
- **LEFT/RIGHT SECTOR**: ระบุใน special instructions ถ้าใช้ sector อื่น
- **CANCEL TERRAIN GUN POSITION CORRECTIONS (CTGPC)**: zero TGPCs ทั้งหมดสำหรับ mission นั้น → base piece reapply หลัง EOM

### คำนวณ TGPCs (Table 12-5 — 16 ขั้น)

> **หลักการ**: compute สำหรับ **converged sheaf** เป็น default; base piece ไม่มี corrections (=0)

| ขั้น | Action |
|------|--------|
| 1 | Circle sector (L/P/R) |
| 2 | Record charge |
| 3 | Record L/R deflection limits: CEN DF ±400 |
| 4 | Record min/max range: CEN RG ±2,000 |
| 5 | Record position lateral correction (nearest 5m) ต่อ howitzer |
| 6 | Determine **100/R** จาก GFT ที่ center range |
| 7 | **POS DF CORR** = (Lateral Corr × 100/R) / 100 (nearest 1 mil, sign=L/R of lateral) |
| 8 | Record **Btry Comp VE** = GUN MVV − BP MVV (I=increase, D=decrease) |
| 9 | Record MV Unit Corr Factor (TBL F, Col 10/11) at center range |
| 10 | **MV RG CORR** = Comp VE × MVUCF (nearest 1m) |
| 11 | Record **Pos RG Corr** (nearest 5m): Forward(−), Behind(+) |
| 12 | **Total RG Corr** = MV RG Corr + Pos RG Corr (nearest 1m) |
| 13 | **Pos EL Corr** = Total RG Corr ÷ DR (Col 5, TBL F) (nearest 1 mil ±) |
| 14 | Corrected Range = CEN RG + Total RG Corr (nearest 10m) |
| 15 | FS = GFT @ corrected range |
| 16 | **Pos TI Corr** = FS(corrected RG) − FS(center RG) |
| 17 | Transfer limits: CEN DF ±400; CEN RG ±2,000 |

**สูตรหลัก**:

```
POS DF CORR = (Lateral Correction × 100/R) / 100    [nearest 1 mil]
POS EL CORR = Total RG Correction / DR              [nearest 1 mil]
POS TI CORR = FS @ Corrected Range − FS @ Center Range
COMP VE = GUN MVV − BP MVV
```

^tgpc-formulas

### Hasty TGPCs (Table 12-7)

ใช้เมื่อไม่มีเวลาคำนวณ TGPCs แบบสมบูรณ์ — ใช้ pre-computed tables (1,000m increments)

**Hasty TGPC Formulas**:

```
HASTY TGPC DF CORR = LATERAL DISPLACEMENT (D scale) / RANGE IN 1000s (C scale)

HASTY TGPC POSITION RG CORR = DISPLACEMENT / RANGE CHANGE PER MIL

HASTY TGPC MV CORR = MVUCF × BTRY COMP VE / RANGE CHANGE PER MIL
```

**ขั้น Hasty (Table 12-7)**:
1. Enter table at nearest listed range to center of TGPC sector
2. Extract DF correction (L/R) by interpolating lateral displacement
3. Extract position RG correction by interpolating range displacement
4. Extract MV correction (positive VE = negative correction)
5. Add POS RG + MV corr = Elevation correction (correction counter)

### DA Form 4757 Completion (Table 12-8)

| ขั้น | Reference | Action |
|------|-----------|--------|
| 1 | Charge/DF/Range | Record charge, deflection, range to center |
| 2 | Pos Lateral Corr | nearest 5m |
| 3 | Hasty Pos DF Corr | จาก hasty TGPC table (Col a→b) |
| 4 | Btry Comp MVV | Comp VE per howitzer |
| 5 | Hasty MV Corr | จาก hasty TGPC table (Col c→d) |
| 6 | Pos Range Corr | nearest 5m (F=−, B=+) |
| 7 | Hasty Pos QE Corr | จาก table |
| 8 | Total QE Corr | Hasty MV Corr + Hasty Pos QE Corr |

---

## Section V: Special Corrections

### ความแตกต่างจาก TGPCs

- TGPCs: ใช้ **chart range** จาก firing chart
- Special Corrections: ใช้ **chart range to target** โดยตรง — FDC apply ด้วย special instruction "SPECIAL CORRECTIONS"
- Special Corrections **ยกเลิก TGPCs** ที่ถูก carry โดยอัตโนมัติ

### เมื่อใช้ Special Corrections

- Target อยู่ **นอก TGPC transfer limits**
- Target มีรูปร่างไม่สม่ำเสมอ (irregular)
- ใช้เฉพาะ **FFE missions** (เพราะใช้เวลาคำนวณ)

### ประเภท Target ที่ Plot ได้

1. **Converged Sheaf** — aimpoint = center of plotting board
2. **Linear Target** (grid+length+attitude) — แบ่ง length เพื่อหา aimpoints
3. **Target by Two Grids** — หา center grid → plot ends → align
4. **Target by Three+ Grids** — select inner grid as center → plot all grids → connect
5. **Circular Target** — aimpoints บน circle ที่ radius/2

### Special Corrections Computation (Table 12-9 ขั้น 6-6m)

| ขั้น | Action |
|------|--------|
| 6 | GFT: determine 100/R at chart range; TFT Col 5 (DR per 1-mil change) |
| 6a | Rotate disk: chart deflection (inner red) ↔ Vernier |
| 6b | Count lateral correction (nearest 5m) howitzer → aimpoint |
| 6c | **DF Corr** = Lateral Corr × (100/R) / 100 (sign = L/R of lateral) |
| 6d | **Comp VE** = Gun MVV − BP MVV |
| 6e | Extract MV unit correction (TFT Col 10/11) at center range |
| 6f | **MV RG Corr** = Comp VE × MVUCF |
| 6g | **Pos RG Corr**: count howitzer→aimpoint F/B (top=+, bottom=−) |
| 6h | **Total RG Corr** = MV RG + Pos RG |
| 6i | **Pos QE Corr** = Total RG Corr / DR (nearest 1 mil) |
| 6j | FS @ chart range (GFT MHL) |
| 6k | FS @ corrected range (chart range + total RG corr) |
| 6l | **Pos TI Corr** = FS(corrected) − FS(chart) |
| 6m | Repeat for remaining howitzers |

**Target by Two Grids — Center Calculation**:

```
ΔEasting = First Easting − Second Easting
ΔNorthing = First Northing − Second Northing
Center Easting = First E − (ΔE/2)
Center Northing = First N − (ΔN/2)
Distance between aimpoints = Target Length / (No. Howitzers − 1)
```

**Circular Target — Aimpoint Angle**:

```
ANGLE BETWEEN AIMPOINTS = 6400 / NUMBER OF WEAPONS
```

---

## Section VI: การประมวลผล Fire Mission ด้วย M17 (Table 12-10)

**ขั้นตอนหลัก**:
1. Plot target + firing unit บนแผนที่
2. Determine range (Azimuth Range Fan หรือ RDP)
3. Determine gun-target azimuth
4. Issue initial fire commands (deflection จาก LARS rule + drift; site; elevation)
5. Mark OT line (O) และ GT line (G) บน disk
6. Scale: 1 square = 10-20m
7. Rotate disk: mark "O" over OT line → oriented to OT direction

**การ process adjustment**:

```
L/R CORR = (100/R × GT Deviation Corr) / 100    [mils]
C-Factor = (100 ÷ Col5_DR) per 100m change in range
Change in Elevation = C-Factor × Range Correction / 100
New QE = Elevation + New Site
```

### Laser Adjust-Fire Mission (Table 12-11)

1. First round: fire as polar plot target location
2. Chart operator orients target grid on OT direction
3. M17 computer rotates disk: OT direction ↔ Vernier
4. Count lased distance from center → plot target dot
5. On subsequent correction: computer plots burst (polar plot direction × distance), counts lateral/range meters burst→target
6. Announces L/R, ADD/DROP to HCO → HCO plots correction → chart data

---

## Section VII: TGPC Examples (DA Form 4757)

**DA Form 4757 Sections**:
- **Section I: Registration Computation** — chart range, achieved range, deflection corrections, GFT setting
- **Section II: Hasty Correction** — per howitzer: lateral, hasty DF corr, Comp VE, hasty MV corr, pos RG corr, total QE corr, corrected QE, time to fire
- **Section III: Special Corrections** — full computation per howitzer: DF corr, Comp VE, MVUCF, MV RG corr, pos RG corr, total RG corr, pos QE corr, corrected range, FS, pos TI corr

**Example Special Corrections (Linear Target, 1 grid+attitude)**:
- Target grid: 432275, length 300m, attitude 1300
- Target length/2 = 150m; distance between aimpoints = 300/(4−1) = 100m
- Chart range 14260, chart deflection 3452

**Example Special Corrections (2 grids)**:
- Grids: 424275 and 427273
- ΔE = −300 → ΔE/2 = −150; ΔN = +200 → ΔN/2 = +100
- Center: E42550, N27400; target length 360m; distance between aimpoints = 360/3 = 120m

---

## ความสัมพันธ์กับโปรแกรม FDC

- **TGPCs**: ต้องคำนวณต่อ howitzer ต่อ sector — store per gun, per charge, per sector
- **POS DF CORR**: = Lateral × (100/R) / 100 → ใส่บน pantel
- **POS EL CORR**: = Total RG Corr / DR → ใส่บน correction counter
- **Special Corrections**: คำนวณ aimpoints จาก target description → เหมือน TGPCs แต่ใช้ target range แทน center range
- **CTGPC**: command ใน fire order → zero ทุก TGPC corrections สำหรับ mission นั้น
- **M17 plotting**: โปรแกรม FDC แทนด้วย trig computation (bearing/distance → deflection/range)

---

## ดูเพิ่มเติม

- [[ch04-mv-management|Ch.4 MV Management (MVV, Shooting Strength)]]
- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (CTGPC in Special Instructions)]]
- [[ch06-chart|Ch.6 Firing Chart (Chart Range, Plotting)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (TFT Col 5 DR, GFT)]]
- [[ch08-site|Ch.8 Site (VI)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch10-registration|Ch.10 Registration (Position Constants)]]
- [[ch18-special-correction|Ch.18 Special Correction (Converge Correction)]]
