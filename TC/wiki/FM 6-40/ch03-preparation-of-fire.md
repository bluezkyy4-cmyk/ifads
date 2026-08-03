# Ch.3 — Preparation of Fire (การเตรียมการยิง)

> **Source:** FM 6-40 par 90–142  
> **Sections:** I General · II Preparation with Instruments · III Firing Charts · IV Survey · V Preparation from Charts · VI Schedule Fires

---

## Section I: General (par 90–94)

### par 90 — ข้อมูลพื้นฐานที่ต้องการเพื่อเปิดการยิง ^basic-data-fm640

การยิงปืนใหญ่ต้องการข้อมูล 5 ประเภท:

| ข้อมูล | คำอธิบาย |
|--------|---------|
| **Direction** | Deflection ที่ทำให้แนวยิงผ่านเป้าหมาย |
| **Distribution** | ความต่างของ deflection ระหว่างกระบอก (สำหรับ sheaf width) |
| **Range (Elevation)** | QE ที่ให้ระยะถึงเป้าหมาย |
| **Site** | การแก้ความต่างระดับระหว่างปืนและเป้า |
| **Ammunition** | Shell, Charge, Fuze |

### par 91–92 — ระดับความน่าเชื่อถือของข้อมูลเริ่มต้น

| ระดับ | ความหมาย | First bound |
|-------|---------|------------|
| **Map data uncorrected** | ข้อมูลจากแผนที่อย่างเดียว ไม่แก้ met | 2 forks |
| **Map data corrected for weather** | แก้ met corrections แล้ว | 1 fork |
| **Registration or transfer** | ผ่าน registration หรือ K-transfer | <1 fork |
| **Estimated data** | ประมาณการจาก map หรือ air photo (ปืน/เป้าไม่แม่น) | 4 forks |

### par 93–94 — การเตรียมยิงจาก Observation Post
- FO ที่ OP สามารถกำหนด direction โดยใช้ instrument วัดมุม OT–GT
- ความแม่นยำของ data ขึ้นกับความแม่นยำของการวัดและตำแหน่ง OP

---

## Section II: Preparation with Instruments (par 95–109)

### par 96 — การกำหนด Direction ^direction-instruments

สัญลักษณ์สำคัญ:
- **O** = Observer
- **T** = Target
- **G** = Gun
- **OT** = Observing line (แนว Observer–Target)
- **GT** = Gun–Target line
- **T** (target offset) = OT − GT (มุม offset เป็น mils)
- **r** = ระยะ OT
- **R** = ระยะ GT
- **r/R** = ratio ใช้แปลง deviation ที่ OT เป็น deflection shift ที่ปืน

Deflection เบื้องต้น:
```
Base Deflection = (Map Azimuth GT converted to mils) → adjusted by drift
Deflection = 6400 − GT Azimuth + Drift Correction
```

### par 97 — Distribution (Sheaf) ^sheaf-types-fm640

| ชนิด Sheaf | คำอธิบาย | ใช้เมื่อ |
|-----------|---------|---------|
| **Open sheaf** | Deflection difference = ระยะห่างระหว่างกระบอก / Range × 1000 | เป้าหมายกว้างพอ |
| **Parallel sheaf** | ทุกกระบอก deflection เท่ากัน | เป้าแคบหรือระยะไกล |
| **Converged sheaf** | ทุกกระบอกยิงไปที่จุดเดียว | ทำลายเป้าจุดเดียว; ลิ้ม ammo มาก |
| **Special sheaf** | กำหนดเฉพาะตาม target shape | — |

### par 98 — Firing Angle
มุมยิง (firing angle) = มุมระหว่าง GT line กับ แนวเหนือ  
ใช้คำนวณ drift correction จาก Firing Tables

### par 99–100 — Site Computation ^site-formula-fm640

```
VI    = Target altitude − Gun altitude  (yards หรือ feet แล้วแปลง)
∠SI   = VI / R × 1000  (mils)   [หรือ × 1000 × 1.0186 ตาม TC 3-09.81]
CAS   = Complementary Angle of Site  (จาก Firing Table)
Site  = ∠SI + CAS
QE    = Elevation (from Table) + Site
```

> `CAS` แก้ค่าที่ตาราง assume ว่าปืนและเป้าอยู่ระดับเดียวกัน — ดู [[../TC-3-09.81/ch08-site|TC 3-09.81 Ch.8 Site]]

### par 101–102 — การเลือก Distribution (Sheaf) ตามเป้า
- เป้าบุคคล: Open sheaf มาตรฐาน หรือ sweeping fire
- เป้าจุดเดียว: Parallel หรือ Converged
- การกวาด (sweeping): เปลี่ยน deflection ทีละ 2 mils ต่อ volley (standard)

