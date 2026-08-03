# Ch.10 — Registration

## Section I: Reasons for Registration

**Registration** = กระบวนการหา cumulative corrections สำหรับ nonstandard conditions ทั้งหมด

### [[ch01-gunnery-problem|5 Requirements for Accurate Fire]]

1. **Accurate Firing Unit Location** — weapon ต้อง surveyedอย่างแม่นยำ
2. **Accurate Weapon & Ammunition Information** — MV calibration, nonstandard SQ WT, propellant temp
3. **Accurate Meteorological Information** — air temp, air density, wind
4. **Accurate Target Location** — observer บน common survey, laser rangefinder
5. **Accurate Computational Procedures** — GFT setting, met corrections

> Registration ต้องทำเมื่อ conditions 1-4 ไม่สามารถ met ได้ครบ

---

## Registration Decision Diagram (Figure 10-1)

```
WEAPON LOCATION AND DIRECTION?
  YES → MET DATA?
           YES → MV, PROP TEMP, SQ WT DATA?
                   YES → DETERMINE CORRECTIONS FROM MET + VE
                   NO  → DETERMINE CORRECTION FROM REGISTRATION
           NO  → DETERMINE CORRECTION FROM REGISTRATION
  NO  → Is accuracy worth vulnerability/ammo cost?
           YES → DETERMINE CORRECTION FROM REGISTRATION
           NO  → SHOOT with OBSERVER FIRES (adjust fire)
                 or SHOOT UNOBSERVED with BEST AVAILABLE DATA
```

---

## Types of Registration

| ประเภท | คำอธิบาย |
|--------|---------|
| **Precision Registration** | Adjustment เพื่อวาง MPI บน known point → firing data แม่นยำที่สุด |
| **HB/MPI Registration** | ยิง group of rounds → determine mean burst location (MBL) → compare SHD vs DHD |
| **Abbreviated HB/MPI** | เหมือน HB/MPI แต่ยิงน้อยกว่า recommended rounds |
| **Met + VE + Check Round** | Met solution → adjust round → total corrections from observer refinement |
| **Abbreviated Laser Registration** | เปรียบเทียบ DHD กับ SHD ที่ burst location จาก laser |
| **Adjust-Fire Registration** | ใช้ adjust-fire mission บน accurately-located target หา total corrections |
| **Offset Registration** | ยิงจาก platoon/offset position ±1000-2000m จาก primary — valid ถ้า common survey + direction |
| **Registration to the Rear** | ยิงไปด้านหลัง (azimuth ต่างจาก primary มาก) → ต้องใช้ 8-direction met technique |

---

## Assurance of Registration Validity — Table 10-1

| Rounds Fired | Within 1 PE | Within 2 PE |
|-------------|------------|------------|
| 1 | 50% | 82% |
| 2 | 66% | 94% |
| 3 | 76% | 98% |
| 4 | 82% | 99% |
| 5 | 87% | 99% |
| 6 | 90% | 99% |

**กฎ**: ยิงมากขึ้น = ความเชื่อมั่นสูงขึ้น; สถานการณ์ tactical อาจบังคับให้ยิงน้อยกว่า

---

## When to Conduct Registration

FDO พิจารณา:
- Mission, Equipment, Troops, Time, Terrain/Weather
- Commander's guidance, Tactical situation
- Enemy TA assets, Observer availability + location
- Known point survey accuracy, Type of registration needed
- Assurance of registration validity

> Met + VE GFT settings preferred เมื่อ accurate MVV + met data + survey พร้อม → ลด correction needed → อาจไม่จำเป็นต้อง registration

---

## Registration Corrections and GFT Setting

### Should Hit Data (SHD) vs Did Hit Data (DHD)

| คำ | ความหมาย |
|----|---------|
| **SHD (Should Hit Data)** | Data ที่ยิงภายใต้ standard conditions — จะถูก target ถ้า conditions standard |
| **DHD (Did Hit Data)** | Data ที่ยิงจริงภายใต้ nonstandard conditions — round ไปถึง known point |

```
Total Range Correction = SHD Range − DHD Range
Total Fuze Correction = SHD FS − DHD FS
Total Deflection Correction = SHD Deflection − DHD Deflection
```

