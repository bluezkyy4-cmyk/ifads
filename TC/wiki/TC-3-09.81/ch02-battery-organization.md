# Ch.2 — Organization for Gunnery

## รูปแบบการจัด Battery

### Battery-Based (ส่วนใหญ่ใช้)
- 1 Battery = 3 Platoon × 2 section × 1 gun = **6 กระบอก**
- FDC ระดับ Battery ควบคุมทั้ง 6 กระบอก

### Platoon-Based
- แต่ละ Platoon มี FDC ของตัวเอง (2 กระบอก/platoon)
- ใช้เมื่อต้องกระจาย sections ไปสนับสนุนหลายหน่วย

## Battery FDC Roles

| ตำแหน่ง | หน้าที่ |
|---------|--------|
| **FDO** (Fire Direction Officer) | ผู้บังคับ FDC, ตัดสินใจ tactical, ออก fire order, safety |
| **CFCS** (Chief Fire Control Sergeant) | ควบคุม technical computation, cross-check คำตอบ |
| **Fire Direction Computer** | คำนวณ QE/deflection/fuze จาก firing table |
| **HCO** (Horizontal Control Operator) | จัดการ chart, plot target/GP, คำนวณ chart data |
| **VCO** (Vertical Control Operator) | คำนวณ site, altitude difference |
| **RTO** (Radio Telephone Operator) | รับ/ส่ง radio, บันทึก traffic |

^battery-fdc-roles

## Battalion FDC

| ตำแหน่ง | หน้าที่ |
|---------|--------|
| S3 / Fire Direction Officer (Bn) | ควบคุม tactical fire direction ระดับ Bn |
| Assistant S3 | ช่วย S3 |
| Fire Control Chief (Bn) | ควบคุม technical ระดับ Bn |
| Computer Section | คำนวณ, บำรุงรักษาข้อมูล firing table |

## Two Modes of Operation

### Battalion-Directed
- Bn FDC รับ CFF → คำนวณ → ส่ง fire order ให้ Battery
- ใช้เมื่อ Bn ต้องการควบคุม mass fires หรือ priority

### Autonomous (Battery)
- Battery FDC รับ CFF โดยตรง → คำนวณ → ออก fire order เอง
- ใช้เมื่อถูก OPCON ให้ maneuver unit หรือ direct support

## การสื่อสารภายใน FDC

```
Observer ──[[[ch05-fire-mission-messages|CFF]]]──► RTO ──► FDO
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
                 HCO (chart)      Computer (table)
                    │                   │
                    └──────► CFCS ◄─────┘
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
               FDO ตรวจ         RTO ──[Fire Order]──► Battery
```

## ข้อกำหนด TC 3-09.81
- FDO ต้องตรวจสอบ fire order ก่อนส่งทุกครั้ง
- CFCS ต้อง cross-check คำตอบของ Computer
- HCO บันทึก target ทุกตัวบน chart
- RTO บันทึก traffic ทุก transmission ใน fire mission log

---

## ดูเพิ่มเติม

- [[ch01-gunnery-problem|Ch.1 The Gunnery Problem]]
- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (CFF & Fire Order)]]
- [[ch06-chart|Ch.6 Firing Chart]]
- [[ch07-firing-tables|Ch.7 Firing Tables (TFT/GFT)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch14-safety|Ch.14 Safety Procedures]]
