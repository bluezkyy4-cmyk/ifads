# Ch.15 — Techniques of Fire / เทคนิคการยิง

## Section I: วัตถุประสงค์การยิง

| วัตถุประสงค์ | คำนิยาม | Rounds ที่ต้องการ |
|-----------|--------|----------------|
| **Suppression** | ทำให้ศัตรูหมอบ ไม่สามารถยิงได้ชั่วคราว | ≥ 3 rounds/target |
| **Neutralization** | ทำให้ศัตรูสูญเสียความสามารถชั่วคราว (30% casualties) | ≥ 5-10 rounds |
| **Destruction** | ทำลายศัตรูถาวร (≥ 50% casualties) | หลาย volleys |
| **Harassment & Interdiction (H&I)** | ก่อกวน — ยิงพื้นที่ตามเวลาสุ่ม | ตามคำสั่ง |

---

## Section II: Sheaf Types / รูปแบบการกระจายการยิง

### คำนิยาม Sheaf

**Sheaf** = รูปแบบการตั้ง Deflection ของแต่ละกระบอกปืนเพื่อให้ impact pattern ตามต้องการ

### ประเภท Sheaf

#### 1. Parallel Sheaf

```
GUN 1 ─────────────→  DF same
GUN 2 ─────────────→  DF same
GUN 3 ─────────────→  DF same
(ทุกกระบอกยิงขนานกัน)
Impact pattern ห่างกัน = ระยะห่างระหว่างกระบอกปืน
```

- **DF adjustment**: ไม่มี — ทุกกระบอกใช้ DF เดียวกัน
- **ใช้เมื่อ**: target มีความกว้างเท่ากับแนวปืน (front เท่ากับ battery front)

#### 2. Converged Sheaf

```
GUN 1  ╲
GUN 2   ──→ จุดเดียว (TGT)
GUN 3  ╱
(ทุกกระบอกชี้จุดเดียวกัน)
```

- **DF adjustment**: ปรับ DF ของแต่ละกระบอกเพื่อ converge ที่ target
- **สูตร**: ΔDF = (Lateral Displacement ÷ Range) × 1000 mils
- **ใช้เมื่อ**: target เล็ก ต้องการความเข้มข้น (precision destruction)

**การคำนวณ Converged Sheaf:**

```
Lateral Displacement = ระยะห่างระหว่างกระบอกปืน (perpendicular to GTL)
ΔDF = round[(Lateral Displacement / Chart Range) × 1000]

เช่น: guns ห่างกัน 30m, Range 5000m
ΔDF = (30/5000) × 1000 = 6 mils
GUN 1 (ซ้าย gun): DF + 6
GUN 2 (center): DF + 0
GUN 3 (ขวา gun): DF - 6
```

^converged-sheaf-formula

#### 3. Open Sheaf

```
GUN 1 ──────────────→
GUN 2 ──────────────→  Impacts ห่างกัน 1 EBW
GUN 3 ──────────────→
```

- **EBW (Effective Burst Width)**:
  - 155mm: 50 m
  - 105mm: 35 m
- **DF adjustment**: ปรับให้ impacts ห่างกัน 1 EBW
- **ใช้เมื่อ**: target กว้าง ต้องการครอบคลุมพื้นที่มาก

**สูตร Open Sheaf:**
```
ΔDF per gun = round[(EBW / Chart Range) × 1000]
155mm: ΔDF = (50 / Range) × 1000
```

^open-sheaf-formula

#### 4. Special Sheaf

| ชนิด | คำอธิบาย |
|------|---------|
| **Linear** | กระจาย impacts ตามแนวที่กำหนด (เช่น ตามถนน) |
| **Rectangular** | ครอบคลุมพื้นที่สี่เหลี่ยม — รวม Zone + Deflection spread |
| **Circular** | กระจายรอบจุดศูนย์กลาง |
| **Irregular** | pattern ตามคำสั่งพิเศษ |

---

## Section III: Adjusting Method ขั้นสูง

### Bracketing Method (มาตรฐาน)

```
1. Initial round → ตรวจสอบ OVER หรือ SHORT
2. สร้าง Bracket (ช่วงที่ target อยู่ระหว่าง OVER/SHORT)
3. Halving ทุกครั้งจนเหลือ 100m หรือ 50m bracket
4. FFE เมื่อถึง FOR EFFECT (ใน bracket ที่พอดี)
```

**Fork** = ค่าการเปลี่ยน range ที่ทำให้ impact เปลี่ยน 4 probable errors

### Creeping Method