### par 103–104 — การเลือก Charge และ Projectile ^charge-selection-fm640

หลักการเลือก charge:
1. เลือก charge ที่ให้ range อยู่ใน **midrange** ของ charge นั้น
2. หลีกเลี่ยง maximum range (velocity ต่ำ → dispersion สูง)
3. Charge สูง = trajectory แบน, TI สั้น, drift น้อย, จำนวน EFC สูง

### par 105–106 — การเลือก Fuze ^fuze-selection-fm640

| Fuze | ใช้เมื่อ |
|------|---------|
| **Quick (FQ)** | กำลังพลในที่โล่ง; Fragmentation สูงสุด |
| **Delay (FD)** | เป้าแข็ง, สนามเพลาะ, ตึก, ยานเกราะ |
| **Time (FT)** | Shrapnel; ต้องการ air burst |
| **VT/PD** | (ไม่ปรากฏใน FM 6-40 รุ่น 1939) |

### par 107–109 — Calibration Data
ใช้ calibration correction ที่ได้จาก par 215 ปรับ QE ของแต่ละกระบอก

---

## Section III: Firing Charts (par 110–114)

### par 110 — ลักษณะ Firing Chart ^firing-chart-fm640

**Firing chart** = แผนผังสเกลของพื้นที่ครอบคลุม ตำแหน่งปืน และเป้าหมาย ประกอบด้วย:
- Grid overlay บนแผนที่/ภาพถ่ายทางอากาศ
- ตำแหน่งปืนที่ plot แม่นยำ
- Deflection protractor
- เป้าหมายที่ plot แล้ว

### par 111 — ชนิด Firing Chart

| ชนิด | คำอธิบาย |
|------|---------|
| **Map chart** | ทำบนแผนที่ที่มี grid; ใช้ง่ายสุด |
| **Mosaic chart** | ทำจากภาพถ่ายทางอากาศหลายภาพต่อกัน; ละเอียดกว่า |
| **Aerial photo chart** | ภาพถ่ายแนวดิ่ง; ดีที่สุดสำหรับ target location |

### par 112–114 — Air Photos, Mosaic, Grid Use
- Air photo ใช้กำหนดตำแหน่งเป้าอย่างแม่นยำ
- Mosaic chart มีขนาดใหญ่กว่าแผนที่ปกติ → เหมาะสำหรับพื้นที่กว้าง
- Grid ช่วยรายงาน target coordinates และการ plot เป้า

---

## Section IV: Survey Operations (par 115–122)

### par 115 — ความสำคัญของ Survey
Survey ให้:
- ตำแหน่งปืนที่แม่นยำ (coordinates และ altitude)
- Azimuth อ้างอิงที่แม่นยำ
- ตำแหน่ง check point/base point

ปราศจาก survey → ต้องพึ่ง map data + registration สำหรับ corrections

### par 116–117 — การกำหนด Azimuth
- ใช้ compass, sun compass, หรือ survey instrument
- **Adjusted compass** = compass ที่ calibrate โดยวัดจากจุดที่ทราบค่า azimuth

### par 118–122 — Survey Procedures
- Traverse survey เชื่อมจาก known control point ไปยัง battery position
- ความแม่นยำต้องการ: ตำแหน่ง ±25 yards, azimuth ±0.5 mil
- เมื่อ survey ไม่สามารถทำได้ → ใช้ map + registration แทน

---

## Section V: Preparation of Fire from Firing Charts (par 123–133)

### par 123–124 — Basic Data จาก Chart ^chart-data-fm640

การอ่านข้อมูลจาก chart:

**Direction:**
```
Map deflection = read direction from chart with protractor
Drift correction = from Firing Table (เพิ่มไปด้านขวาเสมอ)
Initial deflection = Map deflection + Drift correction
```

**Range:**
```
Map range = วัดจาก chart ด้วย scale
QE = ดึงจาก Firing Table ที่ range นั้น
```

**Site:**
```
Altitude of target = อ่านจาก contour/map
VI = Target alt − Gun alt
∠SI = VI / Range × 1000
CAS = จาก Firing Table
QE = Elevation + ∠SI + CAS
```

### par 125–126 — Base Deflection
- Base deflection = deflection ของ No. 1 piece ไปยัง base point
- กระบอกอื่น: deflection = base deflection ± piece interval corrections

### par 127 — Corrections (ชนิดการแก้ข้อมูล) ^data-corrections-fm640

