# Ch.16 — Ammunition / กระสุนปืนใหญ่

## Section I: โครงสร้างกระสุนปืนใหญ่

### ส่วนประกอบหลัก

```
┌──────────────────────────────────────────────────────┐
│  FUZE  │      PROJECTILE BODY      │ PROPELLANT │ PRIMER │
│  ชนวน  │       ตัวกระสุน          │  ดินส่ง    │ หัวจุด  │
└──────────────────────────────────────────────────────┘
```

| ส่วน | หน้าที่ |
|------|--------|
| **Fuze (ชนวน)** | กำหนดเวลา/วิธีการจุดระเบิด |
| **Projectile** | ตัวกระสุน — บรรจุ payload (HE, smoke, illuminant) |
| **Propellant** | ดินส่ง — ควบคุม MV และ charge |
| **Primer** | จุด propellant — ชนิด electric หรือ percussion |
| **Cartridge Case** | บรรจุ propellant สำเร็จ (Fixed/Semi-fixed ammo) |

### ชนิดการบรรจุ (Configuration)

| ชนิด | คำอธิบาย | ตัวอย่าง |
|------|---------|--------|
| **Fixed** | Projectile + Propellant + Case รวมกัน | 75mm, 105mm M1 |
| **Semi-fixed** | Projectile แยก / Propellant ใน case ปรับ charge ได้ | 105mm Howitzer |
| **Separate Loading** | แยกทั้งหมด — บรรจุทีละส่วน | 155mm, 203mm |

---

## Section II: Projectile Types (ชนิดกระสุน)

### 155mm Projectiles

| Projectile | ชื่อย่อ | น้ำหนัก | Payload |
|-----------|--------|---------|---------|
| **M107** | HE | 43.2 kg | TNT/Comp B |
| **M795** | HE-ER | 43.2 kg | Comp B — ผนังบาง debris มาก |
| **M549A1** | HE-RAP | 43.8 kg | Rocket Assisted — range เพิ่ม |
| **M485A2** | ILLUM | 39.6 kg | Illuminant flare + parachute |
| **M116A1** | WP Smoke | 38.5 kg | White Phosphorus |
| **M825A1** | RP Smoke | 40.9 kg | Red Phosphorus — ควันนานกว่า |
| **M483A1** | ICM/DPICM | 46.5 kg | 88 submunitions |
| **M864** | DPICM-BB | 47.8 kg | 72 submunitions + Base Bleed |
| **M712** | Copperhead | 54.4 kg | SALH guided |
| **M982** | Excalibur | 45.4 kg | GPS guided, extended range |
| **M898** | SADARM | 46.7 kg | 2 smart submunitions |

### 105mm Projectiles

| Projectile | ชนิด | น้ำหนัก |
|-----------|------|---------|
| **M1** | HE | 14.97 kg |
| **M60** | WP | 15.0 kg |
| **M84** | WP | 15.0 kg |
| **M314A3** | ILLUM | 14.7 kg |
| **M915** | HE (IMX-101 fill) | 14.97 kg |

---

## Section III: Fuze Types (ชนิดชนวน)

### ชนิดชนวนและการใช้งาน

| ชนิด | ชื่อย่อ | การทำงาน | ใช้เมื่อ |
|------|--------|---------|---------|
| **Point Detonating (PD) / Quick** | Q | แตกที่จุดกระทบทันที | เป้าหมายบนพื้น, soft target |
| **Delay** | DLY | หน่วงหลังกระทบ 0.05 sec | ทะลุวัสดุก่อนระเบิด |
| **Variable Time (VT)** | VT | Doppler radar — แตกเหนือพื้น | Anti-personnel, open terrain |
| **Proximity (PROX)** | PROX | เหมือน VT | ใช้แทนกันได้กับ VT |
| **Mechanical Time (MT)** | MT | ตั้งเวลาด้วย clockwork | ILLUM, WP (burst height) |
| **Electronic Time (ET)** | ET | ตั้งเวลาด้วยอิเล็กทรอนิกส์ | ILLUM ใหม่ — แม่นยำกว่า MT |
| **Multi-Option Fuze** | MTSQ | เลือก Q/DLY/Time/Proximity | M577, M762 — DPICM |
| **Base Detonating (BD)** | BD | แตกจากด้านท้ายกระสุน | HEAT (anti-armor) |

