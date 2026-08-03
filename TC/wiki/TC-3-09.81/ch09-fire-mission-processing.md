# Ch.9 — Fire Mission Processing

## Section I: Duties and Record of Fire

### การไหลของข้อมูล (Figure 9-1)

```
FO ([[ch05-fire-mission-messages|Call for Fire]]) → FDC (COMPUTER) → HOWITZER ([[ch05-fire-mission-messages|Fire Commands]])
                                    ↑
                          FDO ([[ch05-fire-mission-messages|Fire Order]])
                          HCO (CHT RG, CHT DF, ∠T)
                          VCO (SITE)
```

### Crew Duties — Table 9-1: Mission Processing

| Step | Who | Action |
|------|-----|--------|
| 1 | **RTO** | รับ CFF, authenticate, ประกาศ "Fire Mission" |
| 2 | **RTO** | อ่าน CFF 3-transmission; Computer/RTO บันทึกลง ROF |
| 2a | **HCO/VCO** | บันทึก target location, plot target, หา chart range + deflection |
| 2b | **FDO** | plot target บน situation map, ตรวจ FSCM, extract target altitude; ออก fire order |
| **VCO** | | บันทึก target altitude, คำนวณ site |
| 3 | **Computer/RTO** | บันทึก initial fire commands ถึง fuze |
| 3a | **RTO** | แต่ง + ส่ง MTO (FDO monitors) |
| 4 | **Computer** | ขอ chart data จาก HCO เริ่มด้วย "Range Alpha" |
| 4a | **HCO** | ประกาศ chart range: "Alpha Range, 5890" |
| 4b | **VCO** | ประกาศ "Check" (±30m) หรือ "Hold" |
| 4c | Computer วาง MHL บน GFT; ถ้า Hold → Chief ตรวจ |
| 4d | **HCO** | ประกาศ chart deflection: "Deflection 3286" |
| 4e | **VCO** | ประกาศ "Check" (±3 mils) หรือ "Hold" |
| 5 | **Computer** | คำนวณ El, FS, Df Corr, Df to fire, QE, Method of FFE |
| | **VCO** | ประกาศ site: "Site Alpha, Positive 4" |
| 6 | **Computer** | ตรวจ fire commands กับ FDO หรือ Chief (Check/Hold, Safe/Unsafe) |
| 7 | **Chief/Computer** | ส่ง fire commands ไปยัง howitzers |
| 8 | **Computer/RTO** | police the ROF |
| 8a | **HCO/VCO** | orient target grid บนชาร์ต, หา Angle T, รอ observer corrections |

---

## Section II: Elements of Firing Data

| Element | คำอธิบาย |
|---------|---------|
| **Shell** | [[ch16-ammunition\|กระสุน]]ที่ยิง — กำหนด [[ch07-firing-tables\|firing table]] ที่ใช้ |
| **Charge** | ปริมาณ propellant — เลือกตาม range + สถานการณ์ tactical |
| **Fuze** | ชนิด fuze — กระทบ elevation เมื่อยิง MT fuze |
| **Fuze Setting (FS)** | ค่า set บน MT/VT fuze — function of elevation; ดูจาก TFT/GFT |
| **Deflection** | = CHT DF + DF CORR — ส่งให้ howitzer |
| **Quadrant Elevation (QE)** | = EL + SI — มุมกระบอกปืนสุดท้าย |

### สูตรสำคัญ

```
DF CORR = DRIFT + GFT DF CORR
DF TO FIRE = CHT DF + DF CORR
QE = EL + SI
100/R = 100 / (RG_thousands × 1.0186)
20/R = 100/R ÷ 5   (nearest 1 mil)
VT FS = TOF expressed to whole second (vanish tenths, express down)
ΔFS/Δ10mHOB = from GFT ΔFS/Δ10MHOB scale (nearest 0.01)
```

^firing-data-formulas

---

## Section III: Recording Firing Data — DA Form 4504 (Record of Fire)

