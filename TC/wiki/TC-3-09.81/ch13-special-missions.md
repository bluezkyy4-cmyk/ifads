# Ch.13 — Special Missions

## ประเภท Special Mission

| ชนิดกระสุน | วัตถุประสงค์ |
|-----------|------------|
| **ILLUM** | ส่องสว่างพื้นที่ |
| **Smoke / WP** | บังตา, บอกจุด, เผาไหม้ |
| **ICM / DPICM** | ครอบคลุมพื้นที่ด้วย submunitions |
| **FASCAM** | วางระเบิดฝังดิน (Scatterable Mine) |
| **Copperhead** | กระสุนนำวิถีด้วยเลเซอร์ |
| **Excalibur (M982)** | กระสุน GPS-guided precision |

---

## Section I: Illumination (ILLUM)

### หลักการ

- กระสุน ILLUM ยิงขึ้นไปแตกตัวที่ระดับสูง แล้วร่ม **parachute** พา **candle** ลงช้าๆ ส่องสว่าง
- **ตำแหน่งการแตก** = เหนือจุดที่ต้องการส่องสว่าง (Illuminating Point / IP)
- FDC ต้องควบคุม: **Range ถึง IP**, **HOB ที่เหมาะสม**, **TOF**

### ข้อมูลมาตรฐาน

| ระบบ | กระสุน | ร่ม | Candle | อัตราลอยตัว |
|------|--------|-----|--------|------------|
| 155mm | M485A2 | 5.5 ft | 1,800,000 candela | ~3.6 m/s |
| 105mm | M314A3 | 4.0 ft | 500,000 candela | ~4.5 m/s |

### การคำนวณ ILLUM

#### ขั้นตอน (Table 13-1)

| ขั้น | การกระทำ | หมายเหตุ |
|------|---------|---------|
| 1 | เลือก **Illuminating Point (IP)** | จุดบน/ใกล้ target ที่จะส่องสว่าง |
| 2 | คำนวณ **Chart Range ถึง IP** | เหมือน standard range computation |
| 3 | เลือก charge ต่ำสุดที่ยังยิงถึง | ป้องกัน parachute malfunction |
| 4 | อ่าน **HOB** จาก TFT Part 2 | ค่ามาตรฐาน = 600m เหนือ IP |
| 5 | คำนวณ **FS** สำหรับ HOB นั้น | จาก TFT fuze setting table |
| 6 | แจ้ง **TOF** ให้ observer | เพื่อเตรียม binoculars |

#### Height of Burst (HOB) ILLUM

```
Standard HOB = 600 m เหนือ terrain ที่ IP
FS_correction = ΔFS/10m × (desired_HOB − standard_HOB) / 10
```

- **HOB ต่ำเกินไป**: แสงแรงแต่ร่มไหม้ก่อนถึง ground
- **HOB สูงเกินไป**: พื้นที่ส่องกว้างแต่แสงอ่อน (จุดส่องแสง = effective radius ↓)

#### Effective Illuminated Radius (สูตรประมาณ)

```
r ≈ HOB × tan(cone_half_angle)
```

ค่า radius มาตรฐาน 155mm M485: ≈ 1,000 m ที่ HOB 600 m

### Subsequent Corrections ใน ILLUM

| คำสั่ง observer | FDC ปรับ |
|----------------|---------|
| **UP / DOWN (mils)** | ปรับ Fuze Setting (FS) ตาม ΔFS/mil |
| **BRIGHTER** | ลด FS (แตกต่ำ = แสงแรงกว่า) |
| **DIMMER** | เพิ่ม FS (แตกสูง = แสงอ่อน) |
| **LEFT / RIGHT, ADD / DROP** | ปรับ Deflection / Range เหมือน HE |

### ILLUM SOP

- ยิง **1 นัด** ก่อน observe แสง — เรียก "Registration Round"
- หลัง observer OK: ยิงต่อเนื่องด้วย **sustained rate** ≤ 1 นัด/นาที
- **TOF**: แจ้งเสมอ (observer เปิด binoculars ก่อน burst)
- **SPLASH**: แจ้งเสมอ (5 วินาทีก่อน burst)

---

## Section II: Smoke / White Phosphorus (WP)

### ชนิดกระสุน Smoke

| ชนิด | รหัส | ใช้งาน |
|------|------|--------|
| **Colored Smoke** | M116 (HC) | บังตา (Obscuration) |
| **White Phosphorus** | M110 WP | บังตา + เผาไหม้ + บอกจุด |
| **RP Smoke** | M825 series | Screening (ควันยาวกว่า) |

### การใช้งาน WP

