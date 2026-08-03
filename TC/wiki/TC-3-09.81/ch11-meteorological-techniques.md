# Ch.11 — Meteorological Techniques

## Section I: Principles

**Met Techniques** = การคำนวณ corrections สำหรับ nonstandard conditions ทางคณิตศาสตร์ เพื่อให้ได้ first round FFE โดยไม่ต้อง adjust

### Standard Conditions (Figure 11-1)

| หมวด | Condition |
|------|-----------|
| **Weather** | Air Temp 100% (59°F); Air Density 100% (1,225 gm/m³); No Wind |
| **Position** | Gun, Target, MDP at same altitude; Accurate Range; No Earth Rotation |
| **Material** | Standard weapon/projectile/fuze; Prop Temp 70°F; Level Trunnions; FTMV; No Drift |

---

## Five Steps to Improve Firing Data (Table 11-1)

| ขั้น | Action |
|------|--------|
| **1** | Round bursts ที่ known point ([[ch10-registration|precision reg]] หรือ MBL จาก HB/MPI) |
| **2** | Determine SHD and DHD: **SHD** = data ถ้า standard; **DHD** = data ที่ยิงจริง (nonstandard) |
| **3** | TOTAL CORR = DHD − SHD → GFT setting; **TOTAL CORR = MET CORR + POS CONSTANTS** |
| **4** | Isolate position constants (concurrent met): **POS CONSTANTS = TOTAL CORR − MET CORR** |
| **5** | Update total corrections (subsequent met): **NEW TOTAL CORR = NEW MET CORR + POS CONSTANTS** |

^five-steps-met

### Met Corrections vs. Position Constants

**Met Corrections** — measurable nonstandard conditions:
- Weather (air temp, density, wind)
- Muzzle velocity variation (MVV)
- Propellant temperature
- Projectile square weight
- Rotation of the earth
- Vertical interval (CAS/complementary range)
- Drift

**Position Constants** — difficult to identify, small magnitude, relatively constant:
- Met errors not measured
- Unknown survey errors
- Firing chart construction errors
- Unknown MV errors
- Human error during registration
- **3 position constants**: Position Deflection Correction, Position Velocity Error, Position Fuze Correction

### Transfer of Position Constants

เงื่อนไข:
- **Common survey** ระหว่าง transferring units (ทุก FSA orient direction + location เดียวกัน)
- Position DF correction → transfer ถ้า common survey
- Position VE → transfer ถ้า common survey (constant สำหรับ projectile family)
- Position fuze correction → transfer ถ้า same fuze lot

**Subsequent Met Applications:**
- Eight-direction met
- Met to a target
- Met to a met check gauge point
- Met + VE

---

## Section II: Met Messages

### ประเภท

| ประเภท | ใช้โดย |
|--------|--------|
| **Computer Met Message** | Artillery computer systems (FDC) |
| **Target Acquisition Met Message** | Weapon locating radars (TAB) |

> Ballistic met message ไม่ใช้แล้วใน field artillery — ต้องแปลงจาก computer met message

### Computer Met Message — DA Form 3677

#### Introduction (4 Groups)

| Field | Content |
|-------|---------|
| **METCM Q** | Identification: METCM + Octant number |
| **Octant** | 0=N 0-90°W, 1=N 90-180°W, 2=N 180-90°E, 3=N 90-0°E, 5-8=South equivalents, 9=location coded |
| **Location** | L₃L₂L₁ = latitude (tens/units/tenths degrees); L₃L₂L₁ = longitude (tens/units/tenths) |
| **Date (YY)** | Day of month |
| **Time G₀G₀G₀** | GMT in tens/units/tenths of hours (138 = 13.8 hours = 1348Z) |
| **Duration (G)** | Hours valid (US = always 0 — ไม่ predict duration) |
| **Station Height (hhh)** | MDP altitude above sea level (10s of meters; 036 = 360m) |
| **MDP Pressure (P₃P₂P₁P₀)** | Atmospheric pressure in mb (974 mb; ถ้า > 999mb ตัดหลักแรก) |

#### Body — Zone Lines (00–26)

แต่ละ line = **2 eight-character groups** (ZZdddFFF TTTTPPPP):