### M582 / M767 / ET Fuze Setting

```
FS (sec) = เวลาที่ชนวนนับถอยหลังก่อนระเบิด
อ่านจาก [[ch07-firing-tables|TFT]] Col 3 → FS ที่ฐาน range
แก้ไขด้วย Col 4 → ΔFS ต่อ 10m HOB (ดู [[ch09-fire-mission-processing|Ch.9 USDA Rule]])
```

### VT / PROX Burst Height

- มาตรฐาน: 8-15m เหนือ terrain
- ปรับไม่ได้โดยตรง — ขึ้นกับ Doppler sensor
- ถ้าต้องการ burst height ต่างออกไป: ใช้ MT/ET แทน

---

## Section IV: Propellant / ดินส่ง

### Charge Types

| ชนิด | ใช้กับ | หมายเหตุ |
|------|-------|---------|
| **Charge 1L-2L** (Low) | 155mm | ระยะใกล้ |
| **Charge 3H-5H** (High) | 155mm | ระยะกลาง |
| **Charge 4H M232A1** | 155mm | standard — PE_R ต่ำสุดที่ range 6000-14000m |
| **Charge 4H M231** | 155mm | ใช้กับ M109 older |
| **Charge 7** (Propelling) | 155mm | ระยะไกลสุด — ชนิด modular (MACS) |
| **Charge 1-7** | 105mm | แยกตาม increment |

### MACS (Modular Artillery Charge System)

- ชนิดดินส่งใหม่สำหรับ 155mm
- **Increment** = module ที่เพิ่มได้ทีละชิ้น
- **Charge 3-7**: ใช้ MACS L831 / L232 combination
- เผาไหม้หมด (Caseless) — ไม่มีกาก cartridge case

### Propellant Temperature Effect

```
ดูจาก TFT Table E
เมื่อ Temperature ↑ → MV ↑ → Range ↑
เมื่อ Temperature ↓ → MV ↓ → Range ↓
```

**กฎ**: วัด propellant temperature จากกระสุนที่บรรจุอยู่ (ไม่ใช่อุณหภูมิอากาศ)

---

## Section V: Lot Number และ MV Variation

### โครงสร้าง Lot Number

```
ตัวอย่าง: 18D002-009
18   = ปีผลิต (2018)
D    = ผู้ผลิต
002  = Lot batch
009  = Sub-lot
```

- แต่ละ lot มี **MV variation** ต่างกัน
- ต้องวัด MV จริงด้วย **gun chronograph** หรือ **velocity radar**
- บันทึก **MV reading** ต่อนัด → คำนวณ **Mean MV** + **Velocity Error (VE)**

### Equivalent Full Service Rounds (EFC)

- **EFC** = จำนวน "นัดมาตรฐาน" ที่ทำให้กระบอกปืนสึกหรอเท่ากัน (ดู [[ch04-mv-management|MV Management]])
- charge สูง = EFC มาก (สึกเร็วกว่า)
- บันทึก EFC สะสม → กำหนด **barrel life** เพื่อ condemn กระบอกปืน

| Charge | EFC ต่อนัด (155mm ตัวอย่าง) |
|--------|--------------------------|
| Charge 1L | 0.01 |
| Charge 3H | 0.05 |
| Charge 4H M232A1 | 0.10 |
| Charge 7 MACS | 1.00 |

^efc-per-charge

---

## Section VI: Interchangeability of Ammunition

### NATO Interoperability