| วัตถุประสงค์ | หมายเหตุ |
|-----------|---------|
| **Marking** | บอกจุดเป้าหมาย — 1 นัด, FUZE QUICK |
| **Screening / Obscuration** | ควันบัง — ยิงหลายนัดตามแนว |
| **Incendiary** | เผาไหม้วัสดุติดไฟ |
| **Casualty producing** | ควรใช้เมื่อได้รับอนุมัติ |

### Smoke Screen

#### หลักการ

```
แนวควัน = perpendicular กับทิศลม (wind direction)
ระยะห่างระหว่างจุดยิง = Effective Screening Range ÷ นัดยิง
```

#### ขั้นตอน

1. รับ **wind direction + speed** จาก observer
2. คำนวณ **deflection adjustment** เพื่อ shift กระสุนตามแนวลม
3. กำหนด **number of rounds** ตาม depth of screen ที่ต้องการ
4. ยิงด้วย **FUZE QUICK** (หรือ DELAY สำหรับ WP ที่ต้องการ splash กว้าง)

---

## Section III: ICM / DPICM

### คำนิยาม

| คำ | ความหมาย |
|----|---------|
| **ICM** | Improved Conventional Munitions |
| **DPICM** | Dual-Purpose ICM — ทำลาย armor + personnel |
| **Submunition** | ลูกระเบิดเล็กที่กระจายออกจาก carrier projectile |
| **EFP** | Explosively Formed Penetrator — ทะลุเกราะ |

### M483A1 / M864 DPICM (155mm)

| ข้อมูล | M483A1 | M864 |
|--------|--------|------|
| Submunitions | 88 grenades | 72 grenades |
| Fuze | MTSQ (M577) | MTSQ (M577) |
| HOB | 800-1000 ft (240-300 m) | 600-900 ft |
| Effective Area | ~300m × 500m | กว้างกว่า |

### HOB Computation (DPICM)

```
HOB ที่ต้องการ → คำนวณ FS เหมือน ILLUM
ΔFS/10m จาก TFT Col 4 ที่ chart range นั้น
```

**กฎสำคัญ**: DPICM **ห้ามใช้** ใน:
- [[ch14-safety|Danger Close]] (< 600m จาก friendly troops สำหรับ 155mm)
- พื้นที่ที่มีพลเรือน
- Restricted Fire Areas (RFA)

### Fuze MTSQ (M577)

- ตั้ง HOB ด้วย fuze setting (เวลา)
- **FS = เวลาหลังยิง** ที่ submunitions จะกระจาย
- ใช้ Col 3 (Fuze Setting) และ Col 4 (ΔFS/10m HOB) จาก TFT

---

## Section IV: FASCAM (Scatterable Mines)

### ชนิด FASCAM

| ชนิด | กระสุน | ระยะเวลาทำงาน | หมายเหตุ |
|------|--------|--------------|---------|
| **ADAM** (Anti-personnel) | M692/M731 | Short: 4 hr / Long: 48 hr | Self-destruct |
| **RAAM** (Anti-tank) | M718/M741 | Short: 4 hr / Long: 48 hr | Magnetic fuze |
| **MOPMS** | — | — | Man-portable |

### การวางสนามทุ่นระเบิด FASCAM

#### หลักการ

```
กำหนด: Center of minefield (grid)
       Length × Width ที่ต้องการ
       Self-destruct time (Short/Long)
```

#### ขั้นตอน (Artillery)

1. คำนวณ **number of rounds** = พื้นที่ที่ต้องการ / Effective Area ต่อนัด
2. เลือก charge สำหรับ range ถึง center
3. ยิงด้วย **SHEAF** ที่ครอบคลุมพื้นที่ที่กำหนด
4. **รายงาน FASCAM Report** ทันทีหลังยิง:
   - พิกัด center และ corners
   - Self-destruct time
   - จำนวน rounds ยิง

**FASCAM Report Format:**
```
FASCAM REPORT
FROM: [UNIT]
TARGET NUMBER: [AA####]
CENTER: [GRID]
SIZE: [LENGTH × WIDTH]
MINES: ADAM/RAAM [SHORT/LONG]
TIME: [DTG ยิงตาม [[../../DTG|DTG Rule]]]
SELF-DESTRUCT: [DTG สิ้นสุดตาม [[../../DTG|DTG Rule]]]
ROUNDS FIRED: [จำนวน]
```

---

## Section V: Copperhead (M712)

### หลักการ

