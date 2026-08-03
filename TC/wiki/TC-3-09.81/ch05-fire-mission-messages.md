# Ch.5 — Fire Mission Messages

Fire mission มี **3 สาร** หลัก:
1. **Fire Order** — FDO → ออกคำสั่งยิง (tactical)
2. **Message to Observer (MTO)** — RTO → แจ้ง observer
3. **Fire Commands** — RTO/HCO → ส่งข้อมูลยิงให้ Battery

---

## Section I: Fire Order (10 Elements)

### Elements ของ Fire Order

| # | Element | คำอธิบาย |
|---|---------|---------|
| 1 | **UNIT TO FIRE** | BTRY, PLT, LEFT, CENTER, RIGHT, หมายเลขกระบอก |
| 2 | **ADJUSTING ELEMENT AND/OR MOF** | กระบอกที่ adjust + Projectile/Lot/Charge/Fuze in adj |
| 3 | **BASIS FOR CORRECTIONS** | Digital, TFT, GFT, Met+Velocity Error |
| 4 | **DISTRIBUTION (Sheaf)** | PARALLEL, CONVERGED, OPEN, SPECIAL |
| 5 | **SPECIAL INSTRUCTIONS** | วิธีควบคุมเวลายิง + คำสั่งพิเศษ |
| 6 | **METHOD OF FIRE FOR EFFECT** | จำนวนนัด FFE (ต้องประกาศเสมอ) |
| 7 | **PROJECTILE IN EFFECT** | ชนิดกระสุน FFE |
| 8 | **AMMUNITION LOT AND CHARGE IN EFFECT** | lot + charge สำหรับ FFE |
| 9 | **FUZE IN EFFECT** | ชนิด fuze FFE |
| 10 | **TARGET NUMBER** | เลขเป้าหมาย (2 อักษร + 4 ตัวเลข) |

^fire-order-elements

### Shell/Fuze SOP (Element 9)

| Shell | Fuze | ประกาศ |
|-------|------|--------|
| HE | Q, TI, VT, DLY, CP | 'FUZE' เท่านั้น |
| Base Ejecting (ICM, ILLUM, FASCAM, M825) | TI | 'SHELL' เท่านั้น |
| WP หรือ RAP | Q | 'SHELL' เท่านั้น |
| WP หรือ RAP | TI, VT | 'SHELL and FUZE' |

### Distribution (Sheaf) Types

| ชนิด | คำอธิบาย |
|------|---------|
| **CONVERGED** | ทุกกระบอกชี้จุดเดียว |
| **PARALLEL** | pattern เหมือนแนว gun line |
| **OPEN** | ห่างกัน 1 EBW (155mm = 50m, 105mm = 35m) |
| **SPECIAL: LINEAR** | กระจายตามแนวที่กำหนด |
| **SPECIAL: RECTANGULAR** | กระจาย 2 มิติ |
| **SPECIAL: CIRCULAR** | กระจายบน concentric circle |
| **SPECIAL: IRREGULAR** | กระจายตาม grid ที่กำหนด |

### Special Instructions (Element 5)

| คำสั่ง | ความหมาย |
|-------|---------|
| **WHEN READY (WR)** | ค่า default — section chief สั่งยิงเองได้ |
| **AT MY COMMAND (AMC)** | FDO ควบคุมเวลา |
| **BY PIECE AT MY COMMAND (BPAMC)** | FDO ควบคุมทีละกระบอก |
| **BY ROUND AT MY COMMAND (BRAMC)** | FDO ควบคุมทีละ volley |
| **TIME ON TARGET (TOT)** | กำหนดเวลากระสุนถึงเป้า |
| **DO NOT LOAD (DNL)** | เตรียมแต่ไม่บรรจุ — ใช้เมื่อรอนาน |
| **CANCEL DO NOT LOAD (CDNL), QUADRANT xxx** | ยกเลิก DNL แล้วบรรจุยิง |
| **HIGH ANGLE (HA)** | ยิงมุมสูงกว่า 800 mil |
| **SWEEP x MILS, x DEFLECTIONS** | ยิงหลาย deflection (แนวกว้าง) |
| **ZONE x MILS, x QUADRANTS** | ยิงหลาย QE (แนวลึก) |
| **USE GUNNER'S QUADRANT** | ใช้ gunner's quadrant ตรวจสอบ (danger close, registration) |
| **SPECIAL CORRECTIONS** | แจ้งว่าจะมีข้อมูลพิเศษแยกส่ง |
| **CTGPC** | Cancel Terrain Gun Position Corrections |

^special-instructions

### TOT Techniques
- **Specific time**: `TOT 0915` — Bn ประกาศ time hack ก่อน
- **TOT X MINUTES FROM MY MARK**: แต่ละ FDC นับถอยหลังจาก MARK
- **SHORT COUNT TOT** (preferred): `TOT 40 SECONDS FROM MY MARK, 5,4,3,2,1 MARK`
  - Bn FDO บวก 10 วินาที reaction time ให้ TOF ยาวสุด
  - แต่ละ Battery ลบ TOF ของตนออกจากเวลาที่ประกาศ → เวลาที่ต้องยิง

---

## Section II: Message to Observer (MTO)