| Field | Content |
|-------|---------|
| **ZZ** | Zone number (00=surface, 01=0-200m, 02=200-500m, ..., 26=19,000-20,000m) |
| **ddd** | Wind direction (tens of mils true azimuth; 329 = 3290 mils) |
| **FFF** | Wind speed (knots; 003 = 3 knots) |
| **TTTT** | Air temperature (1/10°K; 3060 = 306.0°K) |
| **PPPP** | Air pressure (millibars; 0974 = 974 mb) |

#### Zone Number Codes

| Line | Height Above MDP |
|------|-----------------|
| 00 | Surface |
| 01 | 0–200m |
| 02 | 200–500m |
| 03 | 500–1,000m |
| 04 | 1,000–1,500m |
| 05 | 1,500–2,000m |
| 06 | 2,000–2,500m |
| 07 | 2,500–3,000m |
| 08 | 3,000–3,500m |
| 09 | 3,500–4,000m |
| 10 | 4,000–4,500m |
| 11 | 4,500–5,000m |
| 12 | 5,000–6,000m |
| 13 | 6,000–7,000m |
| ... | ... |
| 26 | 19,000–20,000m |

---

## Met Message Checking Procedures

### Line-to-Line Errors (Figure 11-6)

| สิ่งที่ต้องตรวจ | เกณฑ์ |
|----------------|--------|
| Wind direction change | > 1,000 mils = suspect (โดยเฉพาะถ้า speed ≤ 10 knots) |
| Wind speed change | > 10 knots = suspect |
| Temperature change | > 20°K = suspect |
| Pressure | ต้องลดลงต่อเนื่อง — ถ้าเพิ่ม = error |

### Time Validity

ต้องขอ met ใหม่เมื่อ:
- เข้า firing position ครั้งแรก
- เคลื่อนที่ > 4 km (target area เดิม)
- Direction of fire เปลี่ยน > 800 mils จาก target เดิม
- สภาพอากาศเปลี่ยนอย่างมีนัย (storm front, temperature swing)
- Transition periods (dawn/dusk)

> โดยทั่วไปขอ met ใหม่ทุก 2–4 ชั่วโมง; battalion FDC สามารถให้ได้ทุก 30 นาที

---

## Section II: Derivation of Ballistic Data

### การแปลง Computer Met → Ballistic Data

```
Air Temp % of Std = (Air Temp @ CM line#) / (Std Air Temp @ ballistic line#) × 100%

Air Density % of Std = [(Air Pressure @ CM line# × 0.34836764) / (Air Temp @ CM line#)]
                       / (Std Air Density @ ballistic line#) × 100%
```

- **0.34836764** = conversion factor millibars → kg/m³
- ผลลัพธ์ expressed to nearest 0.1%

### Atmospheric Structure (Figure 11-7)

Computer met และ ballistic met ใช้ line number structures ต่างกัน:

| Computer Met Line | Ballistic Met Line | Height Coverage |
|------------------|--------------------|-----------------|
| 00 | 00 | Surface |
| 01 | 01 | 0–200m |
| 02 | 02 | 200–500m |
| 03 | 03 | 500–1,000m |
| 04 | 04 | 1,000–1,500m |
| 05 | 05 | 1,500–2,000m |
| 06 | 06 | 2,000–2,500m |
| 07 | 06 | 2,500–3,000m |
| 08 | 07 | 3,000–4,000m |
| 09–10 | 08 | 3,500–5,000m |
| 12–13 | 09 | 5,000–7,000m |
| 14–15 | 10 | 7,000–9,000m |
| 16–17 | 11 | 9,000–11,000m |
| 18–19 | 12 | 11,000–13,000m |
| 20–21 | 13 | 13,000–15,000m |
| 22–23 | 14 | 15,000–17,000m |
| 24–25 | 15 | 17,000–19,000m |

### Standard Conditions per Ballistic Line (Figure 11-8)

