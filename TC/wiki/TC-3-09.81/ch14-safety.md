# Ch.14 — Safety Procedures / ขั้นตอนความปลอดภัย

## Section I: หลักการความปลอดภัยในการยิง

### ความรับผิดชอบ

| บุคคล | ความรับผิดชอบ |
|-------|-------------|
| **FDO (Fire Direction Officer)** | อนุมัติ firing data ทุก mission, ตรวจสอบ safety fan |
| **FDC Chief** | ตรวจ computation ทุก round |
| **COMPUTER** | คำนวณและตรวจสอบ data ก่อนส่ง |
| **RTO** | ส่งข้อมูลถูกต้อง ไม่แก้ไข |
| **Section Chief** | ตั้งกระบอกปืนตรงตาม Fire Commands |

---

## Section II: Safety Fan (พัดลมความปลอดภัย)

### คำนิยาม

**Safety Fan** = พื้นที่ในแนวกราฟิก ที่กระสุนต้องตกอยู่ในนั้นเพื่อป้องกัน friendly casualties

### โครงสร้าง Safety Fan (Figure 14-1)

```
          Max Range Line
         ╱              ╲
        ╱                ╲
LEFT   ╱    SAFE ZONE    ╲  RIGHT
LIMIT ╱                    ╲ LIMIT
     ╱                      ╲
    ───────────────────────────
              GUN
         Min Range Line (below)
```

### ส่วนประกอบของ Safety Fan

| ส่วน | คำอธิบาย | คำนวณจาก |
|------|---------|---------|
| **Max Range Line** | ระยะยิงไกลสุด (ไม่เกินนี้) | TFT Max Range + safety factor |
| **Min Range Line** | ระยะยิงใกล้สุด | TFT Min Range; หรือ Danger Close |
| **Left/Right Limit** | มุมด้านข้างที่ยิงได้ | มาจาก terrain, friendly positions |
| **Azimuth of Fire** | ทิศทางยิง หน่วยยิง | ทั่วไป = Gun-Target Line ± 500 mils |

### การสร้าง Safety Fan บนแผนที่

1. Plot ที่ตั้งหน่วยยิง (gun position)
2. วาด **Maximum Range Arc** จาก gun ที่ range สูงสุด
3. วาด **Minimum Range Arc** จาก gun ที่ range ต่ำสุด (หรือ DZ)
4. กำหนด **Left/Right Limits** ตามภูมิประเทศ + ตำแหน่ง friendly
5. ทั้งหมดนี้คือ Safety Fan — กระสุนต้อง **ตกอยู่ภายใน** พื้นที่นี้

### Maximum Ordinate Check

- ทุก mission ต้องตรวจสอบว่า **Maximum Ordinate (Max Ord)** ไม่ชน terrain กลางทาง
- Max Ord อ่านจาก **[[ch07-firing-tables|Table G]] Col 11**

```
ถ้า Max Ord > Terrain Clearance → ห้ามยิง (Trajectory Clearance Failed)
```

---

## Section III: Danger Close (ใกล้เขตอันตราย)

### คำนิยาม

**Danger Close** = เมื่อ target อยู่ภายใน **Safety Distance** จาก friendly troops (ดู [[ch09-fire-mission-processing|Ch.9]] และ [[ch13-special-missions|DPICM/FASCAM]])

### Safety Distance มาตรฐาน (TC 3-09.81)

| ระบบ | Fuze QUICK | Fuze VT/PROX | Fuze DELAY | ICM/DPICM |
|------|-----------|-------------|-----------|----------|
| **155mm** | 600 m | 750 m | 800 m | 1000 m |
| **105mm** | 400 m | 600 m | 600 m | 700 m |

^danger-close-distances

> **กฎเหล็ก**: ถ้า target-to-friendly distance < Safety Distance → ต้องรายงาน "DANGER CLOSE" ใน CFF Transmission 3

### กระบวนการ Danger Close Mission

1. **Observer รายงาน**: `DANGER CLOSE` (ระบุในกลุ่มที่ 4 ของ CFF)
2. **FDO ตรวจสอบ**: ยืนยัน range to friendly จาก grid/polar data
3. **FDO ออก Fire Order** พร้อม element: `DANGER CLOSE, USE GUNNER'S QUADRANT`
4. **Adjusting round**: ยิงเพียง **1 นัดต่อ volley** และ adjust ก่อน FFE
5. **Observer** ต้องมี **direct observation** เห็น impact
6. **FFE** ต้องได้รับ **อนุมัติจาก Commander** หากยังใกล้เกินกว่า SOP

### "CREEPING METHOD" ใน Danger Close

- ปรับทีละ **50m เพิ่มระยะ** เข้าหา friendly เพื่อลด PE_R risk
- ไม่ลด range เกินกว่า 100m ต่อครั้งเมื่ออยู่ใน Danger Close
- ใช้ **AIRBURST (VT)** แทน QUICK ถ้าเป็นไปได้ (PE_R ลดลงจาก terrain masking)

---

## Section IV: Firing Restrictions

### ประเภทของ Restrictions