ROF = เอกสารทางกฎหมาย — บันทึกด้วยหมึกดำ, ครอบคลุม:
- Call for Fire
- การคำนวณ firing data
- ประวัติ ammo expenditure

### Blocks ของ DA Form 4504

#### Call for Fire Block (Figure 9-3)

| Item | ความหมาย |
|------|---------|
| Observer | Call sign ของ observer |
| AF/FFE/IS/S | Mission type (Adjust Fire, Fire for Effect, Immediate Suppression, Suppress) |
| Tgt | Target number |
| Grid | Grid + altitude (grid method) |
| Polar: Dir / Dis | Direction + Distance จาก observer (polar method) |
| U/D | Vertical shift correction (polar method) |
| VA | Vertical angle ± mils (polar method) |
| Shift: Dir / L/R / +/- / U/D | Known Point number, direction, lateral/range/vertical shift |
| Blank Space | Target description + method of fire control |

#### Upper Computational Space (Figure 9-4)

| Item | ความหมาย |
|------|---------|
| ∠Si÷10 | ∠SI/10 สำหรับ high-angle site |
| 10mSi | 10-mil site factor (high-angle) |
| Df Corr | Deflection correction |
| Rg | Chart range |
| Chart Df | Chart deflection |
| **ΔFS** | ΔFS/Δ10MHOB — บันทึกหลังจาก fuze ถูกยิงครั้งแรก |
| **100/R** | สำหรับเคลื่อน burst 100m laterally/vertically |
| **/R** | สำหรับเคลื่อน burst ระยะอื่น (ไม่ใช่ 100 หรือ 20m) |
| **20/R** | = 100/R ÷ 5 — เคลื่อน burst 20m |
| HOB Corr | Height of burst correction (time fuze) |
| SI | Site (signed ±) |
| El | Initial elevation |

#### Fire Order and Initial Fire Commands Block (Figure 9-5)

| Item | ความหมาย |
|------|---------|
| FIRE ORDER | บันทึก fire order |
| FM | วงกลม WARNING ORDER "FIRE MISSION" |
| MF | Pieces to follow / Pieces to fire / Method of fire |
| Sp Instr | Special instructions |
| Sh | Shell (ถ้าไม่ standard) |
| Lot | Ammunition lot |
| Chg | Charge |
| Fz | Fuze (ถ้าไม่ standard) |
| Ti | Fuze setting (MT/VT) |
| Df | Deflection to fire |
| QE | Quadrant elevation |
| in Eff | Method of fire for effect |
| Ammo Exp | Ammo expenditure (วงกลมเมื่อคำนวณ) |

#### Message to Observer Block (Figure 9-6)

| Item | ความหมาย |
|------|---------|
| MTO | ข้อความ MTO ที่ส่ง |
| ∠T | Angle T — บันทึก nearest 10m; ส่ง observer ถ้า ≥500m (nearest 100m) |
| PE_R | Probable Error in Range — ส่ง observer ถ้า ≥38m (area) หรือ ≥25m (precision/FPF) |
| TF | Time of Flight |

#### Fire Planning and Observer Subsequent Corrections Block (Figure 9-7)

| Item | ความหมาย |
|------|---------|
| Tgt | Target number (fire plan) |
| Location | Grid location (fire plan) |
| Priority | Priority target (check mark) |
| Firing Unit | Unit to fire |
| Dir, MF, Sh, Fz | Direction/MF/Shell/Fuze จาก observer |
| Dev | Deviation correction จาก observer |
| Rg | Range correction จาก observer |
| HOB Corr | Height of burst correction + FFE, EOM |

#### Subsequent Fire Commands Block (Figure 9-8)

