# Ch.3 — Ballistics

## ประเภทของ Ballistics

| ประเภท | คำอธิบาย |
|--------|---------|
| **Interior Ballistics** | สิ่งที่เกิดขึ้นภายในลำกล้อง ตั้งแต่ชนวนจุดระเบิดจนกระสุนออกปาก |
| **Exterior Ballistics** | วิถีกระสุนในอากาศ (trajectory) |
| **Terminal Ballistics** | ผลกระทบของกระสุนเมื่อถึงเป้าหมาย |

---

## Interior Ballistics

### Muzzle Velocity (MV)
สูตร: **MVV = Shooting Strength + Ammunition Efficiency**

| องค์ประกอบ | ความหมาย |
|-----------|---------|
| **Shooting Strength** | ประสิทธิภาพของลำกล้อง (tube wear) — วัดเป็น EFC (Equivalent Full Charge) |
| **Ammunition Efficiency** | ประสิทธิภาพของดินปืน (propellant lot) |

**MVV** = Muzzle Velocity Variation (เบี่ยงเบนจาก standard MV)

### ชิ้นส่วนลำกล้องที่สำคัญ

| ชิ้นส่วน | หน้าที่ |
|---------|--------|
| **Gas check seat** | รองรับ gas check pad ป้องกันแก๊สรั่วออกท้าย |
| **Swiss groove** | ร่องพิเศษช่วย seal แก๊ส |
| **Centering slope** | ช่วยจัดกระสุนให้ตรงแนวกับลำกล้อง |
| **Bore** | ลำกล้อง — มี rifling (เกลียว) หมุนกระสุน |
| **Bore evacuator** | ดูดควันออกจากลำกล้องหลังยิง |
| **Muzzle brake** | ลดแรงถอยของปืน |

### ชิ้นส่วนกระสุน

| ชิ้นส่วน | หน้าที่ |
|---------|--------|
| **Bourrelet** | ส่วนนำกระสุน — สัมผัส bore, กำหนดแนวกระสุน |
| **Rotating band** (Obturating band) | แถบทองแดง — จับเกลียว bore ทำให้กระสุนหมุน, seal แก๊ส |

### ลำดับการยิง (Firing Sequence)
1. Primer จุดไฟ
2. ไฟลุกลามสู่ propellant charge
3. แก๊สขยายตัวอย่างรวดเร็ว → ดัน projectile
4. Rotating band จับเกลียว bore → กระสุนหมุน
5. กระสุนออกปาก (muzzle) ด้วย MV ที่กำหนด

---

## Exterior Ballistics

### Trajectory
- วิถีกระสุนเป็นโค้ง parabola (แต่ได้รับผลจากแรงต้านอากาศ ทำให้ไม่สมบูรณ์แบบ)
- **Angle of departure** = มุมที่กระสุนออกจากปาก
- **Angle of fall** = มุมที่กระสุนกระทบพื้น (มักชันกว่า angle of departure)
- **Vertex** = จุดสูงสุดของวิถี

### ปัจจัยที่มีผลต่อ Trajectory

| ปัจจัย | ผลกระทบ |
|--------|--------|
| **Air resistance (drag)** | ลดความเร็ว, ลดระยะ |
| **Wind** | เปลี่ยนทิศทาง (crosswind = deflection, range wind = range) |
| **Air temperature** | อากาศร้อน = density ต่ำ = drag น้อย = range เพิ่ม |
| **Air density** | density สูง = drag มาก = range ลด |
| **Rotation (spin drift)** | กระสุนหมุน drift ไปทางขวา (สำหรับ right-hand twist) |
| **Earth rotation (Coriolis)** | ส่งผลต่อระยะไกลมาก ๆ |
| **Propellant temperature** | ร้อน = MV สูง = range เพิ่ม |
| **Projectile weight** | หนัก = ช้า = range สั้น |

### Quadrant Elevation (QE)
- QE = มุมยกกระบอกปืนเหนือแนว horizontal (หน่วย: mil)
- QE = Elevation + Site
- **Elevation** = มุมที่คำนวณจาก [[ch07-firing-tables|firing table]] สำหรับ standard conditions
- **[[ch08-site|Site]]** = การปรับแก้สำหรับความสูงต่างระดับระหว่าง gun กับ target

### สูตร Site
```
vertical angle = VI / chartRange
Site base (mils) = vertical angle × 1000 × 1.0186
                 = (VI / chartRange) × 1000 × 1.0186
```
- VI = Vertical Interval (ความต่างระดับ target − gun, หน่วย: เมตร)
- chartRange = ระยะจาก chart (เมตร)
- ผลลัพธ์ = mil; ใน computation flow ให้รวม CAS ต่อเป็น SI ตาม [[ch08-site|Ch.8 Site]]

^site-formula-basic

### Firing Chart Range vs Map Range
- **Map range** = ระยะ horizontal จาก map (2D)
- **Chart range** = ระยะที่ใช้ค้นหาใน firing table (≈ map range สำหรับงานปกติ)
- ในภูมิประเทศที่สูงชัน อาจต้องปรับ chart range

---

## Terminal Ballistics