**4 Elements** — RTO ส่งหลัง FDO ออก fire order:

| # | Element | ตัวอย่าง |
|---|---------|--------|
| 1 | **Units to Fire** | `MTO KILO` / `MTO HOTEL, KILO` |
| 2 | **Changes/Additions to CFF** | `TIME IN EFFECT`, `HA, VT IN EFFECT` |
| 3 | **Number of Rounds** | `3 ROUNDS` |
| 4 | **Target Number** | `TARGET NUMBER AA7300` |

### Additional Information ที่ประกาศตาม MTO

| ข้อมูล | เงื่อนไข |
|--------|---------|
| **PROBABLE ERROR IN RANGE GREATER THAN 38 METERS** | area fire — PE_R ≥ 38m |
| **PROBABLE ERROR IN RANGE GREATER THAN 25 METERS** | precision fire — PE_R ≥ 25m |
| **[[ch06-chart\|ANGLE T]] xxx** | Angle T ≥ 500 mils — ประกาศ nearest 100 mils |
| **TIME OF FLIGHT xx SECONDS** | moving target, high angle, aerial obs, หรือตามคำขอ |
| **SPLASH** | แจ้งว่ากระสุนจะถึงใน 5 วินาที (aerial obs, high angle, ตามคำขอ) |

### SHOT และ ROUNDS COMPLETE
- **SHOT**: แจ้งทุกครั้งที่ยิงใน adjust phase
- **ROUNDS COMPLETE**: แจ้งเมื่อนัดสุดท้ายของ volley ออกหมด

---

## Section III: Fire Commands (11 Elements)

**Fire Commands** = ข้อมูลทางเทคนิคที่ส่งให้ howitzer section

| # | Element | Initial | Subsequent |
|---|---------|---------|-----------|
| 1 | WARNING ORDER | เสมอ | ไม่มี |
| 2 | PIECES TO FOLLOW/FIRE/MOF | เมื่อใช้ | เมื่อเปลี่ยน |
| 3 | SPECIAL INSTRUCTIONS | เมื่อใช้ | เมื่อเปลี่ยน |
| 4 | PROJECTILE | เมื่อไม่ standard | เมื่อเปลี่ยน |
| 5 | AMMUNITION LOT | เมื่อไม่ standard | เมื่อเปลี่ยน |
| 6 | CHARGE | **เสมอ** | เมื่อเปลี่ยน |
| 7 | FUZE | เมื่อไม่ standard | เมื่อเปลี่ยน |
| 8 | FUZE SETTING | เมื่อใช้ | เมื่อเปลี่ยน |
| 9 | DEFLECTION | **เสมอ** | เมื่อเปลี่ยน |
| 10 | **QUADRANT** | **เสมอ** | **เสมอ** |
| 11 | METHOD OF FFE | เมื่อใช้ | เมื่อเปลี่ยน |

^fire-commands-elements

> **กฎสำคัญ**: QUADRANT ต้องประกาศทุก fire command — ทำให้ section ยิงได้ใน WR status

^quadrant-rule

---

## Massing of Fires

**4 เงื่อนไขสำหรับ [[ch15-techniques-of-fire|Massing]]**:
1. **Common survey** — ทุกหน่วยบน grid/azimuth เดียวกัน
2. **Accurate MV** — calibration/concurrent met ถูกต้อง
3. **Valid met corrections** — met ที่ใช้ร่วมกัน
4. **Accurate target location** — observer บน common survey

---

## Battalion Fire Order (เพิ่มเติมจาก Battery)

| Element | ความต่าง |
|---------|---------|
| **WARNING ORDER** | เพิ่ม: AF (Adjust Fire) หรือ FFE — ต้องประกาศเสมอ |
| **DISTRIBUTION** | = Target location (grid + altitude จาก CFF) |
| **UNIT TO ADJUST** | Battery ที่ทำ adjustment (call sign) |

ตัวอย่าง Fire Order: `AF, HOTEL, MIKE, GRID 3542 2235 ALT 350, TOT 0915, 10 ROUND I/E, HE I/E, VT I/E, TARGET AB7022`

---

## ความสัมพันธ์กับโปรแกรม FDC

- **FireOrderPanel.jsx** ครอบคลุม Elements 1-10 แล้ว
- Element ที่ยังขาด: **SWEEP/ZONE** computation (Special Instructions)
- **MTO** ควรมี panel แยกแสดง Angle T, PE_R, TOF
- **[[ch15-techniques-of-fire|TOT]]** ต้องการ: TTF = TOT − TOF (ยังไม่มีใน code)

---

## ดูเพิ่มเติม

- [[ch01-gunnery-problem|Ch.1 The Gunnery Problem]]
- [[ch02-battery-organization|Ch.2 Battery Organization & FDC Roles]]
- [[ch06-chart|Ch.6 Firing Chart (Angle T)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (PE_R, TOF)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[ch12-terrain-gun-position-corrections|Ch.12 TGPC (CTGPC)]]
- [[ch14-safety|Ch.14 Safety (Danger Close, USE GQ)]]
- [[ch15-techniques-of-fire|Ch.15 Techniques of Fire (Massing, TOT, Zone/Sweep)]]