^total-corrections-formula

### GFT Setting

- Total corrections → apply บน GFT เป็น **GFT Setting**
- GFT Setting ทำให้ยิง FFE บน accurately-located target ได้โดยไม่ต้อง adjust
- Transfer limits กำหนดระยะที่ GFT setting ใช้ได้
- โปรแกรม FDC ใช้ [[ch10-registration-k-factors|RK/TK K Factors]] เป็น derived ratio จาก Lazy Z เพื่ออ่านความสัมพันธ์ระหว่าง SHD/DHD แบบย่อ

---

## Section II: Precision Registration

### วัตถุประสงค์

- **Impact objective**: MPI ของ group ตก at known point — standard = **2 OVERS + 2 SHORTS** ตาม OT line, 25m bracket
- **Time objective**: mean HOB = **20m** เหนือ known point (ใช้ time fuze)
- Observer ต้อง survey อยู่ใน common grid กับ firing unit
- **Precision standard**: 25m bracket (เทียบกับ 200m bracket ของ adjust ปกติ)

### Aiming Point vs. Known Point (Figure 10-2)

- **Aiming Point**: จุดที่ survey ไว้ใน common grid กับทั้ง observer และ firing unit — ใช้เป็นจุดอ้างอิงบน chart
- **Known Point**: จุดที่ ground truth location รู้จัก — อาจเป็นจุดเดียวกับ Aiming Point หรือต่างกัน
- DHD = data ที่ยิงจริงเมื่อ precision achieved (วงกลมบน ROF)

---

### Impact Phase — Table 10-3 (24 Steps)

เหมือน normal adjust-fire procedures แต่:
- **Bracket**: split เป็น 25m (ไม่ใช่ 50m)
- **DF corr**: ไม่ adjust deflection เกิน 5 mils
- **คงรูปแบบ**: "2 OVERS + 2 SHORTS" ตาม OT line ก่อน declare precision

| ขั้น | Action |
|------|--------|
| 1 | รับ CFF → process เหมือน normal adjust |
| 2 | ออก Fire Order (adjust-fire บน known point) |
| 3 | ส่ง MTO; เพิ่ม "PROBABLE ERROR IN RANGE GREATER THAN 25 METERS" ถ้า PE_R ≥ 25m |
| 4 | ส่ง Initial Fire Commands |
| 5-22 | Adjust fire จนได้ 25m bracket (observe OVER/SHORT) |
| 23 | เมื่อ precision achieved: Computer วงกลม data บน ROF (**DHD**) |
| 24 | Observer: "**RECORD AS REGISTRATION POINT**" (impact) หรือ "**TIME REPEAT**" (ต้องการ time phase ต่อ) |

---

### Time Phase — Table 10-4 (19 Steps)

ดำเนินการหลัง impact phase เพื่อหา time fuze correction:

```
HOB Corr     = 20/R                          (+, บวก เสมอ)
TOTAL SITE   = HOB CORR + GROUND SITE
QE           = EL + TOTAL SITE
FS Corr      = (HOB ÷ 10) × ΔFS             (USDA rule)
New FS       = FS Corr + Previous FS
```

- **HOB Correction**: HOB Corr = 20/R (เพื่อให้ mean HOB = 20m)
- **TOTAL SITE** ใช้ HOB Corr + ground site (ไม่ใช่ ground site อย่างเดียว)
- **Adjusted time circled (DHD)** — ไม่ยิง; เป็นเพียง computed value
- Observer ends: "**RECORD AS TIME REGISTRATION POINT, END OF MISSION**"

| ขั้น | Action |
|------|--------|
| 1 | ใช้ EL จาก impact phase → คำนวณ HOB Corr = 20/R |
| 2 | คำนวณ TOTAL SITE = HOB CORR + GROUND SITE |
| 3 | QE = EL + TOTAL SITE |
| 4 | ออก fire command (Time fuze, HOB Corr applied) |
| 5-12 | Observer ปรับ HOB จนได้ mean 20m |
| 13 | คำนวณ FS Corr = (HOB÷10)×ΔFS per round |
| 14 | New FS = FS Corr + Previous FS → วงกลม (**DHD**) |
| 15-19 | บันทึก DHD; observer: "RECORD AS TIME REGISTRATION POINT, EOM" |