| Item | ความหมาย |
|------|---------|
| MF, Sh, Chg, Fz | เปลี่ยนแปลง method of fire/shell/charge/fuze |
| FS Corr | Fuze setting correction (TI/VT) |
| Ti | Fuze setting |
| Chart Df | Chart deflection (หลัง observer corrections) |
| Df Corr ( ) | Deflection correction — low-angle = คงที่; **high-angle = drift แต่ละ adjustment + GFT DF Corr** |
| Df Fired | Deflection to fire |
| Chart Rg | Chart range |
| HOB Corr | Height of burst correction |
| SI ( ) | Site — ปกติคงที่ ถ้าไม่ recompute |
| El | Elevation |
| QE | Quadrant elevation |
| Exp / Type | Ammo expenditure + shell-fuze type |

#### Lower Computational Space and Administrative Blocks (Figure 9-9)

| Item | ความหมาย |
|------|---------|
| Btry | Firing unit |
| DTG | Date Time Group เมื่อเข้า FFE phase; โปรแกรม FDC ใช้ [[../../DTG|DTG Rule]] (`DDTTTTMMYY`) |
| Tgt | Target number |
| Replot Grid | Grid เมื่อ replot |
| Replot Alt | Altitude เมื่อ replot |

---

## Section IV: GFT Data Computation (Without GFT Setting) — Table 9-9

| Data | Entry Scale | Method |
|------|------------|--------|
| **Range** | Base scale (C scale) | MHL วางบน range |
| **100/R** | 100/R scale | MHL บน range → อ่าน nearest mil; หรือ = 100/(RG_thou × 1.0186) |
| **Elevation** | Elevation scale | MHL บน range → อ่าน nearest mil |
| **Drift** | Drift scale | MHL บน elevation → อ่าน nearest mil (always "L" correction) |
| **M582/M564 FS** | TF/FS MTSQ/ET scale (M582) หรือ M564 scale | MHL บน elevation → nearest 0.1 FS increment |
| **TOF** | TF/FS MTSQ/ET scale | MHL บน elevation → nearest whole second |
| **VT FS** | TF/FS MTSQ/ET scale | MHL บน elevation → vanish tenths (express down to whole second) |
| **ΔFS/Δ10MHOB** | ΔFS/Δ10MHOB scale | MHL บน FS → nearest 0.01 |

---

## Section V: HE Fire Mission Processing

### Fire Order SOP (Figure 9-10)

| Element | SOP |
|---------|-----|
| Unit to Fire | PLATOON |
| Adjusting Element/MOF | #3, 1 round, HE, LOT A/H Chg 4, Fuze Q |
| Basis for Corrections | USE GFT |
| Distribution | PARALLEL |
| Method of FFE | FDO ANNOUNCE |
| Projectile in Effect | OBS/FDO SELECT |
| Lot and Charge in Effect | FDO or COMPUTER SELECT |
| Fuze in Effect | OBS/FDO SELECT |
| Target Number | NEXT AVAILABLE |

### HE/Q Adjust-Fire Mission — Table 9-10 (16 Steps)

| Step | Action |
|------|--------|
| 1 | Computer/RTO อ่านกลับและบันทึก CFF |
| 2 | Computer/RTO บันทึก fire order |
| 3 | บันทึก initial fire commands (FM, MF, Sp Instr, Sh, Lot, Chg, Fz) |
| 4 | บันทึก MTO |
| 5 | HCO ประกาศ chart range; Computer วาง MHL, อ่านกลับ, บันทึก |
| 6 | HCO ประกาศ chart deflection; Computer/RTO บันทึก |
| 7 | Computer/RTO คำนวณ + บันทึก elevation |
| 8 | Computer/RTO คำนวณ + บันทึก drift (upper computational space) |
| 9 | Computer/RTO บันทึก DF CORR = **DRIFT + GFT DF CORR** |
| 10 | Computer/RTO คำนวณ + บันทึก **DF TO FIRE = CHT DF + DF CORR** |
| 11 | VCO คำนวณ + ประกาศ site; Computer/RTO บันทึก |
| 12 | Computer/RTO คำนวณ + บันทึก QE = **SI + EL** |
| 13 | บันทึก In Eff (method of fire for effect) |
| 14 | Computer ตรวจ fire commands กับ FDO หรือ Chief |
| 15 | Chief/Computer ส่ง fire commands ไปยัง howitzers |
| 16 | Computer/RTO police the ROF |