| ประเภทหัวรบ | ผลกระทบ |
|-----------|--------|
| **HE (High Explosive)** | สะเก็ด + blast |
| **WP (White Phosphorus)** | ควัน + ไฟ |
| **ICM (Improved Conventional Munitions)** | submunitions กระจาย |
| **ILLUM** | แสงสว่าง — จุดร่มชูชีพระดับ altitude |
| **SMOKE** | บดบังทัศนวิสัย |

### Fuze Selection

| Fuze | ใช้งาน | ผลกระทบ |
|------|-------|--------|
| **QUICK (PD)** | ระเบิดทันทีที่กระทบ | surface burst |
| **DELAY** | ระเบิดหลังทะลุพื้น | breach/penetration |
| **TIME** | ตั้งเวลา ระเบิดกลางอากาศ | airburst — ต้องคำนวณ HOB |
| **VT / PROX** | proximity fuze ระเบิดใกล้เป้า | airburst อัตโนมัติ |
| **MTSQ** | Multi-option fuze | เลือกได้หลาย mode |

^fuze-types-basic

### Height of Burst (HOB) สำหรับ TIME/PROX
- TC กำหนด optimal HOB ≈ 20 เมตร
- HOB correction ดึงจาก Table F Column 14 (fuze setting correction)
- **สูตร**: Fuze Setting = TOF − (HOB correction)

## Dispersion และ Probable Error

| คำศัพท์ | ความหมาย |
|--------|---------|
| **Dispersion** | การกระจายของจุดตกกระสุนจากการยิงหลายนัด (inherent systemic errors) |
| **Human errors** | ความผิดพลาดจากบุคคล (ลดได้ด้วยการฝึก) |
| **Constant errors** | ค่าคงที่ที่รู้ได้ — แก้ได้จาก TFT |
| **MPI (Mean Point of Impact)** | จุดตกเฉลี่ยของการยิงทั้งหมด |
| **PE_R (Probable Error in Range)** | ระยะที่ 50% ของกระสุนตกอยู่ภายใน |
| **PE_D (Probable Error in Deflection)** | deflection ที่ 50% ตกอยู่ภายใน |
| **Fork** | การเปลี่ยน QE (mil) เพื่อเลื่อน MPI ไป 4 PE_R |

**Dispersion zones**: แบ่ง 8 โซน — 50% ตกใน ±1 PE_R, 82% ใน ±2 PE_R, 96% ใน ±3 PE_R

^dispersion-pe-definitions

## Target Effects (Terminal Ballistics)

| ผลกระทบ | ความหมาย |
|--------|---------|
| **Destruction** | ทำลายถาวร (30%+ casualties) — ต้องการ direct hit หรือ precision |
| **Neutralization** | หยุดการปฏิบัติชั่วคราว (10%+ casualties) |
| **Suppression** | จำกัดความสามารถ — ใช้ VT/HE ระยะสั้น |

## Guide for Cannon Attack (Table 3-2 สรุป)

| เป้าหมาย | Projectile | Fuze | ผล |
|---------|-----------|------|-----|
| Personnel (open) | HE | VT/Time | Destruction/Neutralization |
| Personnel (cover) | HE, APICM | Delay, M577 | Neutralization |
| Tanks | HE, DPICM | Proximity/M577 | Suppression/Neutralization |
| Trucks | HE, DPICM | Proximity | Destruction |
| Command Post | HE, DPICM | Proximity/M577 | Neutralization/Destruction |

## Munitions Effects Summary

| กระสุน | คำอธิบาย |
|--------|---------|
| **HE** | High Explosive — สะเก็ด+blast, ใช้ได้กับ 105/155mm |
| **RAP/HERA** | Rocket-Assisted Projectile — range ไกลขึ้น |
| **WP** | White Phosphorus — ควัน + ไฟ — 105/155mm |
| **ILLUM** | Illumination — จุดร่มชูชีพ กลางคืน |
| **APICM (M449)** | Anti-personnel ICM — 60 grenades, 100×60m pattern |
| **DPICM (M483A1, M864)** | Dual-purpose ICM — anti-personnel + anti-armor |
| **FASCAM** | Scatterable mines (ADAM = anti-personnel, RAAMS = anti-armor) |
| **SADARM (M898)** | Sense & Destroy Armor — targeting sensor submunitions |
| **Excalibur (M982)** | GPS-guided, 8-37.5km, HOB 3.7m, high-angle fire only |
| **PGK** | Precision Guidance Kit (M1156 fuze) — fits M549A1/M795 |

---

## ความสัมพันธ์กับ Firing Table

[[ch07-firing-tables|Firing Table]] เป็นผลของการวัด exterior ballistics จริง ๆ ภายใต้ **standard conditions**:
- Standard MV
- Standard projectile weight
- No wind
- Standard air temperature (15°C)
- Standard air density (1.206 kg/m³)
- No rotation of earth

ทุก correction ใน [[ch11-meteorological-techniques|Ch.11 Met]], [[ch08-site|Ch.8 Site]], [[ch09-fire-mission-processing|Ch.9 Computation]] คือการปรับจาก standard → actual conditions

---

## ดูเพิ่มเติม

- [[ch07-firing-tables|Ch.7 Firing Tables (TFT/GFT)]]
- [[ch08-site|Ch.8 Site (VI, ∠SI, CAS, QE)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques]]
- [[ch16-ammunition|Ch.16 Ammunition (Projectiles, Fuzes, Propellant)]]