| Line | Std Temp (°K) | Std Density (kg/m³) |
|------|--------------|---------------------|
| 00 | 288.2 | 1.2250 |
| 01 | 287.5 | 1.2133 |
| 02 | 285.9 | 1.1844 |
| 03 | 283.3 | 1.1392 |
| 04 | 280.0 | 1.0846 |
| 05 | 276.8 | 1.0320 |
| 06 | 271.9 | 0.9569 |
| 07 | 265.4 | 0.8632 |
| 08 | 258.9 | 0.7768 |
| 09 | 252.4 | 0.6971 |
| 10 | 242.7 | 0.5895 |
| 11 | 229.7 | 0.4664 |
| 12 | 218.3 | 0.3612 |
| 13 | 216.7 | 0.2655 |
| 14 | 216.7 | 0.1937 |
| 15 | 216.7 | 0.1413 |

### Density Weighting Factors (Figure 11-9)

| Lines | Weighting Factor |
|-------|-----------------|
| 00–03 | 1.0000 |
| 04 | 0.9945 |
| 05 | 0.9978 |
| 06 | 1.0162 |
| 07 | 1.0025 |
| 08 | 0.9663 |
| 09 | 1.0272 |

> Lines 10+ ไม่มี weighting factors — ความแม่นยำลดลงอย่างมีนัย

---

## Section III: Concurrent Met Technique

**วัตถุประสงค์**: isolate position constants โดยหัก met corrections ออกจาก total corrections

**แบบฟอร์ม**: DA Form 4200 (Met Data Correction Sheet)

### สองวิธี

| วิธี | ขั้นตอน | ลักษณะ |
|------|---------|--------|
| **Vowel Rule** (Table 11-2, 13 steps) | คำนวณ complete หลังดึงข้อมูลแต่ละ table | กระชับกว่า |
| **RATT Rule** (Table 11-3, 26 steps) | Record → Apply → Transfer → Tables | เป็นระบบ, ใช้สอนได้ง่ายกว่า |

---

### Concurrent Met — Detailed Computation (Table 11-4)

#### Step 1: Known Data จาก Registration

| Sub | Reference | ค่า |
|-----|-----------|-----|
| 1a | Charge | 1L |
| 1b | Line through Adj QE block | (line) |
| 1c | Chart range (both blocks) | 5140 |
| 1d | Latitude nearest 10° | 34°N → **30°N** |
| 1e | Btry Alt (nearest 1m/10m) | 355~360 |
| 1f | Target/Burst Alt (nearest 1m) | 376 |
| 1g | Direction of Fire | Common DF − Chart DF = Change in DF; Az Fire + Change in Az = Dir of Fire (0395~**0400**) |
| 1h | TOT DF CORR | L9; **TOT DF CORR − MET DF CORR = POS DF CORR** |
| 1i | Projectile weight | 3[] (std = 4[]) |
| 1j | MVV | −7.7; **VE − MVV = POS VE** |
| 1k | Propellant temp | +82°F |
| 1l | MV Unit Correction block | แบ่งครึ่งด้วยเส้นทแยง |
| 1m | Lazy Z | Range 5140 / Adj EL 348 / Adj FS 19.6; TOT RG +240; TOT FS −0.9 |
| 1n | TOT RG CORR | +240 (top block); line bottom |
| 1o | TOT FS CORR | −0.9 (top block); line bottom |
| 1p | FS ~ ADJ EL | 20.5 ≈ **20** (nearest whole FS increment) |

#### Step 2: Met Line Number (Table B)

```
VI = TGT ALT − BTRY ALT = 376 − 355 = 21 ≈ 0 (nearest 100m)
Enter Table B: Chart Range 5140≈5100, VI = 0
Line Number = 02
```

#### Step 3: Convert Computer Met to Ballistic Data

```
CM line 02 corresponds to ballistic line 02:
  Std Temp = 285.9°K;  Std Density = 1.1844 kg/m³

Extract CM line 02: Air Temp = 288.2°K; Air Pressure = 939 mb

Air Temp % = (288.2 / 285.9) × 100% = 100.8%
Air Density % = (939 × 0.34836764 / 288.2) / 1.1844 × 100% = 95.8%
Weighting factor (line 02) = 1.0000
Weighted density = 95.8% × 1.0000 = 95.8%
```

Record on DA Form 4200: MDP alt 550; wind dir 5900; wind speed 17; air temp 100.8; air density 95.8

#### Step 4: Δh and Chart Direction of Wind