^he-q-adjust-steps

### Subsequent Adjustment of HE/Q — Table 9-12 (10 Steps)

| Step | Action |
|------|--------|
| 1 | อ่านกลับ + บันทึก observer corrections (Dir, MF, Sh, Fz, Dev, Rg, HOB Corr) |
| 2 | บันทึกการเปลี่ยนแปลง MF/Sh/Chg/Fz |
| 3 | HCO ประกาศ chart range; Computer วาง MHL |
| 4 | HCO ประกาศ chart deflection; Computer/RTO บันทึก |
| 5 | Computer/RTO คำนวณ + บันทึก elevation |
| 6 | Computer/RTO คำนวณ + บันทึก **DF TO FIRE = CHT DF + DF CORR** |
| 7 | Computer/RTO คำนวณ + บันทึก QE = **EL + SI** |
| 8 | ตรวจ fire commands |
| 9 | ส่ง fire commands |
| 10 | Police the ROF |

> ทำซ้ำ steps 1-10 ตามจำนวน observer corrections จนเข้า FFE

---

## Police of Record of Fire — Table 9-11

| Step | บันทึก |
|------|--------|
| 1 | ΔFS — หลัง fuze ถูกยิงครั้งแรก (ไม่ทำสำหรับ VT) |
| 2 | 100/R — หลังนัดแรกหรือเมื่อ range เปลี่ยนมาก |
| 3 | 20/R = 100/R ÷ 5 |
| 4 | Computational Space — VCO's VI computation steps |
| 5 | Ammo Exp — วงกลมจำนวนนัดเมื่อ howitzer ยิง |
| 6 | Type — shell/fuze เมื่อเปลี่ยนหรือ EOM |
| 7 | TF — เก็บในวงเล็บถ้าไม่ส่ง observer |
| 8 | PE_R — ส่ง observer ถ้า ≥38m (area) หรือ ≥25m (precision) |
| 9 | ∠T — nearest 10 mils; ส่ง observer nearest 100 mils ถ้า ≥500 mils |
| 10 | SI ( ) — บันทึกในวงเล็บด้านบน SI column |
| 11 | Df Corr ( ) — บันทึกในวงเล็บด้านบน Df Corr column |
| 12 | Exp — วงกลมจำนวนนัด |
| 13 | Type — shell/fuze |
| 14 | Surveillance — EOM note จาก observer |
| 15 | Tgt — target number |
| 16 | DTG — เมื่อเข้า FFE phase; โปรแกรม FDC ใช้ [[../../DTG|DTG Rule]] (`DDTTTTMMYY`) |
| 17 | Btry — battery/platoon |

---

---

## Section VI: HE/Ti (Time Fuze) Fire Mission

### หลักการ HOB Correction

- Optimal HOB = **20 meters**
- HOB Corr = **20/R** (always positive — เพิ่ม QE เพื่อยก trajectory)
- TOTAL SITE = **HOB CORR + GROUND SITE**
- QE = EL + TOTAL SITE

^hob-correction-formula

### USDA Rule — การแก้ FS จาก HOB correction

```
FS Corr = (HOB Corr ÷ 10) × ΔFS    (nearest 0.1 FS increment, signed)
New FS = FS Corr + Previous FS
```

| Observer Correction | FS Correction |
|--------------------|---------------|
| **Up** (fuze burst too late) | **Subtract** (negative FS Corr) |
| **Down** (fuze burst too early) | **Add** (positive FS Corr) |

^usda-rule

ตัวอย่าง (ΔFS = 0.10): U40 → 40÷10 × 0.10 = 0.4 → FS Corr = −0.4; D25 → 2.5 × 0.10 = 0.25 → FS Corr = +0.2

### HE/TI Fire Mission with HE/Q in Adjustment — Table 9-13 (13 Steps)