---

### Second Lot Registration

ยิง 2 lots เปรียบเทียบเพื่อหา lot adjustment:

| รายการ | สูตร |
|--------|------|
| **TOT DF CORR** | 2D LOT ADJ DF − CHART DF |
| **GFT DF CORR** | TOT DF CORR − DRIFT @ 2D LOT ADJ EL |
| **Adjusted FS (Lot 2)** | GFT FS @ 2nd lot adj EL + total FS corr from Lot 1 |

ความแตกต่างจาก Lot 1:
- Fire order: ประกาศ 2 lots พร้อมกัน
- MTO: "TWO LOTS"
- FDC: ประกาศ "OBSERVE SECOND LOT, OVER" ก่อน Lot 2 rounds

---

### Abbreviated Precision Registration

Normal adjust จนได้ **100m bracket** → split เป็น 50m:

```
ผล:
- Impact: observer → "L10, -20, RECORD AS REGISTRATION POINT, TIME REPEAT"
- Impact only: observer → "R30, -10, RECORD AS REGISTRATION POINT, END OF MISSION"
- Time: observer → "U5, RECORD AS TIME REGISTRATION POINT, END OF MISSION"
```

- ไม่ต้องการ 2 OVERS + 2 SHORTS formal standard
- ยอมรับ minor observer correction เพิ่มเติมหลัง FFE

---

## Section III: HB/MPI Registration

### หลักการ

- ยิง **group of rounds** (ideal: **6 rounds** recommended) ด้วย **same firing data** (BRAMC)
- ไม่ adjust ระหว่าง group — บันทึก burst locations ทุก round
- Determine **Mean Burst Location (MBL)** = center of all burst locations
- Compare: SHD (chart data to known point) vs DHD (chart data to MBL)

### Observer Setup

- **2 observers** ในตำแหน่ง survey:
  - **01**: วัด Direction + VA ต่อ burst แต่ละ round
  - **02**: วัด Direction ต่อ burst แต่ละ round (cross-check)
- ทั้ง 01 และ 02 ต้อง survey ใน common grid กับ firing unit

### Apex Angle (มุมระหว่าง observer lines)

| เกณฑ์ | ค่า (mils) |
|-------|-----------|
| **Minimum** | 150 |
| **Preferred range** | 300 – 2,900 |
| **Optimum** (equilateral triangle) | **1,067** |

### Erratic Round Rejection

Round ถูก reject ถ้าตกนอก:
```
±4 PE_R (range) × ±4 PE_D (deflection) rectangle บน Ground Target Line (GTL)
หรือ
±4 PE_HB (altitude)
```
→ ทั้ง 01 และ 02 ต้องเห็นตรงกันว่า round นั้น erratic

### Altitude Calculations

```
ORIENTING POINT ALT = HOB + GROUND ALT
MBL ALT             = 01 ALT + VI
```
- VI = vertical interval จาก 01 ถึง burst
- GROUND ALT = terrain elevation ที่ impact point

### MBL Determination Methods

| วิธี | คำอธิบาย |
|------|---------|
| **Graphic Intersection** | HCO วาด average direction lines จาก 01 และ 02 → intersection = MBL |
| **Polar Plot** | ใช้ direction + distance จาก known point → Table 10-7 |
| **Grid Coordinates** | คำนวณ grid จากค่าที่ 01/02 รายงาน |

### Table 10-5: HB/MPI Procedures (18 Steps)