- TFT **General Information** section ระบุ ammunition ที่ใช้ร่วมกันได้
- **Shaded = Combat Use Only** — ห้ามใช้ในการฝึก
- ต้องตรวจสอบ projectile weight (Sq) ก่อนใช้ table ต่าง lot

### Projectile Weight (Square / ตาราง)

```
ถ้า projectile weight ≠ standard:
Range correction = Col 18/19 (Table F) × ΔWeight (ตารางน้ำหนัก)
```

- ชั่งน้ำหนัก projectile batch แล้วเทียบกับ TFT standard weight
- บวก/ลบ range correction ตาม Col 18 (overweight) หรือ Col 19 (underweight)

---

## Section VII: Ammunition Safety and Storage

### ข้อห้ามในการใช้งาน

| สถานการณ์ | กระทำ |
|----------|-------|
| Fuze crack / damage | ห้ามใช้ — ทำลายหรือส่งคืน |
| Propellant เปียก/ชื้น | ห้ามใช้ — MV ไม่แน่นอน |
| Projectile ขึ้นสนิม (minor) | ใช้ได้ — เช็ดสนิมก่อน |
| Cartridge case บุบ | ห้ามใช้ — อาจ jam ใน chamber |
| Propellant temperature > 90°F | ลด Rate of Fire — cooling required |

### การเก็บรักษา

- เก็บในที่ร่ม พ้นแสงแดดและความชื้น
- อุณหภูมิ: 65-75°F (18-24°C) ดีที่สุด
- Stack ไม่เกิน 3 ชั้น — ชั้นล่างต้องมี dunnage
- **Lot แยก** — ห้ามปนกันเพราะ MV ต่างกัน

---

## Section VIII: Quick Reference

### Fuze-Projectile Combinations (155mm)

| Projectile | Q | DLY | VT | MT/ET | MTSQ | หมายเหตุ |
|-----------|---|-----|----|-------|------|---------|
| M107/M795 HE | ✓ | ✓ | ✓ | ✓ | ✗ | Standard HE |
| M549A1 RAP | ✓ | ✓ | ✓ | ✗ | ✗ | RAP |
| M485A2 ILLUM | ✗ | ✗ | ✗ | ✓ | ✗ | MT/ET only |
| M116/M825 Smoke | ✓ | ✗ | ✗ | ✓ | ✗ | Q หรือ MT |
| M483A1/M864 ICM | ✗ | ✗ | ✗ | ✗ | ✓ | MTSQ only |
| M712 Copperhead | — | — | — | — | — | Integral fuze |

^fuze-projectile-combinations

### Charge Selection vs Range (155mm ตัวอย่าง)

| Range (km) | Charge ที่ PE_R ต่ำสุด |
|------------|---------------------|
| 2-4 | 1L หรือ 2L |
| 4-7 | 2L หรือ 3H |
| 7-12 | 3H หรือ 4H |
| 12-18 | 4H M232A1 |
| 18-30 | Charge 7 MACS |

^charge-selection-155

---

## ความสัมพันธ์กับโปรแกรม FDC

- **Lot Database**: โปรแกรมต้องเก็บ lot number + MV reading ต่อ howitzer
- **EFC tracking**: สะสม EFC ต่อกระบอก — alert เมื่อถึง barrel life
- **Projectile weight correction**: Col 18/19 ต้องอยู่ใน TFT database
- **Fuze validation**: ระบบต้องตรวจว่า projectile-fuze combination ถูกต้อง
- **Charge temperature**: รับ propellant temperature → apply [[ch07-firing-tables|Table E]] correction อัตโนมัติ

---

## ดูเพิ่มเติม

- [[ch03-ballistics|Ch.3 Ballistics (Terminal Effects per Fuze Type)]]
- [[ch04-mv-management|Ch.4 MV Management (EFC, Propellant Efficiency)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (Fuze Setting Col 3/4, Charge Selection)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (Shell/Fuze/Charge selection)]]
- [[ch13-special-missions|Ch.13 Special Missions (ILLUM, DPICM, FASCAM, Copperhead)]]
