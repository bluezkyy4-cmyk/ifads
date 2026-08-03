# Ch.1 — The Gunnery Problem

## 6-Step Solution to the Gunnery Problem

| ขั้น | ชื่อ | รายละเอียด |
|------|------|-----------|
| 1 | Target Location | ระบุพิกัดเป้าหมาย (Grid / Polar / Shift) |
| 2 | Chart Data | คำนวณ chart range และ chart deflection จาก [[ch06-chart\|Firing Chart]] |
| 3 | Firing Data | ค้นหาข้อมูลจาก [[ch07-firing-tables\|Firing Tables]] (QE, deflection, fuze setting, TOF) |
| 4 | Met Correction | ปรับแก้ [[ch11-meteorological-techniques\|met]] (ลม, อุณหภูมิ, ความหนาแน่นอากาศ) |
| 5 | Other Corrections | ปรับแก้ [[ch08-site\|site]], drift, propellant temp, non-standard projectile |
| 6 | Verification | FDO ตรวจสอบก่อนออก [[ch05-fire-mission-messages\|Fire Order]] |

^6-step-solution

## Field Artillery Gunnery Team

```
Observer / Forward Observer (FO)
    └─► ส่ง [[ch05-fire-mission-messages|Call for Fire (CFF)]]

Target Acquisition
    └─► ระบุเป้าหมาย, หาพิกัด

[[ch02-battery-organization|Fire Direction Center (FDC)]]
    ├─ FDO  (Fire Direction Officer)
    ├─ CFCS (Chief Fire Control Sergeant)
    ├─ Computer (HCO / VCO)
    └─ RTO

Firing Battery
    └─► รับ Fire Order → ยิง
```

## Five Requirements for Accurate Fire

1. **Accurate target location** — Observer รายงานพิกัดแม่นยำ
2. **Accurate firing unit location** — GP (Gun Position) ที่แน่นอน
3. **Accurate weapon and ammunition information** — weapon data card, ammo lot
4. **Accurate meteorological information** — Met message หรือ concurrent met
5. **Accurate computational procedures** — คำนวณถูกต้องตามขั้นตอน TC นี้

^five-requirements

## Tactical vs Technical Fire Direction

| ประเภท | ผู้รับผิดชอบ | เนื้อหา |
|--------|------------|--------|
| **Tactical** | FDO | เลือกหน่วยยิง, type of fire, ammo, ลำดับความสำคัญ |
| **Technical** | CFCS / Computer | คำนวณ QE, deflection, fuze setting |

^tactical-vs-technical

## หมายเหตุสำคัญ
- FDO คือผู้มีอำนาจ **tactical** — เป็นผู้ตัดสินใจว่าจะยิงหรือไม่
- CFCS ควบคุม **technical** accuracy — รับผิดชอบตัวเลขถูกต้อง
- ทั้งสองต้องตรวจสอบซึ่งกันและกัน (**cross-check**)

---

## ดูเพิ่มเติม

- [[ch02-battery-organization|Ch.2 Battery Organization & FDC Roles]]
- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (CFF & Fire Order)]]
- [[ch06-chart|Ch.6 Firing Chart]]
- [[ch07-firing-tables|Ch.7 Firing Tables (TFT/GFT)]]
- [[ch08-site|Ch.8 Site]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques]]
- [[ch14-safety|Ch.14 Safety Procedures]]