| ขั้น | Action |
|------|--------|
| 1 | รับ CFF → process firing data สำหรับ known point |
| 2 | ออก Fire Order (BRAMC; fuze TIME สำหรับ HB / QUICK สำหรับ MPI) |
| 3 | ส่ง MTO พร้อม target number |
| 4 | ส่ง Initial Fire Commands |
| 5 | ประกาศ "OBSERVE FIRST ROUND" → ยิง round 1 |
| 6 | รับ 01 direction + VA; 02 direction → HCO บันทึก |
| 7-11 | Repeat สำหรับ rounds 2-6 (BRAMC แต่ละ round) |
| 12 | HCO พล็อต burst locations บน chart ทั้งหมด |
| 13 | Reject erratic rounds (outside 8PE_R × 8PE_D) |
| 14 | หา MBL = center of remaining bursts |
| 15 | หา MBL ALT = 01 ALT + VI |
| 16 | HCO คำนวณ DHD (chart range + DF ไปยัง MBL) |
| 17 | HCO คำนวณ SHD (chart range + DF ไปยัง known point) |
| 18 | Computer: "SEE ATTACHED DA FORM 4201" บน ROF; คำนวณ total corrections |

### Radar-Observed Registration

- Radar (AN/TPQ-36/37) ให้ grid ของ MBL โดยตรง
- ไม่ต้องใช้ observer วัดทิศทาง → HCO plot MBL grid บน chart แทน
- Table 10-6: บันทึก average observer readings (direction/VA per round) ลง DA Form 4201

---

## Section IV: Determination of MBL — Polar Plot (Table 10-7, 18 Steps)

### สูตร Distance to MBL (Figure 10-13)

```
D = (K × sin∠O2) / sin∠A

D  = distance O1 → MBL
K  = distance O1 → O2
∠A = Apex Angle
∠O2 = angle at O2
```

### ขั้นตอน (Table 10-7)

| ขั้น | Reference | Action |
|------|-----------|--------|
| 1 | Interior Angles O1 on Left | เลือก column ตาม O1 อยู่ทาง Left หรือ Right ของ O2 |
| 2 | Az O1(O2)→HB(MPI) | บันทึก average azimuth จาก O1(O2) ไปยัง HB/MPI |
| 3 | +6400 if necessary | เพิ่ม 6400 ถ้า O1 Az < O2 Az |
| 4 | Total | ผลรวม steps 2+3 |
| 5 | - Az O2(O1)→HB(MPI) | บันทึก average azimuth จาก O2(O1) ไปยัง HB/MPI |
| 6 | Apex ∠ | ลบ O2(O1) Az จาก O1(O2) Az = Apex angle |
| 7-9 | Az O2→HB(MPI) | คำนวณ ∠ at O2 (average az O2→HB − az O2→O1) |
| 10 | -Az O2→O1 | บันทึก azimuth O2→O1 ตาม survey |
| 11 | ∠ at O2 | Apex total − Az O2→O1 = ∠ at O2 |
| 12 | Log base O1→O2 | log ของ distance O1→O2 (จาก survey) |
| 13 | + Log sin ∠ at O2 | log sin ของ ∠ at O2 |
| 14 | Sum | steps 12+13 |
| 15 | - Log sin Apex ∠ | log sin ของ Apex Angle |
| 16 | Diff = Log dist O1→HB(MPI) | steps 14−15 |
| 17 | Dist O1→HB(MPI) | antilog ของ step 16 |
| 18a | HCO | วาง RDP vertex บน O1 → orient ตาม average direction → วาง pin ที่ distance = MBL |
| 18b | VCO | ใช้ average VA + O1 distance + GST → คำนวณ VI → **MBL ALT = O1 ALT + VI** |

---

## Section V: Determination of MBL — Grid Coordinates (Table 10-8, 20 Steps)

### Bearing Angle Rules

| Quadrant | Bearing Angle |
|---------|--------------|
| I | Az O1→MBL |
| II | 3200 − (Az O1→MBL) |
| III | (Az O1→MBL) − 3200 |
| IV | 6400 − (Az O1→MBL) |

### Coordinate Calculation

```
Log dE = Log dist O1→MBL + Log sin bearing   → antilog = dE
Log dN = Log dist O1→MBL + Log cos bearing   → antilog = dN
Log dH = Log dist O1→MBL + Log tan vert∠     → antilog = dH

Quadrant I or II → add dE    Quadrant III or IV → subtract dE
Quadrant I or IV → add dN    Quadrant II or III → subtract dN
Sign of dH = sign of vertical angle
```

MBL coordinates = O1 coordinates ± dE, dN, dH → announce to HCO