| ชนิด | ความหมาย | วิธีใช้ |
|------|---------|---------|
| **Drift correction** | แก้ค่า drift ของกระสุน | บวกเข้า deflection เสมอ |
| **Weather correction** | แก้ผลของอากาศ (ลม, ความหนาแน่น, อุณหภูมิ) | บวก/ลบ ตาม met message |
| **Registration correction** | K-factor จาก registration | คูณ range (RK), คูณ TI (TK), บวก deflection (DK) |
| **Displacement correction** | แก้ตำแหน่ง gun ที่ต่างจาก base point | คำนวณจาก lateral/range displacement |

### par 128 — Map Correction (Displacement from Known Point)
เมื่อ plot ปืนบน map ไม่แม่น หรือต้องการปรับ map data ให้ตรงกับ registration:
```
Map shift = Adjusted location − Map location
Apply map shift to all targets derived from same map
```

### par 129–130 — Weather Corrections ^weather-corrections-fm640

**VE (Velocity Error):**
```
VE = ผลรวมของ wind component + density variation + temperature variation
```
- ลมต้น (Head wind): เพิ่ม QE (range สั้นลง)
- ลมหลัง (Tail wind): ลด QE (range ยาวขึ้น)
- ลมข้าง (Cross wind): เพิ่ม/ลด deflection
- อุณหภูมิต่ำ: ลด MV → range สั้น → เพิ่ม QE

**Weather Diagram:**
- แผนภาพกราฟิกช่วยคำนวณ met correction
- แกน X = wind component; แกน Y = density variation
- อ่านค่า VE correction จากจุดตัด

### par 131 — K-Transfer of Fire ^k-transfer-fm640

**K-transfer** ใช้ registration data จากจุดหนึ่งเพื่อ compute data สำหรับ target ใหม่:

```
K = Adjusted Range (from registration) / Chart Range (to registration point)

Predicted Range (new target) = Chart Range (new target) × K
```

- VE method: คำนวณ VE จาก registration → apply VE ไปยัง target ใหม่
- ใช้เมื่อ registration ทำกับ check point ที่อยู่ใกล้ target ([[../TC-3-09.81/ch10-registration|TC 3-09.81 Ch.10]])

### par 132 — VE-Transfer
- ใช้ VE จาก registration หรือ met message
- apply correction ในรูป VE (foot-seconds) → แปลงเป็น range/elevation correction
- ดีกว่า K-transfer เมื่อ terrain/altitude แตกต่างกันมาก

### par 133 — Other Corrections
- Position effect: แก้ค่า altitude ที่ gun position ต่างจาก table datum
- Complementary angle of site (CAS): แก้ค่า trajectory curvature

---

## Section VI: Schedule Fires (par 134–142)

### par 134 — Concentrations ^concentrations-fm640

**Concentration** = เป้าหมายที่เตรียม data ไว้ล่วงหน้า (pre-planned fire):
- ระบุด้วย number บน overlay
- มี pre-computed deflection, QE, อัตราการยิง, จำนวน rounds

### par 135–138 — ชนิดและการมอบหมาย

| ชนิด | ลักษณะ |
|------|-------|
| **Point concentration** | เป้าจุดเดียว |
| **Area concentration** | ครอบพื้นที่ด้วย sweeping fire |
| **Linear concentration** | เป้าเส้น (ถนน, แนวตั้งรับ) |

การมอบหมาย: overlay แสดง concentration numbers → เวลา (time schedule) → กระจายไปยังกองร้อย

### par 139 — การเตรียมข้อมูล Concentrations

ขั้นตอน:
1. Plot targets บน chart
2. คำนวณ map data (direction, range, site)
3. เลือก standard target area สำหรับ sweeping
4. กำหนด standard deflection/elevation changes
5. คำนวณ rounds ต้องการตามขนาดเป้า
6. กำหนด rate of fire
7. แก้ด้วย weather corrections ล่าสุด

---

### par 140 — Standing Barrage ^standing-barrage-fm640

**Standing barrage** = แนวไฟคงที่คุม front ของ infantry

| พารามิเตอร์ | ค่ามาตรฐาน |
|-----------|-----------|
| Battery frontage | 200 yards ต่อกองร้อย |
| Distribution | Sweeping โดยใช้ standard elevation changes |
| Ammunition | HE quick fuze |
| Resting pieces | ไม่จำเป็น (rate of fire ต่ำ) |

ข้อมูลสำหรับ standing barrage:
- Map data corrected
- Data เตรียมไว้ล่วงหน้าบน section data sheets
- Corrections: registration หรือ met corrections ล่าสุด

---

### par 141 — Rolling Barrage ^rolling-barrage-fm640

**Rolling barrage** = แนวไฟที่เคลื่อนไปข้างหน้าพร้อม infantry ใน attack