| ประเภท | คำนิยาม | ผลต่อ FDC |
|--------|--------|---------|
| **No Fire Area (NFA)** | ห้ามยิงเด็ดขาด | Block mission ถ้า target/trajectory ผ่าน NFA |
| **Restricted Fire Area (RFA)** | ยิงได้เฉพาะเมื่อได้รับอนุมัติ | ต้องรับ clearance ก่อน |
| **Restricted Fire Line (RFL)** | เส้นแบ่ง — ห้ามยิงข้ามเส้น | ตรวจสอบ target grid vs RFL |
| **Coordinated Fire Line (CFL)** | เส้นที่ต้องประสาน | ต้องแจ้ง adjacent unit ก่อน |
| **Free Fire Area (FFA)** | ยิงได้เสรี | ตรวจสอบ target อยู่ใน FFA |
| **Airspace Coordination Area (ACA)** | ประสานกับ aviation | แจ้ง TOF + trajectory altitude |

### การตรวจสอบก่อนยิง (Pre-Fire Check)

```
FDO ต้องตรวจสอบ:
1. Target อยู่ใน Safety Fan หรือไม่?
2. Target อยู่ใน NFA หรือไม่?
3. Target ข้าม RFL หรือไม่?
4. Danger Close หรือไม่?
5. Max Ordinate ผ่านกลาง terrain ได้หรือไม่?
6. Aircraft ในพื้นที่หรือไม่?
7. Propellant/projectile อนุญาตใน SOP หรือไม่?
```

^pre-fire-check

---

## Section V: Minimum Quadrant Elevation / Minimum Safe Elevation

### Minimum Safe Elevation (MSE)

- ค่า QE ต่ำสุดที่ยิงได้เพื่อ **clearance กับ obstacles** (ต้นไม้, ยอดเขา, สิ่งก่อสร้าง) บน Gun-Target Line
- FDO ต้องทราบ **Vertical Clearance (VC)** สำหรับแต่ละ howitzer position

### Minimum QE (จาก Weapon Characteristics)

| Howitzer | Min QE |
|---------|-------|
| M109A5/A6 | −38 mil |
| M198 | −75 mil |
| M777 | −43 mil |

ถ้า QE ที่คำนวณได้ < Min QE ของปืน → **เปลี่ยน charge หรือเปลี่ยน gun position**

---

## Section VI: High-Angle Safety

- การยิง **High-Angle (QE > 800 mils)** ต้องการการตรวจสอบพิเศษ
- **Max Ordinate** จะสูงมาก — ต้องแจ้ง aviation authorities
- **Drift** จะสูงกว่า low-angle — ต้องตรวจสอบ left/right limits ใน Safety Fan
- **ห้ามยิง High-Angle** ถ้าไม่มีคำสั่งจาก FDO โดยตรง

### High-Angle Safety Fan

```
High-Angle trajectory ตกชัน → วงกลมผิดพลาดเล็กกว่า Low-Angle
แต่ Max Ordinate สูงมาก → อาจชน aircraft
```

---

## Section VII: Concurrent Operations Safety

### เมื่อยิงพร้อมกันหลายหน่วย (Massing)

- ต้องมี **Common Survey** ก่อน
- ต้องประสาน **Firing Timings** — ห้าม trajectory ผ่านพื้นที่เดียวกันในเวลาเดียวกัน
- แต่ละ Battery ต้องรู้ว่า Battery อื่นยิงที่ **azimuth** และ **range** อะไร

### Airspace Deconfliction

```
TOF สูงสุดในระบบ + 10 วินาที = เวลาที่ต้องปลอดอากาศยาน
แจ้ง Aviation: ห้าม altitude X ถึง Y เป็นเวลา Z วินาที
```

---

## Section VIII: Self-Imposed Safety Rules

### SAFE (ย่อ)

| ตัวอักษร | ความหมาย |
|---------|---------|
| **S** | Scan the range card / Safety Fan |
| **A** | Aim at the correct azimuth |
| **F** | Fire only on command |
| **E** | Evaluate every round before next command |

### ข้อห้ามเด็ดขาด

1. ห้ามยิงโดยไม่มี **QE ครบ** ในทุก Fire Command
2. ห้ามเปลี่ยน **fuze setting** โดยไม่มีคำสั่งจาก FDC
3. ห้ามยิง **High-Angle** โดยไม่มีคำสั่ง HIGH ANGLE ใน Fire Order
4. ห้ามยิง **DPICM/FASCAM** โดยไม่มี clearance จาก higher HQ
5. ห้ามยิงเมื่อ **aircraft** อยู่ใน Low Altitude Airspace เหนือ trajectory

^absolute-safety-rules

---

## ความสัมพันธ์กับโปรแกรม FDC

- โปรแกรมต้องมี **Safety Fan overlay** ตรวจสอบ target grid ก่อน process
- **NFA/RFA** ต้องเป็น database ที่โหลดจาก scenario
- **Danger Close flag** ต้อง trigger ใน CFF submission เมื่อ distance < threshold
- **Max Ordinate** ต้องดึงจาก Table G Col 11 และเปรียบเทียบกับ terrain elevation
- โปรแกรมควร **alert FDO** (ไม่ block อัตโนมัติ) เมื่อพบ safety concern

---

## ดูเพิ่มเติม

- [[ch01-gunnery-problem|Ch.1 The Gunnery Problem (Five Requirements)]]
- [[ch02-battery-organization|Ch.2 Battery Organization (FDO/CFCS Responsibilities)]]
- [[ch06-chart|Ch.6 Firing Chart (Safety Fan overlay)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (Table G Max Ordinate)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (Danger Close procedures)]]
- [[ch13-special-missions|Ch.13 Special Missions (DPICM/FASCAM restrictions)]]
- [[ch15-techniques-of-fire|Ch.15 Techniques of Fire (FPF, Massing safety)]]