---

## Section VI: Determination of GFT Setting (Table 10-9, 17 Steps)

### ขั้นตอน

| ขั้น | Reference | Action |
|------|-----------|--------|
| 1 | Deflection | Chart DF ไปยัง MBL (จาก HCO) |
| 2 | Range | Chart range ไปยัง MBL (จาก HCO) |
| 3 | Alt HB(MPI) | Altitude ของ MBL |
| 4 | - Alt Btry | ลบ battery altitude |
| 5 | VI | Alt HB − Alt Btry |
| 6 | QE fired | QE ที่ยิงระหว่าง registration |
| 7 | - Site VI/HB(MPI) Rg | คำนวณ site จาก VI (step 5) + range (step 2) |
| 8 | Adj Elev | QE fired − site = Adj EL |
| 9-14 | GFT | บันทึก GFT, Charge, Lot, Range, Elevation, Time |
| 15 | DF Corr (TOT) | Adj DF − Chart DF (LARS rule) → "TOT" |
| 16 | Drift | Drift @ Adj EL (จาก GFT appropriate) → "DRIFT AT ADJ EL" |
| 17 | GFT DF Corr | TOT DF CORR − DRIFT = GFT DF CORR → "GFT" |

**หมายเหตุ**: ถ้า VI ≤ 100m → FS fired = Adj FS; ถ้า VI > 100m → ดู CAS effect (Table 10-10)

### CAS Effect บน Adjusted Fuze Setting (Table 10-10, 7 Steps)

ใช้เมื่อ VI > 100m:

```
SITE − ANGLE OF SITE = CAS
CAS + ADJ EL = EL PLUS CAS
FS @ EL PLUS CAS = FS_ELCAS (อ่าน GFT)
FUZE SETTING FIRED − FS_ELCAS = TOTAL FUZE CORRECTION
FS @ ADJ EL + TOTAL FUZE CORRECTION = ADJUSTED FUZE SETTING
```

---

## Section VII: Computation of Total Corrections

### Total Range Correction (Table 10-12)

```
"Lazy Z" computation:
RG ~ Adj EL  (top)  = range corresponding to adjusted elevation (GFT)
                      ← lazyZ.rangeAtAdjEl  [top center of diagram]
CHT RG       (left) = chart range (SHD range / gauge point range)
                      ← dhd.range           [left of diagram]
TOT RG CORR  = (RG ~ Adj EL) − (CHT RG)   [+ if range increased, − if decreased]
TOT FS CORR  = (ADJ FS) − (FS ~ Adj EL)   [+ if FS increased, − if decreased]
TOT DF CORR  = (ADJ DF) − (CHT DF)        [L if DF increased, R if DF decreased]
GFT DF CORR  = TOT DF CORR − DRIFT ~ ADJ EL
```

**Lazy Z diagram position map:**

| ตำแหน่ง | ค่า | data field |
|---------|-----|-----------|
| top center | RG @ ELEV (RG ~ Adj EL) | `lazyZ.rangeAtAdjEl` |
| left | CHT RG | `dhd.range` |
| center | ADJ ELEV | `dhd.el` |
| right | ADJ TI (first TI) | `dhd.ti` |
| bottom | TI @ Adj EL | `lazyZ.tiAtAdjEl` |
| top-left diagonal | ΔRG = RG@ELEV − CHT RG | `lazyZ.totalRangeCorrection` |
| bottom-right diagonal | ΔTI = ADJ TI − TI@AdjEL | `lazyZ.totalFuzeCorrection` |

^lazy-z

### GFT Setting — UCARET Mnemonic

| ตัวย่อ | ความหมาย |
|--------|---------|
| **U** | Unit ที่ register |
| **C** | Charge ที่ยิง |
| **A** | Ammunition lot (proj lot / prop lot) |
| **R** | Range — **CHT RG** (chart range = left value of Lazy Z = `dhd.range`), ไม่ใช่ RG @ ELEV (top) |
| **E** | Elevation (adjusted elevation) |
| **T** | Time (adjusted fuze setting) |
| + | TOT DF CORR และ GFT DF CORR |