```
ALT BTRY 360 − ALT MDP (550) = BTRY (BELOW) MDP: −190

DIR OF WIND 5920≈5900 − DIR OF FIRE 0400 = 5500 = CHART DIR OF WIND
(Add 6400 if Dir of Wind < Dir of Fire)

Wind speed 17 → record in CROSS WIND and RANGE WIND blocks
```

#### Step 5: Complementary Range (Table B)

```
Entry: Range 5100, VI = 0 → COMP RG = 0
ENTRY RG = COMP RG + CHART RG = 0 + 5140 = 5140 ≈ 5100
```

#### Step 6: Wind Components (Table C)

```
Chart Dir of Wind = 5500:
  Cross Wind component = L0.77 per knot
  Range Wind component = H0.63 per knot
  CW = L0.77 × 17 = L13 knots
  RW = H0.63 × 17 = H11 knots
```

#### Step 7: Temp/Density Corrections (Table D)

```
Entry: Δh = −190
  DT correction = +0.4; DD correction = +1.9
  AIR TEMP:    100.8 + 0.4 = 101.2 (CORRECTED VALUE)
  AIR DENSITY:  95.8 + 1.9 = 97.7  (CORRECTED VALUE)
```

#### Step 8: Propellant Temp (Table E)

```
Entry: +82°F → CHANGE TO MV FOR PROP TEMP = +0.6 m/s
```

#### Step 9: Variations from Standard

| Known Value | Standard | Direction | Variation |
|-------------|---------|-----------|-----------|
| RW = H11 | 0 | I (increase) | +11 |
| AT = 101.2% | 100% | I (increase) | +1.2 |
| AD = 97.7% | 100% | D (decrease) | −2.3 |
| PW = 3[] | 4[] | D (decrease) | −1 sq |

#### Step 10: Unit Corrections from Table F (Entry Range 5100)

| Col | Data | Value |
|-----|------|-------|
| 8 | Drift | L7.3 |
| 9 | Crosswind | 0.20 per knot |
| 10 | MV decrease | +26.6 m/range per m/s |
| 11 | MV increase | −21.3 |
| 12 | Head wind | +6.9 per knot |
| 14/15 | AT dec/inc | −4.4 / — |
| 16/17 | AD dec/inc | −6.3 / — |
| 18/19 | PW dec/inc | −29.0 / — |

```
CW correction = 0.20 × L13 = L2.6
Multiply all variations × unit corrections → PLUS/MINUS columns
```

#### Step 11: Earth Rotation (Table H)

```
Entry: Range 5100 (nearest 500m), Dir of Fire 0395 → nearest 200 mils [0400]
Correction @ 0° lat = −7m; Latitude factor @ 30°N = 0.87
Rotation range corr = −7 × 0.87 = −6.1 ≈ recorded on ROTATION line
```

#### Step 12: Met Range Correction

```
Total PLUS column − Total MINUS column = MET RANGE CORRECTION = +21m
```

#### Steps 13–16: ΔV, VE, Position VE

```
ΔV RANGE CORRECTION = TOT RG CORR − MET RG CORR = +240 − +21 = +219

ΔV = ΔV RG CORR ÷ MV UNIT CORR (use increase factor: +26.6)
   = +219 ÷ (+26.6) = −8.2 m/s  (sign OPPOSITE the MV unit correction)

VE = ΔV − CHANGE TO MV FOR PROP TEMP = −8.2 − (+0.6) = −8.8 m/s

POS VE = VE − MVV = −8.8 − (−7.7) = −1.1 m/s  (circle)
```

#### Step 17: Earth Rotation — Azimuth (Table I)

```
Latitude 30°N; Entry range 5100 (nearest 500m), Dir of Fire 0395 → [0400]
Rotation azimuth correction = L0.6 mils
```

#### Step 18–19: Met and Position Deflection Corrections

```
MET DEFL CORR = ROTATION L0.6 + DRIFT L7.3 + CROSSWIND L2.6 = L10.5 ≈ L10

POS DF CORR = TOT DF CORR − MET DF CORR = L9 − L10 = R1  (circle)
```

#### Steps 20–22: Fuze Corrections (Table J)