**ลักษณะ:**
- เคลื่อนไปข้างหน้าทีละ **100 yards** ตามอัตราที่กำหนด
- ต้องนำหน้า infantry ในระยะปลอดภัย
- ปืนเบา (75mm) เป็น front line; ปืนกลาง/หนักกระจุกตัวที่จุดสำคัญ

**พารามิเตอร์มาตรฐาน:**
- Battery frontage: **100 yards** ต่อกองร้อย
- ความกว้าง burst: 75mm = 15 yards; 105mm = 20 yards
- ปกติใช้ **cross sweeping** เพื่อให้กระบอกพักได้

**Overlay สำหรับ Rolling Barrage:**
- แสดงแต่ละ line ที่จะยิง
- Time limits อ้างอิง H-hour (เช่น line 7 = เวลา H+28 ถึง H+32)
- Rate of fire ลดลงเมื่อแนวเคลื่อนออก:
  ```
  Bounds 0–4:   6 RGM
  Bounds 4–20:  4 RGM
  Bounds 20–70: 2 RGM
  ```

**Work Sheet:**
- คำนวณ deflection และ QE สำหรับแต่ละ critical line
- แต่ละ section มี section data sheet (deflection + range per line per piece)
- ข้อมูล intermediate lines ได้จาก interpolation ระหว่าง critical lines

**Resting pieces:**
- พักแต่ละกระบอก 5–10 นาทีต่อชั่วโมง
- กระบอกที่ยังทำงานเพิ่ม rate เป็น 2 เท่าเพื่อรักษา total volume ให้คงที่
- เวลาพักต้องตรงกับช่วงที่ไม่มีการเปลี่ยน rate of fire

**Conduct:**
- ไม่อนุญาตให้ปรับยิงระหว่าง rolling barrage (**surprise สำคัญที่สุด**)
- ถ้ายิงหยุด → ใช้ data ตาม schedule เดิมเมื่อยิงต่อ
- Battery ข้างเคียงต้อง overlap กันพอดี

**Section Data Sheet ตัวอย่าง (75mm):**

| Bound | Time From–To | Deflection | Ammo | Method | Rate (RGM) | QE |
|-------|-------------|-----------|------|--------|-----------|-----|
| 0 | 4:00–4:04 | BD R 179 | Sh Mk I FQ (long) | 4 RS 2T | 6 | 87 |
| 1 | 4:04–4:08 | R 2 | " | 3 T | 4 | 92 |
| 7 | 4:28–4:32 | R 2 (BD R 194) | " | 2 T | 4 | 122 |
| 15 | 5:00–5:10 | R 2 (BD R 211) | " | 2 T | 2 | 156 |

---

### par 142 — Box Barrage ^box-barrage-fm640

**Box barrage** = ล้อมเป้าหมายสองด้านขึ้นไปเพื่อ isolate

ใช้เมื่อ:
- Infantry ทำ raid บนเป้าที่ล้อมได้ (strongpoint, village)
- ป้องกันการเสริมกำลังศัตรูจากภายนอก

รูปแบบ:
- **Rolling barrage** เคลื่อนเข้าหาเป้าจากด้านที่ infantry เข้า
- **Concentrations** ปิดด้านอื่น
- หรือ concentration รอบเป้าทั้งหมด

---

## ความสัมพันธ์กับโปรแกรม FDC

- **Basic data (par 90)** = input form หลักในทุก fire mission panel
- **K-transfer (par 131)** = registration K-factor ([[../TC-3-09.81/ch10-registration-k-factors|TC 3-09.81 Ch.10 RK/TK/DK]])
- **Weather corrections (par 129)** = met message processing ([[../TC-3-09.81/ch11-meteorological-techniques|TC 3-09.81 Ch.11]])
- **Concentrations/Schedule fires** = pre-planned target database ในโปรแกรม
- **Rolling barrage work sheet** = template สำหรับ barrage computation module

---

## ดูเพิ่มเติม / See Also
- [[ch02-ballistics-dispersion|Ch.2 Fork, Probable Error, Ammunition Effects]]
- [[ch04-conduct-of-fire|Ch.4 Conduct of Fire — Adjustment Methods]]
- [[ch05-fire-direction-technique|Ch.5 Fire Direction — FDC, Schedule Fires]]
- [[../TC-3-09.81/ch06-chart|TC 3-09.81 Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch09-fire-mission-processing|TC 3-09.81 Ch.9 Fire Mission Processing]]
- [[../TC-3-09.81/ch10-registration|TC 3-09.81 Ch.10 Registration]]
- [[../TC-3-09.81/ch11-meteorological-techniques|TC 3-09.81 Ch.11 Met Techniques]]