^ucaret-mnemonic

**ตัวอย่าง GFT Setting:**
```
GFT 1/A CHG 3 LOT A/H RG 9680 EL 293 TI 27.1 (M767)
TOT DF CORR L2  GFT DF CORR R7
```

---

## Section VIII: Construction of GFT Setting

### One-Plot GFT Setting (Table 10-15, 9 Steps)

| ขั้น | Action |
|------|--------|
| 1 | MHL เหนือ GFT setting range บน range scale |
| 2 | วางจุดสีน้ำเงิน (blue dot) เหนือ GFT setting elevation (Adj EL) |
| 3 | วางจุดสีแดง (red dot) เหนือ GFT setting time (Adj FS) |
| 4 | Slide cursor จนสีน้ำเงินเหนือ Range K line → ลาก **EGL** (blue line) label "EL" |
| 5 | Slide cursor จนสีแดงเหนือ Fuze K line → ลาก **TGL** (red line) label "TI" |
| 6 | Check: MHL เหนือ GFT range → EGL อ่าน Adj EL (0 tolerance) |
| 7 | Check: MHL เหนือ GFT range → TGL อ่าน Adj FS (0.0 tolerance) |
| 8 | บันทึก TOT DF CORR มุมบน-ซ้าย (วงกลม) |
| 9 | บันทึก GFT DF CORR มุมบน-ขวา |

### Two-Plot / Multi-Plot GFT Setting (Table 10-16, 9 Steps)

- Plot blue/red dots สำหรับ data set แต่ละชุด (repeat steps 1-3)
- ลาก EGL เชื่อม blue dots ทั้งหมด (blue line); TGL เชื่อม red dots (red line)
- Extend EGL/TGL ไปถึงขอบ cursor เหนือและใต้ data range
- Multi-plot: ยกเลิก range transfer limits เมื่อมี ≥3 corrections

### GFT Setting บน ILLUM GFT จาก HE Registration (Table 10-17)

| ขั้น | Action |
|------|--------|
| 1 | MHL เหนือ HE Adj EL บน HE GFT |
| 2 | อ่าน HE range → นั่นคือ range สำหรับ ILLUM GFT setting |
| 3 | MHL ของ ILLUM GFT เหนือ range นั้น |
| 4 | วาดเส้น 1 นิ้ว parallel กับ MHL ที่ chart range → label "RG" |

### GFT Setting When Registering Piece ≠ Base Piece (Table 10-14, 21 Steps)

เมื่อ howitzer ที่ register ไม่ใช่ base piece:

```
Achieved Rg = Chart Rg ± Fwd/Back Displacement
RP Displ Corr = Lateral Displ ÷ Achieved Rg(thousands)  [L+/R−]
Adj Df (7+8) = Corr Df + RP Displ Corr
TOT DF CORR = Adj Df − Chart Df (LARS)
GFT DF CORR = TOT DF CORR − Drift @ Adj EL (LARS)
```

### Update GFT เมื่อ Transfer จาก Map Spot/Observed Chart (Table 10-18, 9 Steps)

| ขั้น | Action |
|------|--------|
| 1 | HCO plot updated locations → ประกาศ new chart range + DF |
| 2 | VCO คำนวณ new VI; ประกาศ new site (charge ที่ใช้ registration) |
| 3 | New Adj EL = Adj QE − New Site |
| 4 | ADJ FS จาก registration (unchanged) |
| 5 | New TOT DF CORR = ADJ DF − NEW CHT DF |
| 6 | New GFT DF CORR = TOT DF CORR − DRIFT ~ NEW ADJ EL |
| 7 | Apply new GFT setting |

**หมายเหตุ**: VI > 100m → recompute Adj FS

---

## Section IX: Registration Transfer Limits

### Range Transfer Limits

| GFT Type | Transfer Limit |
|----------|---------------|
| **One-plot** | แสดงบน GFT เป็น red numbered elevations |
| **Two-plot** | ระหว่างสอง ranges ที่ใช้ plot |
| **Multi-plot (≥3)** | ยกเลิก — valid ทุก range สำหรับ charge นั้น |

### Deflection Transfer Limits