| Step | Action |
|------|--------|
| 1 | Computer/RTO อ่านกลับ + บันทึก observer corrections |
| 2 | บันทึก MF/Sh/Chg/Fz — บันทึก **FUZE TIME** |
| 3 | HCO ประกาศ chart range; Computer วาง MHL |
| 4 | HCO ประกาศ chart deflection; Computer/RTO บันทึก |
| 5 | Computer/RTO คำนวณ + บันทึก elevation |
| 6 | Computer/RTO คำนวณ + บันทึก time fuze setting (Ti) |
| 7 | DF TO FIRE = **CHT DF + DF CORR** |
| 8 | HOB Corr = **20/R** (positive signed value) |
| 9 | TOTAL SITE = **HOB CORR + GROUND SITE** |
| 10 | QE = **EL + TOTAL SITE** |
| 11 | Verify fire commands |
| 12 | Transmit fire commands |
| 13 | Police the ROF (ΔFS determined during policing) |

### Adjustment of Time Fuze — Table 9-14 (9 Steps)

เมื่อ 20m HOB ยังไม่สำเร็จ — FS เท่านั้นที่เปลี่ยน:

| Step | Action |
|------|--------|
| 1 | อ่านกลับ + บันทึก observer corrections |
| 2 | บันทึกการเปลี่ยนแปลง MF/Sh/Chg/Fz |
| 3 | FS Corr = **(HOB Corr ÷ 10) × ΔFS** (nearest 0.1; signed per USDA) |
| 4 | Ti = **FS Corr + Previous FS** |
| 5 | Df บันทึกในวงเล็บ (ไม่เปลี่ยน) |
| 6 | QE ไม่เปลี่ยน แต่ต้องประกาศใน fire commands |
| 7 | Verify |
| 8 | Transmit |
| 9 | Police the ROF |

### HE/TI FFE Fire Mission — Table 9-15 (20 Steps)

เพิ่มจาก HE/Q FFE: steps 8=Ti, 12=100/R, 13=20/R, 14=HOB Corr=20/R(+), 15=Ground SI, 16=TOTAL SITE, 17=QE(TOTAL SI+EL)

---

## Section VII: HE/VT (Variable Time) Fire Mission

### VT Fuze Setting

- M728/M732: ระเบิดที่ HOB **7 meters** — ไม่ต้องคำนวณ HOB correction
- **VT FS = TOF expressed to whole second** (vanish tenths, express down)
  - ตัวอย่าง: TOF 47.3 → VT FS = 47.0
  - M732A2: ต้องเป็น **even** whole second (express down ไป even)
- ถ้า observer รายงาน graze repeat → VT FS ลด 1.0 second อัตโนมัติ

^vt-fuze-setting

### HE/VT Fire Mission with HE/Q in Adjustment — Table 9-16

เหมือน HE/Q แต่เพิ่ม: บันทึก **FUZE VT** ใน MF block; Ti = VT FS (vanish tenths)

### HE/VT FFE Fire Mission — Table 9-17 (17 Steps)

เหมือน HE/Q FFE แต่ step 8 = VT FS (vanish tenths from TF/FS scale)

---

## Section VIII: Nonstandard Square Weight Projectile (WP or HE)

### Square Weight Correction

```
ΔSQ WT = STD SQ WT − PROJ SQ WT   (increase=I หรือ decrease=D)
Unit Corr Factor = TFT Table F Col 18 (decrease) หรือ Col 19 (increase)
                  @ chart range nearest 100m — signed value
Rg Corr = ΔSQ WT × Unit Corr Factor   (nearest 10m, signed)
Adjusted Rg = Chart Rg + Rg Corr
```

- ใช้ Adjusted Rg เป็น entry สำหรับ Elevation และ data ทุกอย่างที่เป็น function of elevation
- Range correction ถูกกำหนดครั้งเดียว (initial nonstandard round) และใช้ตลอดทุก subsequent correction

### WP/Q FFE Following HE Adjustment — Table 9-18 (14 Steps)

