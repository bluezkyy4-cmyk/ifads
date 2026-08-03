# Ch.17 — Digital Fire Control Systems / ระบบอำนวยการยิงดิจิทัล

## Section I: ภาพรวมระบบ

### ระบบดิจิทัลในการอำนวยการยิง

| ระบบ | ชื่อเต็ม | ระดับ | หน้าที่ |
|------|--------|-------|--------|
| **AFATDS** | Advanced Field Artillery Tactical Data System | BN / BDE | ประมวลผล mission, routing, planning |
| **ILMS** | Indirect-fire Livery Management System | Battery / BN | ควบคุม fire mission ระดับ battery |
| **BTRY BUCS** | Battery Computer System | Battery | คำนวณ firing data ที่ battery |
| **GFU** | Gun Fire Unit | Howitzer | รับ data จาก BCS → แสดงที่กระบอก |
| **MDCS** | Mission Data Converter/Set | Howitzer | แปลง data → ชุดกระบอก |

### โครงสร้าง Digital Network (ตัวอย่าง Artillery Battalion)

```
Brigade FDC (AFATDS)
    │
    ├── Battalion FDC (AFATDS)
    │       │
    │       ├── Battery A FDC (BTRY BUCS)
    │       │       └── Howitzer 1-6 (GFU/MDCS)
    │       │
    │       ├── Battery B FDC (BTRY BUCS)
    │       │       └── Howitzer 1-6 (GFU/MDCS)
    │       │
    │       └── Battery C FDC (BTRY BUCS)
    │               └── Howitzer 1-6 (GFU/MDCS)
    │
    └── Observer → FBCB2 / TIGR / DACAS → AFATDS
```

---

## Section II: AFATDS (Advanced Field Artillery Tactical Data System)

### ความสามารถหลัก

| ความสามารถ | คำอธิบาย |
|-----------|---------|
| **Mission Routing** | รับ CFF → เลือก Best Available Weapon (BAW) → ส่งต่อ |
| **BAW Selection** | เลือกหน่วยยิงที่ดีที่สุดตาม: range, ammo, status |
| **Fire Planning** | วาง Target List, H&I plan, FPF |
| **Airspace Deconfliction** | ประสานกับ aviation ผ่าน AFATDS |
| **Terrain Analysis** | ตรวจสอบ safety, clearances, firing fans |
| **Net Management** | ควบคุม radio/data network ทั้ง battery |

### กระบวนการ Digital Mission (AFATDS)

```
1. Observer ส่ง CFF → AFATDS (ผ่าน FBCB2 หรือ radio)
2. AFATDS ตรวจ target location vs restrictions (NFA/RFA)
3. AFATDS เลือก BAW → ส่ง Mission ไป Battery BUCS
4. Battery BUCS คำนวณ firing data → ส่งไป GFU
5. Section Chief ยืนยัน → ยิง
6. AFATDS รับ status → update mission record
```

### Best Available Weapon (BAW) Algorithm

AFATDS พิจารณาตามลำดับ:
1. **Can fire?** — range, restrictions, ammo available
2. **Which is best?** — PE_R ต่ำสุด, response time เร็วสุด
3. **Mass?** — ต้องการหลาย battery หรือไม่

---

## Section III: Battery Computer System (BTRY BUCS)

### หน้าที่ BTRY BUCS

- รับ mission จาก BN AFATDS
- คำนวณ **firing data** (QE, Deflection, Fuze Setting) ต่อ howitzer แต่ละกระบอก
- ส่งผ่าน digital link ไปยัง GFU ที่ howitzer

### ข้อมูลที่ BTRY BUCS ต้องการ

| ข้อมูล                | ที่มา                            |
| --------------------- | -------------------------------- |
| Firing table data     | TFT digitized database           |
| Gun position (survey) | PADS หรือ GPS                    |
| MV calibration        | Velocity radar readings          |
| Met message           | Battalion meteorological section |
| Propellant lot        | Manually entered                 |