| Chart Range | Limit |
|-------------|-------|
| ≤ 10,000m | ±400 mils (L/R) จาก gun-known point line |
| > 10,000m | ±400 mils ถึง known point; จากนั้น ±4,000m laterally |

- สามารถหา corrections ทั่ว 6,400 mils โดยใช้ **[[ch11-meteorological-techniques|8-direction met technique]]**

### High-Angle Transfer Limits (Table 10-19)

| Weapon | Charge Registered | Transfer Limits |
|--------|------------------|----------------|
| 105mm | CHG 1–5 | All ranges, charges 1–5 |
| 105mm | CHG 6 | ±1,500m, CHG 6 only |
| 105mm | CHG 7 | ±1,500m (±2,000m if reg range > 10,000m), CHG 7 only |
| 155mm | M231 CHG 1 | All ranges |
| 155mm | M231 CHG 2 / M232A1 CHG 3,4,5 | ±1,500m, same charge only |

---

## Section X: Transfer of GFT Settings

### เงื่อนไขการโอน GFT Setting

1. Common survey ระหว่าง positions
2. Azimuth of fire (octant) เดียวกัน
3. สามารถ correct for MVVs ของ registered lot

### Non-Registering Unit (Table 10-20, 14 Steps)

```
DIFF MVV = BASE PIECE MVV − REGISTERING PIECE MVV
MV RG CORR = DIFF MVV × TFT F Col 10/11 @ reg range  (same sign as TFT)
NEW TOT RG CORR = MV RG CORR + TOT RG CORR

New Adj EL จาก new range corresponding to new total range corr

MV FS CORR = DIFF MVV × TFT J Col 2/3 @ new adj FS  (same sign as TFT)
NEW TOT FS CORR = MV FS CORR + TOT FS CORR
New Adj FS = FS @ new adj EL + new tot FS corr

TOT DF CORR = Drift @ new adj EL → GFT DF CORR = Step 1 (GFT DF Corr)
```

**UCARET บันทึก**: Unit = non-registering unit; Charge/Lot/Range/EL/TI = updated values

### ตัวอย่าง GFT Transfer

Battery A (registering): MVV = −1.6 m/s; GFT: RG 9680 EL 293 TI 27.1 TOT DF CORR L2  
Battery C (non-registering): Base piece MVV = −7.7 m/s

```
DIFF MVV      = −7.7 − (−1.6) = −6.1 → D 6.1
MV RG CORR    = 6.1 × 20.4 = 124 ≈ +120m
NEW TOT RG    = +160 + 120 = +280m  → New Rg @ Adj EL = 9960, New Adj EL = 299
MV FS CORR    = 6.1 × (−0.037) = −0.2
NEW TOT FS    = −0.2 + (−0.2) = −0.4
New Adj FS    = FS @ EL 299 + (−0.4) = 27.8
Battery C GFT: RG 9680 EL 299 TI 27.8  GFT DF CORR R7  TOT DF CORR L2
```

---

## Section XI: Radar Registration

### Radar Characteristics

| Item | Detail |
|------|--------|
| **Radars** | AN/TPQ-36, Q-37, Q-53 |
| **Modes** | Hostile fire (primary) / Friendly fire (secondary) — ไม่สามารถทำงานพร้อมกัน |
| **Mission types** | MD, MI, AA (HB reg), AD, AI (MPI reg) |
| **Buffer** | 6 friendly fire buffers; เมื่อเต็ม → round เก่าถูก replace |
| **Min obs distance** | Q-36: 750m; Q-37: 3,000m; Q-53: 3,000m |
| **Max rounds** | ≤10 rounds; ยิงทุก 30 วินาที; Angle T < 1,000 mils |

### Aspect Angle (for Orienting Point)

- **< 1,200 mils**: valid (optimum 800 mils)
- **> 1,200 mils**: tracking probability ลดลง
- **1,300–1,600 mils**: tracking undefined

### 6 Steps — Conduct of Radar Registration

1. Select orienting point
2. Orient radar (FDC initiates MTO; radar uses DA Form 5310 Radar Friendly Fire Log)
   - MTO includes: "OBSERVE HIGH-BURST REGISTRATION FOR [unit call sign]"
   - MTO always includes: "**REPORT WHEN READY TO OBSERVE**"