| Step | Action |
|------|--------|
| 1-4 | รับ observer corrections, บันทึก MF/Sh/Chg/Fz, HCO chart range, HCO chart deflection |
| 5 | ΔSQ WT = STD SQ WT − PROJ SQ WT (I หรือ D) |
| 6 | Unit Corr Factor จาก Table F Col 18/19 @ chart range |
| 7 | Rg Corr = ΔSQ WT × Factor (nearest 10m, signed) |
| 8 | Adjusted Rg = Chart Rg + Rg Corr |
| 9 | El จาก Adjusted Rg |
| 10 | DF TO FIRE = CHT DF + DF CORR |
| 11 | QE = EL + SI |
| 12-14 | Verify, Transmit, Police |

---

## Section III: High-Angle Fire

### เมื่อใช้ High-Angle

- ยิงเข้า defilade ลึก (ป่า, ภูเขา, เมือง)
- ยิงผ่านภูมิประเทศสูงใกล้ friendly troops
- Observer หรือ FDO ร้องขอ
- **FDO ใส่ HIGH ANGLE ใน fire order**

### ลักษณะของ High-Angle

| ลักษณะ | ผล |
|--------|-----|
| Elevation เพิ่ม → range ลด (ตรงข้าม low-angle) | การปรับยากขึ้น |
| Range span ต่อ charge สั้นกว่า | อาจต้องเปลี่ยน charge ระหว่าง mission |
| TOF ยาว | ประกาศ **SPLASH** 5 วินาทีก่อนกระทบ |
| Angle of fall ชัน | HE/VT และ HE/Q มีประสิทธิภาพสูง |
| PE สูง | **หลีกเลี่ยง time fuze** |

### Duties สำหรับ High-Angle

**FDO:**
- ใส่ HIGH ANGLE ใน fire order
- เลือก charge ที่ต่ำสุดที่อนุญาต range shift ±500m จาก initial range

**Computer:**
- เลือก charge (ถ้าไม่ประกาศ)
- คำนวณ drift ต่อแต่ละ elevation — drift ชัดเจนมากในมุมสูง (**เสมอไปทาง L**)
- DF CORR = Drift + GFT HA DF Corr
- คำนวณ site: **∠Si÷10 × 10mSi = SI** (10mSi **เสมอเป็นลบ**; SI sign ตรงข้าม VI)

**VCO:** ประกาศ **∠SI** (ไม่ใช่ site) — Computer บันทึก ∠Si÷10 และ 10mSi

**RTO:** ประกาศ TOF ใน MTO, ประกาศ SPLASH ทุกนัด

### HE High-Angle Adjust-Fire Mission — Table 9-19 (19 Steps)

| Step | Key Action |
|------|-----------|
| 1-4 | CFF, Fire Order, Initial Fire Commands (Sp Instr = HIGH ANGLE), MTO |
| 5 | HCO chart range → Computer วาง MHL บน **high-angle GFT** |
| 6 | HCO chart deflection |
| 7 | Computer เลือก charge (ถ้าไม่ประกาศ) |
| 8 | El จาก high-angle GFT |
| 9 | Drift (upper computational space) |
| 10 | DF CORR = Drift + GFT HA DF Corr |
| 11 | DF TO FIRE = CHT DF + DF CORR |
| 12 | VCO ประกาศ ∠SI; Computer บันทึก **∠Si÷10** (nearest 0.1, signed) |
| 13 | Computer บันทึก **10mSi** จาก GFT หรือ TFT (nearest 0.1; **always negative**) |
| 14 | SI = **∠Si÷10 × 10mSi** (sign ตรงข้าม VI) |
| 15 | QE = **SI + EL** |
| 16-18 | In Eff, Verify, Transmit |
| 19 | Police — **DF Corr ไม่ carry down**; drift ต้องคำนวณใหม่ทุก adjustment |

### High-Angle Subsequent Adjustment — Table 9-20 (13 Steps)

เหมือน initial แต่ไม่มี MTO step; Df Corr ต้องคำนวณใหม่ทุกครั้ง (drift changes with elevation)