- ปรับ range ทีละ **50m** ต่อครั้ง
- ใช้เมื่อ **Danger Close** หรือ target ใกล้ friendly
- ห้าม jump เกิน 100m ในทิศทางเข้าหา friendly (ดู [[ch14-safety|Danger Close procedures]])

### RAPID ADJUSTMENT (เมื่อ Sensing ยาก)

```
ถ้าไม่เห็น burst (เช่น กลางคืน, ควัน):
- ใช้ SOUND RANGING หรือ FLASH-BANG method
- นับเวลาระหว่าง flash กับ bang → ประมาณ range เสริม
```

---

## Section IV: Zone and Sweep Fire

### Zone Fire (ยิงหลาย QE)

```
ZONE x MILS, y QUADRANTS
```

- ยิงหลาย QE บน GTL เพื่อครอบคลุม **depth** ของ target
- **ΔQE ระหว่าง rounds**: `Fork ÷ 2` (เสมอ)
- **จำนวน rounds ต่อ zone**: ตามคำสั่ง

**ตัวอย่าง**: `ZONE 30 MILS, 5 QUADRANTS`
- QE เริ่มต้น: QE − 15 mils
- QE กลาง: QE
- QE สุดท้าย: QE + 15 mils
- ยิง 5 nรัด: QE−15, QE−8, QE, QE+8, QE+15 (ΔQE = Fork/2)

### Sweep Fire (ยิงหลาย Deflection)

```
SWEEP x MILS, y DEFLECTIONS
```

- ยิงหลาย DF เพื่อครอบคลุม **width** ของ target
- **ΔDF ระหว่าง rounds**: เท่ากับ 1 EBW ใน DF equivalence
- ใช้เมื่อ 1 กระบอกต้องครอบคลุมแนวกว้าง

---

## Section V: Time on Target (TOT)

### หลักการ TOT

**TOT** = กำหนดเวลาที่ **กระสุนต้องตกถึงเป้าหมาย** — ทุก Battery ยิงพร้อมกัน

### การคำนวณ Time to Fire (TTF)

```
TTF = TOT − TOF
```

^tot-formula

- **TOT**: เวลาที่กำหนด (ตาม [[../../DTG|DTG Rule]] หรือ countdown)
- **TOF**: Time of Flight จาก TFT Col 7 ของ Battery นั้น

### Short-Count TOT (วิธีที่นิยม)

```
FDO รายงาน: "TOT 40 SECONDS FROM MY MARK, 5, 4, 3, 2, 1, MARK"
แต่ละ Battery คำนวณ: ยิงที่ (40 − TOF) วินาที หลัง MARK
```

**ตัวอย่าง:**
| Battery | TOF | ยิงที่ |
|---------|-----|-------|
| Alpha (TOF 23 sec) | 23 sec | MARK + 17 sec |
| Bravo (TOF 19 sec) | 19 sec | MARK + 21 sec |
| Charlie (TOF 27 sec) | 27 sec | MARK + 13 sec |

### TOT Techniques

| เทคนิค | รายละเอียด |
|--------|----------|
| **Specific Time TOT** | `TOT 1045` — ต้องมี Time Hack ก่อน |
| **X Minutes from Mark** | `TOT 5 MINUTES FROM MY MARK` |
| **Short Count** | ดีที่สุด — ลด error จาก clock synchronization |

---

## Section VI: Suppression of Enemy Air Defense (SEAD)

### หลักการ SEAD

- ยิงกดหัว **radar / SAM site** เพื่อให้ aircraft ผ่านได้
- ต้องยิง **ก่อน** aircraft approach เวลา = **Time on Station − TOF**
- ใช้ **Fuze VT หรือ QUICK** — ไม่ใช่ DELAY
- **Rate of Fire**: Sustained หรือ Maximum Rate ขึ้นกับ exposure time

### SEAD Coordination

```
FDC รับ:
- Target (SAM/Radar) grid
- Aircraft Time On Station (TOS)
- Aircraft Corridor

คำนวณ:
- TTF = TOS − TOF − (เผื่อ 30 sec เวลาปรับ)
- ยิงต่อเนื่องจนถึงเวลา aircraft out of range
```

---

## Section VII: Final Protective Fires (FPF)

### คำนิยาม

**FPF** = การยิงที่ [[ch10-registration|pre-registered]] ไว้ใกล้แนวป้องกัน เรียกใช้เมื่อ **position ถูกโจมตี**

### การเตรียม FPF