3. Determine firing data (same as HB/MPI registration)
4. Fire HB or MPI registration (BRAMC; radar responds: "AT MY COMMAND, REQUEST SPLASH, READY TO OBSERVE, OVER")
5. Determine MBL (radar reports grid + altitude each burst → FDO selects useable rounds → average = MBL)
6. Determine chart data and registration corrections (same procedures as manual HB/MPI)

### Radar Advantages / Disadvantages

| Advantages | Disadvantages |
|-----------|--------------|
| Single observer (radar only) | Exposes radar to enemy detection |
| Less survey + comms required | Keeps radar from primary mission |
| Usable in poor visibility | May require radar reposition |
| Direct MBL grid + altitude | |

### M795 Family Registration

- Register with M795 or M1122 projectile → apply corrections to AR-2 GFT supplementary scales
- Alternative (M483A1): register with M107 → apply to M483A1 scale on AM-3 GFT

---

## Section XII: High-Angle Registration

### Characteristics

HA impact registration = same as low-angle with 3 exceptions:
1. Large CAS → **successive approximation** required for true adjusted elevation
2. HA GFT setting applied differently (range gauge line parallel to MHL)
3. HA transfer limits มีขนาดเล็กกว่า (ดู Table 10-19)

### True Site / True Adjusted Elevation (Table 10-11, 10 Steps)

ใน HA fire, CAS ขนาดใหญ่ทำให้ false site → ต้องหา True Site ด้วย successive approximation:

```
Step 1: Adj QE − Site fired = First Apparent EL
Step 2: 10-mil site factor @ First App EL
Step 3: First App Site = (∠SI ÷ 10) × 10-mil site factor   (nearest 1 mil)
Step 4: If First App Site within 1 mil of Site fired → True Site; else continue
Step 5: Adj QE − First App Site = Second App EL
Step 6: 10-mil site factor @ Second App EL
Step 7: Second App Site = (∠SI ÷ 10) × 10-mil site factor
Step 8: If within 1 mil of previous site → True Site; else repeat steps 5-8
Step 9: True Adj EL = Adj QE − True Site
Step 10: Record HA GFT setting on ROF
```

---

## ความสัมพันธ์กับโปรแกรม FDC

- **SHD computation**: คำนวณ SHD จาก known point grid อัตโนมัติ
- **DHD recording**: บันทึก adjusted data เมื่อ precision achieved หรือ MBL determined
- **Total corrections (Lazy Z)**: SHD − DHD → store เป็น GFT setting ใน FiringUnit record
- **Lazy Z diagram layout**: top = RG @ ELEV (`lazyZ.rangeAtAdjEl`); left = CHT RG (`dhd.range`). UCARET label ใช้ CHT RG (left = `dhd.range`), ไม่ใช่ RG @ ELEV (top)
- **GFT setting application**: apply K, FS Corr, DF Corr อัตโนมัติใน subsequent missions
- **Transfer limits**: ตรวจสอบ range + deflection transfer limits → alert เมื่อ target เกิน
- **CAS correction**: ถ้า VI > 100m → trigger Table 10-10 computation โดยอัตโนมัติ
- **HA true site**: successive approximation loop จนกว่า convergence (tolerance 1 mil)
- **Non-registering GFT transfer**: Table 10-20 workflow; input = diff MVV → output = new GFT setting
- **Assurance table**: แสดง % confidence ตามจำนวน rounds ที่ยิง

---

## ดูเพิ่มเติม

- [[ch01-gunnery-problem|Ch.1 The Gunnery Problem (Five Requirements)]]
- [[ch06-chart|Ch.6 Firing Chart (Observed Chart, Polar Plot)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (GFT Setting, Table F/G)]]
- [[ch08-site|Ch.8 Site (True Adj EL, CAS correction)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (adjust-fire procedures)]]
- [[ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques (Concurrent Met, 8-Dir Met)]]
- [[ch12-terrain-gun-position-corrections|Ch.12 TGPC (Position Constants)]]