---

---

## Section IX: Illumination (ILLUM)

### ประเภทกระสุน ILLUM (Figure 9-23)

| Projectile | Type | OPT HOB (m) | EFF Diameter (m) | Burn Time (sec) | Rate of Fall (m/s) |
|-----------|------|------------|-----------------|----------------|-------------------|
| M314A2 | VL | 750 | 800 | 60 | 10 |
| M1064 | IR | 750 | 800 | 60 | 10 |
| M485A2 | VL | 600 | 1000 | 120 | 5 |
| M1066 | IR | 600 | 2400 | 120 | 5 |
| M1123 | IR | 600 | 2400 | 120 | 5 |
| M1124 | VL | 600 | 1000 | 120 | 5 |

- Observer corrections: ≥200m range/deviation, ≥50m HOB (always multiples of 50m)
- ไม่คำนวณ drift, site, elevation แยก — HOB กำหนด QE และ FS ทั้งคู่
- VCO express VI to **nearest 50 meters**

### การหา Firing Data ด้วย GFT (ILLUM GFT)

```
HOB = OPT HOB ± VI   (nearest 50m)
วาง MHL บน chart range → อ่าน QE จาก HOB scale (nearest 1 mil)
วาง MHL บน chart range → อ่าน FS (M762 ET fuze) จาก red fuze arcs (nearest 0.1)
M565 fuze: FS = M762 FS + TFT Part 2 Table B correction
```

- ILLUM 100/R = **400/R** (105mm) หรือ **500/R** (155mm)

### การหา Firing Data ด้วย TFT Part 2 (Table A)

```
1. Entry: Chart Range nearest 100m
2. Initial QE = Col 2 (QUAD ELEV)
3. Initial FS = Col 3 (for M762 fuze, OPT HOB)
4. VI ÷ 50 = จำนวน 50m increments
5. QE Corr = increments × Col 4 (nearest 1 mil)
6. FS Corr = increments × Col 5 (nearest 0.1)
7. VI+: add corrections; VI−: subtract corrections
```

HOB observer corrections: HOB corr ÷ 50 → increments → × Col 4/5

### One-Gun ILLUM Fire Mission — Table 9-21 (14 Steps)

| Step | Action |
|------|--------|
| 1-4 | CFF, Fire Order, Fire Commands (Fz=FUZE TIME, Sh=ILLUMINATION), MTO |
| 5 | HCO chart range; Computer วาง MHL บน ILLUM GFT |
| 6 | HCO chart deflection |
| 7 | VCO ประกาศ VI; Computer บันทึก nearest 50m |
| 8 | ILLUM HOB = OPT HOB ± VI → กำหนด HOB scale บน GFT |
| 9 | Ti (M762) จาก GFT FS scale |
| 10 | Df = Chart Deflection (ไม่มี drift/correction สำหรับ ILLUM) |
| 11 | QE จาก GFT HOB scale |
| 12 | Verify |
| 13 | Transmit |
| 14 | Police (บันทึก /R = 400/R หรือ 500/R) |

### ILLUM Subsequent Adjustment — Table 9-22 (9 Steps)

| Step | Action |
|------|--------|
| 5 | HOB ใหม่ = HOB เดิม ± HOB corr (lower computational space) |
| 6 | Ti (M762) จาก GFT ที่ HOB scale ใหม่ |
| 5* | Df = Chart Deflection |
| 6* | QE จาก GFT ที่ HOB scale ใหม่ |

### Two-Gun Illumination Patterns

| Pattern | ลักษณะ | aimpoints |
|---------|--------|----------|
| **Range Spread** | ยิงขนานกับ OT line, EBD apart | สองจุด หน้า/หลัง target |
| **Lateral Spread** | ยิงตั้งฉากกับ OT line, EBD apart | สองจุด ซ้าย/ขวา target |

