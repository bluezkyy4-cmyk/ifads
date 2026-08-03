# Ch.4 — Muzzle Velocity Management

## คำนิยาม (MV Terms)

| คำ | ความหมาย |
|----|---------|
| **MV** | Muzzle Velocity — ความเร็วกระสุนที่ปากลำกล้อง (หน่วย: 0.1 m/s) |
| **Standard MV** | MV มาตรฐานตาม [[ch07-firing-tables|TFT]] สำหรับ weapon+propellant+charge combination |
| **MVV** | Muzzle Velocity Variation — ผลต่างจาก standard MV (±0.1 m/s) |
| **Shooting Strength (SS)** | การสูญเสีย MV จาก tube wear (erosion) — **เสมอเป็นลบ** |
| **Ammunition Efficiency** | = Projectile Efficiency + Propellant Efficiency |
| **Propellant Efficiency (PE)** | ผลต่างของ propellant lot จาก standard |
| **Projectile Efficiency** | ผลต่างน้ำหนักกระสุนจาก standard (≤±1.5 m/s) |
| **Calibrated MV** | MVS readout ที่แก้ไขด้วย MVCT แล้ว = **MVV** |
| **Historical MV** | Calibrated MV ที่บันทึกใน logbook |
| **Erosion (EFC)** | Equivalent Full Charge — วัดการสึกหรอของลำกล้อง |

## สูตรหลัก

```
MVV = Shooting Strength (SS) + Propellant Efficiency (PE)

Calibrated MV = MVS Readout Average + MVCT Correction
              = Standard MV + MVV

PE = MVV − SS   (คำนวณหลัง calibration เพื่อบันทึก PE สำหรับอนาคต)
```

^mvv-formula

## ลำดับความสำคัญในการหา MVV

1. **First Lot Calibration** (baseline) — แม่นยำที่สุด
2. **Predictive MV Technique** — MVV = SS + PE (ใช้เมื่อ calibrate ไม่ได้)
3. **Subsequent Lot Inferred Calibration** — อนุมานจาก lot ก่อน

## Table 4-1: Projectile Families & Preferred Charges

| ขนาด | กระสุน | Propellant | Preferred Charge |
|------|--------|-----------|-----------------|
| 105mm | HE (M1) | M67 | 1-2, 3-5, 6-7 |
| 105mm | DPICM (M915) | M200 | 8 |
| 155mm | HE (M107) | M232A1 | 4 |
| 155mm | HE (M795) | M232A1 | 4 |
| 155mm | RAP (M549) | M232A1 | 4 |
| 155mm | DPICM (M864) | M232A1 | 4 |
| 155mm | Excalibur (M982) | M232A1 | 3-4 |

## First Lot Calibration (Baseline)

**ขั้นตอนใช้ DA Form 4982-1 (M90 Velocimeter Worksheet)**

| ขั้น | การกระทำ |
|------|---------|
| 1-6 | บันทึก Admin data, Weapon bumper/tube, Powder temp |
| 7-12 | บันทึก MVS readout rounds 1-8, คำนวณ Readout Average |
| 10 | **ทิ้งค่าที่ห่างจาก average เกิน ±3.0 m/s** |
| 13-18 | หา MVCT correction จาก projectile weight + propellant temp |
| 19 | **Calibrated MV = Readout Average + MVCT Correction** |

**ข้อกำหนด**: ใช้อย่างน้อย **6 นัด** ภายใน **20 นาที** | warm-up rounds แนะนำ

## Muzzle Velocity Correction Tables (MVCT)

- แก้ไขความต่างของ projectile square weight + propellant temperature
- หน่วย: ±m/s เทียบกับ standard weight + temp
- ฝั่งซ้าย: อุณหภูมิ (°F), ด้านบน: projectile weight (squares)
- ค่า **4SQ = standard** (ตัวเลขไม่มี sign = บวก)

## Determination of Shooting Strength (จาก POG/EFC)

| ขั้น | การกระทำ |
|------|---------|
| 1 | อ่าน Pullover Gauge (POG) จาก DA Form 2408-4 |
| 2 | เปิด TFT ดู "Approximate Losses in MV" → หา EFC จาก POG reading |
| 3 | คำนวณ EFC จากนัดที่ยิงหลัง POG = rounds × erosion factor |
| 4 | รวม EFC ทั้งหมด |
| 5 | เปิดตาราง MV Loss → หา SS (m/s) จาก cumulative EFC |
| 7 | เปิด Propellant Efficiency table → หา PE |
| 8 | **MVV = SS + PE** |

**หมายเหตุ**: SS เสมอเป็นลบ

## Transferring MVVs

**ลำดับการถ่ายโอน (Bag charges M3A1/M4A2)**
1. Same Charge
2. Transfer down 1 charge → up 1 → down 2 → up 2 → preferred → restricted

**MACS (M232A1)**: ถ่ายโอนระหว่าง 3H-5H เท่านั้น (preferred = 4H)

## DA Forms ที่เกี่ยวข้อง

| Form | ชื่อ | ใช้งาน |
|------|------|--------|
| DA 4982-1 | M90 Velocimeter Worksheet | บันทึก readout + คำนวณ calibrated MV |
| DA 4982 | Muzzle Velocity Record | บันทึก calibration ถาวร (logbook) |
| DA 2408-4 | Weapon Record Data | บันทึก tube serial, EFC, POG reading |

## ความสำคัญต่อโปรแกรม FDC

- MVV ที่ถูกต้องคือปัจจัยหลักในการแก้ range
- โปรแกรมควรให้ผู้ใช้ป้อน MVV ต่อกระบอกต่อ charge group
- ถ้าไม่มีข้อมูล: ใช้ MVV = 0 (ยิง standard MV)
- ควรบันทึก MVV ใน FiringUnit record ใน database

---

## ดูเพิ่มเติม

- [[ch03-ballistics|Ch.3 Ballistics (Interior/Exterior)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (TFT/GFT)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques (Met+VE)]]
- [[ch16-ammunition|Ch.16 Ammunition (Propellant Lots, EFC)]]