### Manual Backup (BUCS Down)

เมื่อ BUCS ไม่ทำงาน:
1. FDC ใช้ **TFT + GFT manual** คำนวณ
2. ส่งข้อมูลทาง **voice radio** เหมือน manual mission
3. Section Chief ใช้ **Gunner's Quadrant** ยืนยัน QE

---

## Section IV: Howitzer Gun Fire Unit (GFU)

### อุปกรณ์ที่ Howitzer

| อุปกรณ์ | หน้าที่ |
|--------|--------|
| **GFU Display** | แสดง QE, Deflection, Charge, Fuze Setting ที่รับจาก BUCS |
| **EPIAFS** | Enhanced Position and Azimuth Determining System — survey อัตโนมัติ |
| **PADS** | Position and Azimuth Determining System — เดิม |
| **SAASM GPS** | ระบุตำแหน่ง gun position แม่นยำ |

### Digital vs Manual Check

```
Digital: GFU รับ data → แสดงบนจอ → Section Chief ยืนยัน
Manual check: Section Chief อ่าน QE ด้วย Gunner's Quadrant
              ต้องตรง ± 1 mil กับ data ที่แสดง
```

---

## Section V: Observer Digital Systems

### FBCB2 (Force XXI Battle Command Brigade and Below)

- tablet/ruggedized computer สำหรับ observer
- ส่ง **CFF digital** ไปยัง AFATDS โดยตรง
- แสดง **map + target overlay** + status mission

### DACAS / AISI

- **Digital Artillery Call for fire And Sensor Integration**
- อนาคต: sensor → AFATDS → mission อัตโนมัติ (ไม่ต้องมี observer)

### TIGR (Tactical Ground Reporting System)

- รายงาน intelligence + target ผ่าน digital
- sync กับ AFATDS

---

## Section VI: Digital CFF Format

### Digital CFF Elements (AFATDS format)

```
[WARNING ORDER]
[UNIT IDENTIFICATION]
[TARGET LOCATION] - 10-digit MGRS
[TARGET DESCRIPTION]
[METHOD OF ENGAGEMENT]
[METHOD OF CONTROL]
[REMARKS]
```

ความต่างจาก Voice CFF:
- ไม่มี 3-transmission — ส่งครั้งเดียว
- Target location: **10-digit MGRS** (ละเอียด 1m)
- ไม่ต้องมี "OVER/OUT" procedures

---

## Section VII: Met Message Digital Integration

### Meteorological Data Flow

```
Met Observer → Met Station → BN Met Officer
    ↓
Met Message (DA Form 4200 digital format)
    ↓
AFATDS → แจกจ่ายไปทุก Battery FDC
    ↓
BTRY BUCS → ใช้ met data ในการคำนวณ correction
```

### Met Zones ใน AFATDS

- AFATDS แบ่ง **met zones** ตาม ballistic trajectory zone (เหมือน Line Number ใน TFT Table A)
- Battery ที่ต่างระดับ QE จะใช้ met zone ต่างกัน

---

## Section VIII: Degraded Operations / การทำงานเมื่อระบบล้ม

### Priority ของ Fallback

```
Level 1: Full Digital (AFATDS → BUCS → GFU) ← ปกติ
Level 2: Voice + BUCS (AFATDS down, BUCS ยังทำงาน)
Level 3: Voice + Manual TFT (BUCS down)
Level 4: Voice + GFT (emergency — เร็วแต่ละเอียดน้อย)
```

^digital-fallback-levels

### การ Transition ระหว่าง Digital → Manual

1. FDO ประกาศ "GOING MANUAL" ทุก station
2. FDC ย้ายไปทำงานบน **Manual Computation Form (DA Form 6)**
3. ใช้ **GFT** คำนวณ Elevation, TOF, Drift
4. ส่ง Fire Commands ทาง voice radio