- HCO plot 2 separate aimpoints (½ ILLUM diameter จาก target ในแต่ละทิศ)
- คำนวณ firing data แยกสำหรับทั้งสอง aimpoints (steps 9-11 ทำสองครั้ง)

### Four-Gun: Range + Lateral Spread

รวม two-gun range spread + two-gun lateral spread — ยิง 4 นัดพร้อมกัน

### Coordinated Illumination

ILLUM + HE ยิงพร้อมกัน — Observer กำหนด ILLUMINATION MARK:

```
Firing Interval = ILLUM MARK TIME − (HE TOF + 5 sec reaction)
```

ตัวอย่าง: ILLUM Mark = 67s; HE TOF = 43s + 5s reaction = 48s → Firing Interval = 19s

- ทั้งสอง missions ต้อง **AMC**
- FDC ควบคุม firing interval (preferred method)
- หากใช้ BRAMC: FDC คำนวณ firing interval, ประกาศ TF ของ second mission, observer สั่งยิง

### High-Angle ILLUM — Table 9-25 (10 Steps)

ใช้ TFT Part 2 (ไม่ใช่ GFT):

| Step | Action |
|------|--------|
| 1 | Chart range + deflection |
| 2 | VI → nearest 50m |
| 3 | VI ÷ 50 = จำนวน 50m increments |
| 4 | Initial QE จาก Part II Table A Col 2 |
| 5 | Initial FS (M762) จาก Part II Table A Col 3 |
| 6 | QE correction factor (Col 4) + FS correction factor (Col 5) |
| 7 | QE Corr = increments × Col 4 (nearest 1 mil); FS Corr = increments × Col 5 (nearest 0.1) |
| 8 | QE to Fire = Initial QE ± QE Corr |
| 9 | FS to Fire = Initial FS ± FS Corr |
| 10 | Drift จาก Part I Table F Col 8 → Df to Fire |

M565 fuze: apply Part II Table B correction to M762 FS to fire

---

## ความสัมพันธ์กับโปรแกรม FDC

- **ROF digital**: ทุก block ของ DA 4504 ควรมีรูปแบบเทียบเคียงใน UI
- **DF CORR**: โปรแกรมต้องรวม drift + GFT DF Corr โดยอัตโนมัติ
- **100/R, 20/R**: คำนวณหลัง elevation เป็นที่รู้จัก (= 100/(RG×1.0186/1000))
- **ΔFS**: extract จาก GFT scale หรือ TFT database หลังยิงนัดแรก
- **HOB Corr**: = 20/R (positive); TOTAL SITE = HOB CORR + GROUND SITE
- **USDA rule**: Up→subtract, Down→add; FS Corr = (HOB÷10)×ΔFS
- **VT FS**: vanish tenths; M732A2 ต้อง even second
- **Nonstandard SQ WT**: Rg Corr = ΔSQ WT × TFT Col 18/19; ใช้ Adjusted Rg เป็น elevation entry
- **High-angle site**: ∠Si÷10 × 10mSi = SI (10mSi always negative; SI sign ตรงข้าม VI)
- **High-angle drift**: ต้องคำนวณใหม่ทุก adjustment (ไม่ carry down)
- **PE_R**: ดึงจาก Table G column 3 ที่ chart range; เปรียบเทียบกับ threshold อัตโนมัติ
- **∠T**: threshold 500 mils → ส่ง [[ch05-fire-mission-messages|MTO]]

---

## ดูเพิ่มเติม

- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (CFF, Fire Order, MTO)]]
- [[ch06-chart|Ch.6 Firing Chart (Chart Range, Chart Deflection, Angle T)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (TFT, GFT)]]
- [[ch08-site|Ch.8 Site (VI, ∠SI, CAS, QE)]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques]]
- [[ch13-special-missions|Ch.13 Special Missions (ILLUM, Time Fuze, VT, DPICM)]]
- [[ch14-safety|Ch.14 Safety (Danger Close, High-Angle checks)]]
- [[ch16-ammunition|Ch.16 Ammunition (Shell, Fuze, Charge)]]
