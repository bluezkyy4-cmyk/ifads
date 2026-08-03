# Ch.6 — Dead Space, Visibility, and Calibration

> **Source:** FM 6-40 par 213–215  
> **Sections:** Dead Space · Visibility Chart · Calibration

---

## Dead Space (par 213) ^dead-space-fm640

### นิยาม

| คำศัพท์ | ความหมาย |
|--------|---------|
| **Dead space** | พื้นที่ที่ไม่สามารถยิงถึงด้วยปืน/กระสุนที่ใช้ — เพราะภูมิประเทศบัง trajectory |
| **Grazing point** | จุดที่ขอบใกล้ของ dead space — ที่ slope ของพื้นที่ = slope ของ trajectory |
| **Grazing trajectory** | Trajectory ที่สัมผัส (tangent) พื้นที่ที่ grazing point |
| **Point of impact** | ขอบไกล (far limit) ของ dead space — ที่ grazing trajectory กระทบพื้น |

> **หมายเหตุ:** Dead space ถูกกำหนดได้แม่นยำเฉพาะเมื่อมีแผนที่ contour แม่น — มีประโยชน์จำกัดในทางปฏิบัติ

### การกำหนด Dead Space — วิธี Quadrant-Elevation

1. ลากเส้น ray จาก plotted position ของปืน ผ่าน mask ที่ทดสอบ
2. ตรวจสอบ: กำหนด grazing point บน ray (ที่ slope พื้น = slope trajectory)
3. หา QE ของ grazing point
4. ทดสอบจุดหลาย ๆ จุด (ห่าง 50–100 yards จาก grazing point) — จุดที่มี QE สูงสุด = จุดเริ่ม dead space
5. หา point of impact: จุดที่เกินมาสุดที่มี QE = QE ของ grazing trajectory

### การกำหนด Dead Space — วิธี Trajectory-Diagram

**Trajectory diagram:**
- Series ของ trajectories วาดบน horizontal scale 1:20,000 และ vertical scale 1:1,200
- Altitude ของปืนอยู่ที่ center horizontal line
- ครอบคลุม masks ที่ต่างจาก altitude ปืนได้ ±300 ฟุต

**การใช้งาน (General use):**
1. วาง trajectory diagram บนเส้น ray ที่ทดสอบ (upper edge ตรงกับ plotted position ของปืน)
2. สังเกต probable grazing point → หา altitude ของจุดนั้น
3. Drop perpendicular จากจุดที่ upper edge ตัด contour นั้น → ลงถึง horizontal line
4. Trajectory ผ่านจุดนี้ = grazing trajectory
5. Move right: ทุก contour ที่ projection ต่ำกว่า grazing trajectory = อยู่ใน dead space

**ความแม่น:** Graphical method แม่นกว่า trajectory-diagram method แต่ใช้เวลานานกว่า

### Dead Space Chart
- ลาก rays จาก battery ทุก angular interval ที่สะดวก
- กำหนด dead space ตาม ray แต่ละเส้น
- เชื่อม corresponding dead space points ระหว่าง rays ที่ติดกัน
- Hatch พื้นที่ dead space (double-hatch ถ้า dead space กับทั้งสอง ammunition)

---

## Visibility Chart (par 214) ^visibility-chart-fm640

**Visibility chart** = แผนที่หรือ overlay แสดงพื้นที่ที่มองเห็นจาก observation post (OP)

### ข้อจำกัด
- ทำได้แม่นเฉพาะเมื่อมีแผนที่ contour แม่น
- ในพื้นที่ป่า: เพิ่ม estimated height ของต้นไม้เข้ากับ contour
- ตรวจสอบ visibility จากภาคพื้น ถ้าเป็นไปได้

### หลักการ (Rule)
ถ้า angle of site ของ **intervening crest** > angle of site ของ **target** → target **invisible**  
ถ้า angle of site ของ intervening crest < angle of site ของ target → target **visible**

### วิธีสร้าง Visibility Chart
1. วางกระดาษใส (tracing paper) บนแผนที่
2. ลาก radiating lines จาก OP ผ่าน sector ที่ต้องการ (ผ่านจุดที่สงสัย)
3. บน each ray: construct profile ด้วย exaggerated vertical scale
4. วาดเส้นสัมผัส (tangent) จาก OP ผ่าน highest points ของ intervening crests/obstacles
5. จุดที่ tangent ตัด ray = ขอบของพื้นที่มองไม่เห็น
6. Transfer points เหล่านี้ไปยังแผนที่ → sketch ขอบเขต visible/invisible