```
Entry: FS ~ ADJ EL = 20 (nearest whole FS increment)
  Col 2 (ΔV dec):  −0.054
  Col 4 (RW head): −0.009
  Col 6 (AT inc):  +0.008
  Col 8 (AD dec):  +0.008
  Col 10 (PW dec): +0.071

Multiply variations × unit corrections → MET FUZE CORRECTION = −0.4

POS FUZE CORRECTION = TOT FUZE CORR − MET FUZE CORR = −0.9 − (−0.4) = −0.5  (circle)
```

### DA Form 4200 Sections Summary

| Section | Content |
|---------|---------|
| **BATTERY DATA** | Charge, Adj QE, chart range, latitude, Btry alt, TGT alt, dir of fire, TOT DF CORR, proj weight, MVV, prop temp |
| **MET MESSAGE** | Met message identification, Δh correction, corrected values |
| **WIND COMPONENTS AND DEFLECTION** | Direction of fire, chart dir of wind, CW/RW components; ROTATION, DRIFT, CROSSWIND corrections; MET DEFL CORR; POS DF CORR |
| **MET RANGE CORRECTION** | Known values, standard values, variations, unit corrections (PLUS/MINUS), met range correction |
| **COMPUTATION OF VE** | Lazy Z, prop temp effect, ΔV, VE, POS VE |
| **MET FUZE CORRECTION** | ΔV/RW/AT/AD/PW variations × Table J corrections; MET FUZE CORR; POS FUZE CORR |

---

## Section IV: Subsequent Met Applications

**วัตถุประสงค์**: เมื่อ met message ใหม่มาถึง — อัพเดต total corrections โดยใช้ position constants เดิม + met corrections ใหม่ โดยไม่ต้อง register ใหม่

```
NEW TOTAL CORR = NEW MET CORR + POS CONSTANTS (เดิม)
```

**สี่เทคนิคหลัก**:
1. **Met to Met Check Gauge Point** — ขยาย GFT setting ไปยัง range ใหม่
2. **Eight-Direction Met** — pre-compute corrections ทั้ง 8 ทิศทางยิง
3. **Met to a Target** — คำนวณ corrections ตรงสำหรับ target เดี่ยว
4. **Met+VE** — ใช้ met ร่วมกับ velocity error จาก radar/chronograph

---

### Subsection A: Met to Met Check Gauge Point (Table 11-5)

**วัตถุประสงค์**: สร้าง GFT setting ที่ gauge point range ใหม่ เพื่อขยาย transfer range นอกเหนือจาก one-plot GFT (±1,500m ปกติ)

**ข้อมูลที่ต้องการ**:
- Position constants จาก concurrent met เดิม
- Met message ใหม่
- Check gauge point range (ไกลสุดจาก registration chart range)

#### ขั้นตอน (Table 11-5 — 17 ขั้นหลัก)

**ขั้น 1: บันทึก Position Constants จาก Concurrent Met**

| ค่า | ตัวอย่าง |
|-----|--------|
| POS DF CORR | R1 |
| POS VE | −1.1 m/s |
| POS FUZE CORR | −0.5 sec |

**ขั้น 2: ข้อมูล Known สำหรับ Check Gauge Point**

| รายการ | ค่า |
|--------|-----|
| Chart Range (check gauge point) | 5,480 m |
| Charge | 1 |
| Adj QE (from GFT @ 5,480m) | (อ่านจาก TFT) |
| Met Line Number (Table A) | 02 |
| Dir of Fire | 5300 mils |

**ขั้น 3-5: แปลง Met Message ใหม่ → % ของ Standard**

```
Air Temp % = (CM Air Temp / Std Air Temp @ line) × 100
Air Density % = (Pressure × 0.34836764 / CM Temp) / Std Air Density @ line × 100
Weighted AD % = AD % × Density Weighting Factor
```

ตัวอย่าง:
- CM Temp 269.3 K → AT% = 94.2%
- Pressure 963 mb → AD% = 105.2% → weighted = 105.2%

**ขั้น 6: Table D — Δh Correction**

```
Δh = BTRY ALT − MDP ALT
```

- ตัวอย่าง: BTRY 400m − MDP 290m = +110m
- DT correction: −0.2% → AT = 94.0%
- DD correction: −1.1% → AD = 104.1%

**ขั้น 7-8: Wind Components (Tables C + F)**

```
Chart Dir of Wind = Dir of Wind − Dir of Fire (+6400 if negative)
```