- กระสุน **Semi-Active Laser Homing (SALH)** ค้นหาจุดสะท้อนเลเซอร์บน target
- ต้องการ **Laser Designator** (ผู้สังเกตการณ์หรือ aerial platform) ส่องเป้าหมาย
- ยิง **FUZE PD** หรือ **FUZE NONE** (fuze อยู่ใน nose cone ของ Copperhead เอง)

### ขั้นตอน Copperhead Mission

| ขั้น | กระทำ | ผู้ดำเนินการ |
|------|-------|-------------|
| 1 | FDO รับ CFF — target grid + laser code | Observer |
| 2 | คำนวณ firing data (เหมือน HE แต่ใช้ Charge ที่กำหนด) | FDC |
| 3 | ส่ง **LASER CODE** และ **CODE WORD** ให้ observer | FDC → Observer |
| 4 | Observer เตรียม laser designator | Observer |
| 5 | FDO ส่ง "SHOT" | RTO |
| 6 | Observer รับ "SPLASH" → เปิด laser ส่องเป้าหมาย | Observer |
| 7 | Copperhead ค้นหาจุดเลเซอร์ → เข้าหาเป้าหมาย | Projectile |

### Laser On/Off Timing

```
Laser On = TOF − 15 วินาที (อ่านจาก TFT Col 7)
Laser Off = หลัง impact
```

**กฎ**: ต้องแจ้ง **TOF** ในทุก Copperhead mission

---

## Section VI: Precision Munitions อื่นๆ

### Excalibur M982 (GPS-Guided)

| ข้อมูล | ค่า |
|--------|-----|
| Range | 15-40 km (ขึ้นกับ charge) |
| CEP | < 10 m |
| Fuze | PD / Delay / Proximity (เลือกใน mission data) |
| Data Link | ต้องใส่ **target grid 10-digit** + Fuze mode |

**ขั้นตอน**:
1. รับ 10-digit grid target (MGRS)
2. โปรแกรม target data เข้าใน PDIM (Precision Data Interface Module) ที่ howitzer
3. ยิง — Excalibur ปรับวิถีด้วย GPS เอง
4. ไม่ต้อง adjust แต่ต้องรายงาน BDA

### M898 SADARM (155mm)

- **Sense And Destroy ARMor** — submunition มี IR sensor ค้นหา heat signature ของ armor
- ยิงเหมือน DPICM แต่ใช้ HOB สูงกว่า
- มี 2 submunitions ต่อ round

---

## Section VII: Quick Reference

### Fuze Types per Projectile

| Projectile | Fuze ที่ใช้ | FS ที่ต้องคำนวณ |
|-----------|-----------|--------------|
| HE | QUICK, DELAY, VT, TIME | VT: FS = HOB col; TIME: FS ตาม target alt |
| ILLUM | MT (Mechanical Time) | FS = burst alt table |
| WP / Smoke | QUICK (default) | ไม่มี FS (impact burst) |
| DPICM | MTSQ (M577) | FS = HOB ตาม table |
| Copperhead | ไม่มี fuze ภายนอก | — |
| Excalibur | ใส่ใน mission data | — |

### ข้อห้ามสำคัญ

| กระสุน | ข้อห้าม |
|--------|--------|
| DPICM | ห้ามใน Danger Close, พื้นที่พลเรือน |
| FASCAM | ต้องรายงาน minefield ทุกครั้ง, ต้องมี self-destruct |
| WP | ระวัง secondary fire, ลมพัดทิศทางเดียว |
| Copperhead | ต้องมี laser on time ถูกต้อง |
| Illumination | charge ต่ำสุดที่ยิงถึงได้ |

---

## ความสัมพันธ์กับโปรแกรม FDC

- **ILLUM**: ต้องมี TFT Part 2 database + HOB correction logic
- **DPICM / FASCAM**: ต้องมี MTSQ fuze setting table (Col 3/4 ของ DPICM table)
- **FS computation**: สำหรับ ILLUM และ DPICM ใช้สูตรเดียวกับ HOB correction ใน [[ch09-fire-mission-processing|Ch.9]]
- **Copperhead**: ต้องมี TOF ในทุก round ([[ch07-firing-tables|Col 7 TFT]])
- **Excalibur**: ต้องการ 10-digit MGRS parser

---

## ดูเพิ่มเติม

- [[ch07-firing-tables|Ch.7 Firing Tables (TFT Part 2, HOB cols)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (ILLUM Section IX, HOB correction)]]
- [[ch14-safety|Ch.14 Safety (Danger Close, DPICM/FASCAM restrictions)]]
- [[ch15-techniques-of-fire|Ch.15 Techniques of Fire (Sheaf for FASCAM)]]
- [[ch16-ammunition|Ch.16 Ammunition (Fuze types, Projectile specs)]]