---

## Section IX: ระบบ FDC โปรแกรม (This Project)

### โครงสร้างที่สอดคล้องกับ TC 3-09.81

| TC 3-09.81 System | โปรแกรมนี้ |
|------------------|-----------|
| AFATDS (BN level) | ยังไม่มี — ใช้ Scenario-level FDC |
| BTRY BUCS | `computationEngine.js` |
| GFU Display | ComputationPanel, FiringSheet |
| CFF Digital Form | CFFForm.jsx |
| Met Integration | MetInput → computationEngine |
| Firing Chart | FiringChart.jsx (canvas-based) |

### Computation Engine — Digital Equivalent

```
Input:
- Target grid (10-digit equivalent) → CFF
- Firing Unit grid + azimuth
- Met corrections
- MV calibration

Process (computationEngine.js):
- Table F interpolation → EL, TOF, Drift, FS
- Met corrections (wind, air temp, density)
- Site computation (VI, ∠SI, CAS)
- Deflection (LARS rule)
- HOB correction (TIME/PROX fuze)

Output:
- QE, Deflection, Charge, Fuze Setting, Fork
- Angle T, PE_R, TOF
```

### ขั้นตอนต่อไปสำหรับโปรแกรม

| Priority | Feature | Chapter อ้างอิง |
|----------|---------|----------------|
| High | Sheaf computation (Converged/Open) | [[ch15-techniques-of-fire\|Ch.15]] |
| High | ILLUM HOB/FS computation | [[ch13-special-missions\|Ch.13]] |
| High | Safety Fan overlay | [[ch14-safety\|Ch.14]] |
| Medium | Danger Close alert | [[ch14-safety\|Ch.14]] |
| Medium | TOT / TTF computation | [[ch15-techniques-of-fire\|Ch.15]] |
| Medium | Zone/Sweep volley list | [[ch15-techniques-of-fire\|Ch.15]] |
| Low | FASCAM report generator | [[ch13-special-missions\|Ch.13]] |
| Low | Copperhead TOF timing | [[ch13-special-missions\|Ch.13]] |
| Low | Multi-battery Mass Fire | [[ch15-techniques-of-fire\|Ch.15]] |

^feature-priority

---

## Quick Reference: Digital Abbreviations

| ย่อ | เต็ม |
|-----|------|
| AFATDS | Advanced Field Artillery Tactical Data System |
| BAW | Best Available Weapon |
| BTRY BUCS | Battery Computer System |
| CAS | Close Air Support |
| DACAS | Digital Artillery Call for fire And Sensor Integration |
| EPIAFS | Enhanced Position and Azimuth Determining System |
| FBCB2 | Force XXI Battle Command Brigade and Below |
| GFU | Gun Fire Unit |
| ILMS | Indirect-fire Livery Management System |
| MDCS | Mission Data Converter/Set |
| MGRS | Military Grid Reference System |
| PADS | Position and Azimuth Determining System |
| SAASM | Selective Availability Anti-Spoofing Module (GPS) |
| TIGR | Tactical Ground Reporting System |

---

## ดูเพิ่มเติม

- [[ch04-mv-management|Ch.4 MV Management (Velocity Radar, Calibration)]]
- [[ch05-fire-mission-messages|Ch.5 Fire Mission Messages (Digital CFF)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (TFT Database, GFT)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (BTRY BUCS equivalent)]]
- [[ch11-meteorological-techniques|Ch.11 Meteorological Techniques (Met Zones in AFATDS)]]
- [[ch13-special-missions|Ch.13 Special Missions (ILLUM, FASCAM, Copperhead)]]
- [[ch14-safety|Ch.14 Safety (NFA/RFA in AFATDS, Safety Fan)]]
- [[ch15-techniques-of-fire|Ch.15 Techniques of Fire (Sheaf, TOT, Zone/Sweep, FPF)]]