- ตัวอย่าง: Dir of Wind 4800 − Dir of Fire 5300 = −500 → +6400 = 5900
- Table C @ 5900 → CW L0.88, RW H0.47 (per 1-knot wind)
- Wind speed 24 knots → CW = L0.88 × 24 = **L21 mils** (azimuth corr)
- RW = H0.47 × 24 = H11.3 knots

**ขั้น 9: MET DEFL CORR**

```
MET DEFL CORR = ROTATION + DRIFT + CROSSWIND
```

| Component | ค่า |
|-----------|-----|
| Earth Rotation (Table H/I) | L0.8 |
| Drift (Table F Col 8) | L8.3 |
| Cross Wind (CW × TFT Col 9) | L4.4 |
| **MET DEFL CORR** | **L13.5 ≈ L14** |

**ขั้น 10: TOT DF CORR และ GFT DF CORR**

```
TOT DF CORR = POS DF CORR + MET DEFL CORR
GFT DF CORR = TOT DF CORR − DRIFT
```

| รายการ | ค่า |
|--------|-----|
| POS DF CORR | R1 |
| MET DEFL CORR | L14 |
| **TOT DF CORR** | **L13** |
| DRIFT @ Adj EL | L9 |
| **GFT DF CORR** | **L4** |

**ขั้น 11-13: ΔV และ MET RANGE CORR**

```
ΔV = POS VE + MVV
ΔV RG CORR = ΔV × MV UNIT CORR (ใช้ sign ตรงข้าม TFT factor)
```

| รายการ | ค่า |
|--------|-----|
| POS VE | −1.1 m/s |
| MVV | −6.3 m/s |
| **ΔV** | **−7.4 m/s** |
| MV UNIT CORR (Col 10, DEC) | 28.5 m per 1 m/s |
| **ΔV RG CORR** | **−7.4 × 28.5 = −211 → +211m** (sign ตรงข้าม) |

**MET RANGE CORR** = ผลรวมของ RW + AT + AD corrections จาก Table F:
- RW H11.3 × Col 12 = −... 
- AT var × Col 14/15; AD var × Col 16/17
- ตัวอย่างผลรวม: **+210m**

```
TOTAL RG CORR = MET RG CORR + ΔV RG CORR
             = +210 + +222 = +432 ≈ +430m
```

**ขั้น 14-15: Lazy Z → Adj EL และ Adj FS**

```
Entry Range = Chart Range + TOTAL RG CORR
            = 5,480 + 430 = 5,910m
```

- EL @ 5,910m (TFT Col 2) = **397 mils**
- FS @ EL 397 (TFT Col 3, M767) = **23.1 sec**

**MET FUZE CORR** = ΔV/RW/AT/AD/PW × Table J corrections:
- ตัวอย่าง: **MET FUZE CORR = −0.9 sec**

```
TOT FUZE CORR = POS FUZE CORR + MET FUZE CORR
              = −0.5 + (−0.9) = −1.4 sec

ADJ FS = FS @ Adj EL + TOT FUZE CORR
       = 23.1 − 1.4 = 21.7 sec
```

**ขั้น 16-17: GFT Setting ที่ Check Gauge Point**

```
GFT A CHG 1 LOT A/L  RG 5480  EL 397  TI 21.7 (M767)
TOT DF CORR L13  GFT DF CORR L4
```

สรุป UCARET ที่ check gauge point:
- **U**: GFT A (same unit)
- **C**: CHG 1
- **A**: LOT A/L (combined with registration lot)
- **R**: 5,480m
- **E**: 397 mils
- **T**: 21.7 sec (M767); GFT DF CORR L4; TOT DF CORR L13

---

### Subsection B: Eight-Direction Met

**วัตถุประสงค์**: pre-compute met corrections สำหรับ 8 ทิศทางยิง (0-7) ล่วงหน้า — ลดเวลาคำนวณระหว่าง mission

**หลักการ**:
- คำนวณ MET DEFL CORR, MET RG CORR, MET FUZE CORR สำหรับแต่ละทิศทาง
- Position constants เดียวกันทุกทิศทาง
- เมื่อ mission มาถึง: เลือก sector ที่ใกล้ dir of fire มากที่สุด → apply corrections