---

## Calibration (par 215) ^calibration-fm640

### นิยาม

| คำศัพท์ | ความหมาย |
|--------|---------|
| **Calibration** | การเปรียบเทียบ shooting qualities ของกระบอกหนึ่งกับ standard (reference piece) |
| **Calibration correction** | Correction ทาง range/elevation ที่ทำให้กระบอกนั้นยิงตรงกับ reference piece |

### Procedure

**ขั้นตอนที่ 1 — Preliminary:**
- Calibrate กระบอกทั้งกองพันพร้อมกัน ในเวลาเดียวกัน
- ใช้ **2 ranges**: medium 1 ครั้ง, long 1 ครั้ง
- พื้นที่ level ground, เรียงแถวใกล้กัน
- เป้าต้อง: site ≈ 0 ถ้าเป็นไปได้
- ใช้ **ammunition lot เดียวกัน** ทุกกระบอก + boresight ล่วงหน้า
- Observing party อยู่ที่ข้าง GT line ที่ระยะทราบค่า (เพื่อวัด range error ทุก round)

**ขั้นตอนที่ 2 — Firing:**
- ยิงอย่างน้อย **7 rounds** ต่อกระบอก ต่อ range
- ยิงเร็วที่สุดเท่าที่ accurate laying ทำได้
- > 16 rounds ต่อกระบอกต่อ range = ไม่จำเป็น
- Disregard round แรก (first round จาก cold piece มักผิดปกติ)

**ขั้นตอนที่ 3 — คำนวณ Mean Range:**
- ไม่นับ round แรก
- คำนวณ mean range จาก range deviations ของแต่ละกระบอกแต่ละ range
- **Reference piece** = กระบอกที่มี mean range สูงสุด

**ขั้นตอนที่ 4 — คำนวณ Correction:**
สมมติว่าความต่างของ mean range = ความต่างของ muzzle velocity (MV):
```
Range difference → convert to foot-seconds of MV (using Firing Tables: VE-effect)
VE-effect = yards difference per 500 yards of range
Range effect per charge → convert to mils
Sign: เปลี่ยนเป็น + (ทำให้ corrections ทั้งหมดเป็น positive)
```
Calibration correction แสดงเป็น **mils**; apply ที่ angle-of-site scale หรือ gunner's quadrant

**ขั้นตอนที่ 5 — 2 Ranges:**
- ถ้า VE-effect ที่สอง range ต่างกัน ≤ 10 foot-seconds → ใช้ mean สำหรับทุก range
- ถ้า > 10 foot-seconds → ใช้ interpolated values สำหรับ ranges อื่น

**ขั้นตอนที่ 6 — Precision Adjustment (กรณีไม่มี observing party):**
- ปรับแต่ละกระบอกโดยวิธี precision
- คำนวณ VE-correction จากความต่างของ adjusted QE

---

## ความสัมพันธ์กับโปรแกรม FDC

- **Dead space** เกี่ยวข้องกับ safety checks และ terrain masking ([[../TC-3-09.81/ch12-terrain-gun-position-corrections|TC 3-09.81 Ch.12 TGPC]])
- **Visibility chart** = tool สำหรับ OP placement และ observation planning
- **Calibration corrections** = ส่วนหนึ่งของ firing data adjustment ([[../TC-3-09.81/ch10-registration|TC 3-09.81 Ch.10 Registration]])
- VE-effect calculation ใน calibration ใช้ logic เดียวกับ met correction processing ([[../TC-3-09.81/ch11-meteorological-techniques|TC 3-09.81 Ch.11]])

---

## ดูเพิ่มเติม / See Also
- [[ch03-preparation-of-fire|Ch.3 Preparation — Chart, Survey]]
- [[ch04-conduct-of-fire|Ch.4 Conduct of Fire — Registration Methods]]
- [[../TC-3-09.81/ch12-terrain-gun-position-corrections|TC 3-09.81 Ch.12 Terrain & Gun Position Corrections]]
- [[../TC-3-09.81/ch10-registration|TC 3-09.81 Ch.10 Registration]]
- [[../TC-3-09.81/ch04-mv-management|TC 3-09.81 Ch.4 MV Management & Calibration]]