1. **Observer / Commander กำหนด** ตำแหน่ง FPF บนแผนที่
2. FDC คำนวณ firing data และ **register** ไว้
3. FDO ออก Fire Order สำหรับ FPF ล่วงหน้า — เก็บไว้ที่ Howitzer
4. เมื่อถูกเรียก FPF: Section Chief ยิงได้ทันทีโดยไม่ต้องรอ FDC

### FPF Call

```
"(UNIT CALL SIGN), FPF, OVER"
→ Section Chief: "FIRE, BATTERY 6 ROUNDS" (หรือ sustained fire)
```

**กฎ**: FPF คือ **การยิงเร็วที่สุดเท่าที่เป็นไปได้** — ใช้ Maximum Rate of Fire

---

## Section VIII: Massing of Fires (การรวมกำลังยิง)

### 4 เงื่อนไขการ Massing

1. **Common Survey**: ทุก Battery บน grid/azimuth เดียวกัน
2. **Accurate MV**: [[ch04-mv-management|calibration]] / [[ch11-meteorological-techniques|concurrent met]] ถูกต้อง
3. **Valid Met**: met ที่ใช้ร่วมกันสำหรับทุก Battery
4. **Accurate Target Location**: Observer บน common survey

^massing-conditions

### Mass Fire Coordination

```
BN FDO:
1. รับ CFF จาก Observer
2. ส่ง grid + fire order ไปทุก Battery FDC
3. ประกาศ TOT หรือ "WHEN READY"
4. แต่ละ Battery FDC คำนวณ firing data ของตัวเอง
5. แต่ละ Battery ยิงตาม TTF ของตัวเอง
```

---

## Section IX: Harassing and Interdiction (H&I) Fire

### วัตถุประสงค์

- ก่อกวนการเคลื่อนที่ของศัตรูในพื้นที่ที่คาดว่าจะใช้
- ยิงในเวลาที่สุ่ม — ศัตรูไม่รู้ว่าจะยิงเมื่อไหร่

### H&I Plan

```
เป้าหมาย H&I: ถนน, ที่พัก, จุดรวมพล, ทางผ่าน
เวลายิง: ตาม schedule ที่กำหนดล่วงหน้า (สุ่มใน window)
จำนวนนัด: ตามคำสั่ง (ปกติ 1-3 นัด)
```

---

## Section X: Registration ก่อนยิง

### Hasty Registration (ลงทะเบียนเร็ว)

- ใช้ **Meteorological Message** ล่าสุด + **Calibration data**
- ไม่มี ground registration round — ใช้ data ที่มีอยู่

### Deliberate Registration

- ยิง **Registration Round** ที่จุดอ้างอิงที่รู้ grid ชัด
- วัด **Deviation** และ **Range Deviation** จาก observed burst
- คำนวณ **Registration Correction** → ใช้กับ missions ต่อไป

---

## Quick Reference: Rate of Fire

| ระบบ | Sustained | Normal | Rapid | Maximum |
|------|-----------|--------|-------|---------|
| **155mm (M109A6)** | 1/2 min | 2/min | 4/min | 8/min (burst) |
| **155mm (M777)** | 1/2 min | 2/min | 4/min | 6/min (burst) |
| **105mm** | 1/min | 3/min | 6/min | 10/min (burst) |

^rate-of-fire

> **Maximum Rate**: ห้ามใช้เกิน 3-5 นาที — เสี่ยง barrel overheating

---

## ความสัมพันธ์กับโปรแกรม FDC

- **Sheaf**: โปรแกรมต้องคำนวณ ΔDF ต่อกระบอกสำหรับ Converged/Open sheaf
- **TOT**: ต้องมี TTF = TOT − TOF computation
- **Zone/Sweep**: ต้องสร้าง volley list (QE/DF sequence) อัตโนมัติ
- **FPF**: ต้องมี pre-loaded fire data record ที่ activate ได้ทันที
- **Massing**: BN FDC module ต้องส่ง target + [[ch05-fire-mission-messages|fire order]] ไปทุก Battery FDC พร้อมกัน

---

## ดูเพิ่มเติม

- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (TOT, Massing conditions)]]
- [[ch06-chart|Ch.6 Firing Chart (Converged Sheaf deflection)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (Fork, TOF, PE_R)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (Zone/Sweep, ILLUM)]]
- [[ch10-registration|Ch.10 Registration (FPF pre-registration)]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques (Met for Massing)]]
- [[ch13-special-missions|Ch.13 Special Missions (DPICM, FASCAM, ILLUM sheaf)]]
- [[ch14-safety|Ch.14 Safety (Danger Close, Creeping Method)]]
- [[ch18-special-correction|Ch.18 Special Correction (Converge Correction)]]