**ขั้นตอน**:
1. ใช้ met message ปัจจุบัน
2. คำนวณ Chart Dir of Wind สำหรับแต่ละ Dir of Fire (0, 800, 1600, 2400, 3200, 4000, 4800, 5600)
3. หา CW/RW components จาก Table C
4. คำนวณ MET CORR ทั้งหมดต่อทิศทาง
5. บันทึกลงใน Eight-Direction Met worksheet

**ข้อจำกัด**:
- ต้องอัพเดตทุกครั้งที่ met message ใหม่มา
- ไม่เหมาะกับ met ที่เปลี่ยนเร็ว

---

### Subsection C: Met to a Target

**วัตถุประสงค์**: คำนวณ met corrections โดยตรงสำหรับ target เฉพาะเจาะจง — ใช้ผสมกับ position constants

**ความแตกต่างจาก Concurrent Met**:
- Concurrent Met ใช้ registration chart range เป็น basis
- Met to a Target ใช้ **actual target range** เป็น basis → ลด interpolation error

**ขั้นตอน**:
1. คำนวณ chart range ถึง target จริง
2. หา met line number (Table A) ที่ target range
3. คำนวณ MET CORR เหมือน concurrent met แต่ใช้ target range
4. TOTAL CORR = POS CONSTANTS + MET CORR (ที่ target range)
5. Apply TOTAL CORR → firing data สำหรับ target

---

### Subsection D: Met + VE

**วัตถุประสงค์**: รวม met corrections กับ velocity error ที่วัดได้โดยตรง (radar, chronograph, registration) — ให้ผลแม่นยำกว่า met เพียงอย่างเดียว

**VE Sources**:
| แหล่ง | วิธี |
|-------|------|
| **Radar** | Doppler radar วัด muzzle velocity โดยตรง |
| **Chronograph** | วัด MV จาก rounds ที่ยิง |
| **Registration** | คำนวณ VE จาก firing data ที่ achieve registration |

**สูตรหลัก**:

```
ΔV (total) = VE + change to MV for prop temp
POS VE = VE − MVV
```

**การนำไปใช้**:
- เมื่อได้ VE ใหม่จาก radar: อัพเดต POS VE = new VE − MVV
- MET CORR ยังคงคำนวณตาม met message ปกติ
- TOTAL RG CORR = MET RG CORR + ΔV RG CORR (จาก VE ใหม่)

---

## Section V: Quick Reference — Subsequent Met Formulas

| รายการ | สูตร |
|--------|------|
| NEW ΔV | POS VE + MVV (new) |
| ΔV RG CORR | ΔV × MV UNIT CORR (sign ตรงข้าม TFT factor) |
| TOTAL RG CORR | MET RG CORR + ΔV RG CORR |
| Entry Range (Lazy Z) | Chart Range + TOTAL RG CORR |
| TOT FUZE CORR | POS FUZE CORR + MET FUZE CORR |
| ADJ FS | FS @ Adj EL + TOT FUZE CORR |
| TOT DF CORR | POS DF CORR + MET DEFL CORR |
| GFT DF CORR | TOT DF CORR − DRIFT @ Adj EL |

^subsequent-met-formulas

---

## ความสัมพันธ์กับโปรแกรม FDC

- **Concurrent Met**: ต้องการ DA Form 4200 logic — Table C, D, F, H, I, J per charge/range
- **POS CONSTANTS**: ต้องเก็บต่อ battery/charge หลัง concurrent met solve
- **Subsequent Met**: อัพเดต met corrections อัตโนมัติเมื่อ new met message มา — POS CONSTANTS คงที่
- **Eight-Direction Met**: pre-compute grid ต่อ sector สำหรับ FDC ที่รับ mission หลายทิศทางพร้อมกัน
- **Met+VE**: integrate radar MV input → อัพเดต [[ch04-mv-management|POS VE]] → recompute firing data

---

## ดูเพิ่มเติม

- [[ch04-mv-management|Ch.4 MV Management (MVV, VE, Propellant Temp)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (Table C/D/E/F/H/I/J)]]
- [[ch08-site|Ch.8 Site (Complementary Range)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (MTO, corrections)]]
- [[ch10-registration|Ch.10 Registration (Position Constants, GFT Setting)]]


