# Ch.2 — Elementary Ballistics, Dispersion, and Effects of Projectiles

> **Source:** FM 6-40 par 80–89  
> **Sections:** I Elementary Ballistics & Dispersion · II Effects of Projectiles

---

## Section I: Elementary Ballistics and Dispersion (par 80–85)

### par 80 — Accuracy (นิยาม)
ความแม่นยำ = การวาง **center of impact** ของกลุ่มกระสุนลงบนเป้าหมาย  
เป้าหมายที่เป็น *material target* ต้องการ center of impact อยู่บนเป้าโดยตรง  
เป้าหมายที่เป็น *personnel target* ต้องการให้พื้นที่ของ beaten zone ครอบเป้าหมาย

### par 81 — Exterior Ballistics (วิถีกระสุนภายนอกปากลำกล้อง)

ปัจจัยหลักของวิถีกระสุนในอากาศ:

| คำศัพท์ | ความหมาย |
|--------|---------|
| **Trajectory** | เส้นทางการบินของกระสุน |
| **Angle of departure** | มุมที่กระสุนออกจากปลายลำกล้องเทียบกับแนวนอน |
| **Maximum ordinate** | จุดสูงสุดของวิถีกระสุน |
| **Range** | ระยะทางแนวนอนจากปืนถึงจุดตก |
| **Angle of fall** | มุมที่กระสุนตกถึงพื้น |
| **Drift** | การเบี่ยงเบนด้านข้างเนื่องจากการหมุนของกระสุน (spin) |
| **Time of flight (TI)** | เวลาที่กระสุนใช้บินจากปืนถึงเป้า |
| **Muzzle velocity (MV)** | ความเร็วกระสุน ณ ปลายลำกล้อง |

> **Drift** เบี่ยงไปทางขวาเสมอสำหรับ right-hand twist rifling — ต้องแก้ใน deflection computation ([[../TC-3-09.81/ch03-ballistics|TC 3-09.81 Ch.3]])

### par 82 — Interior Ballistics (วิถีกระสุนภายในลำกล้อง)
ครอบคลุมการเผาไหม้ propellant และการสร้างแรงดันภายในลำกล้อง เป็นรากฐานของ:
- ความแปรปรวนของ muzzle velocity
- การเลือก charge number
- การ calibration ปืน (par 215)

### par 83 — Dispersion (การกระจายของกระสุน) ^dispersion-fm640

กระสุนที่ยิงในเงื่อนไขเหมือนกันจะ **ไม่ตกในจุดเดียวกัน** เนื่องจากความแปรปรวนตามธรรมชาติ

**รูปแบบ dispersion:**
- รูปทรงวงรี (ellipse)
- แกนยาว = แกนระยะ (range axis)
- แกนสั้น = แกน deflection

**Probable Error (PE):**

| ทิศ | ความหมาย |
|----|---------|
| **PEr** (Probable Error in range) | ระยะห่างจาก center ที่กระสุน 50% ตกอยู่ภายใน (ด้านใกล้และไกล) |
| **PEd** (Probable Error in deflection) | ระยะห่างด้านข้างที่กระสุน 50% ตกอยู่ภายใน |

**การแบ่งโซน Dispersion:**

| โซน | ขนาด | กระสุน % |
|-----|------|---------|
| 50% zone | 1 PE กว้าง (0.5 PE แต่ละด้าน) | 50% |
| 100% zone | 8 PE กว้าง (4 PE แต่ละด้าน) | ~100% |
| **Beaten zone** | พื้นที่ทั้งหมดที่กระสุนตก | — |

### par 84 — Fork ^fork-fm640

**Fork** = การเปลี่ยน range setting ที่ทำให้ center of impact เคลื่อนไป **4 × PEr** (= 50% zone)

```
Fork = 4 × PEr
```

ตัวอย่างค่า Fork ของ 75mm gun:
- ระยะ 2,000 yards: Fork ≈ 50 yards
- ระยะ 4,000 yards: Fork ≈ 75 yards
- ระยะ 6,000 yards: Fork ≈ 100 yards

> **การใช้ Fork ในการปรับยิง:**
> - Precision adjustment: bounds = 1 fork (ละเอียด)
> - Bracket adjustment: bounds = 100 yards หรือ 1 c (สำหรับ Axial Bracket)
> - First bound:
>   - 1 fork — map data corrected for weather
>   - 2 forks — map data uncorrected
>   - 4 forks — estimated data
>   - 6+ forks — rapidly moving / widely distributed target

### par 85 — Methods of Fire (วิธีการยิง)

| วิธี | ความหมาย |
|-----|---------|
| **Battery right** | No. 1 ยิงก่อน → ถัดไปทางขวา |
| **Battery left** | No. 1 ยิงก่อน → ถัดไปทางซ้าย |
| **One round** | แต่ละกระบอกยิง 1 นัด ตามลำดับ |
| **Salvos** | กระบอกทั้งหมดยิงพร้อมกัน |
| **By piece** | กระบอกระบุยิงเดี่ยว |
| **Battery volley** | กระบอกทั้งหมดยิงพร้อมกันในเวลาเดียว |

---

## Section II: Effects of Projectiles (par 86–89)

### par 86 — HE Shell — Fragmentation and Blast ^he-effects-fm640

กระสุน HE ให้ผลด้วย:
1. **Fragmentation** — เศษกระสุนพุ่งออกในรัศมี
2. **Blast** — แรงระเบิดทำลายสิ่งก่อสร้าง

ตารางการเลือก Fuze สำหรับ HE:

| เป้าหมาย | Fuze แนะนำ | หมายเหตุ |
|---------|-----------|---------|
| กำลังพลในที่โล่ง | Quick (FQ) | Fragmentation สูงสุด |
| บุคคลในสนามเพลาะ | Delay (FD) | ระเบิดหลังทะลุดิน |
| ยานเกราะ | Delay (FD) | ต้องทะลุก่อนระเบิด |
| สิ่งก่อสร้างไม้ | Delay (FD) | อาจใช้ Percussion หรือ WP |
| สะพาน/ถนน | Delay (FD) | ยิงในแนว enfilade |

### par 87 — HE Shell — Neutralization Standards ^neutralization-fm640

มาตรฐานการ neutralize พื้นที่วงกลม 200 yards เส้นผ่านศูนย์กลาง:

| ขนาด | ยิงผ่านกี่ครั้ง | จำนวน rounds |
|------|-------------|------------|
| 75mm | 2 ครั้ง | 56 rounds |
| 105mm | ตาม Table | — |
| 155mm | ตาม Table | — |

> กระสุน 75mm ต้องยิง **112 rounds** เพื่อสร้าง neutralization เริ่มต้น บน 200-yard standard area  
> หลังจากนั้น **56 rounds** เพื่อ maintain neutralization ([[../TC-3-09.81/ch15-techniques-of-fire|TC 3-09.81 Ch.15]])

### par 88 — Shrapnel ^shrapnel-fm640

- กระสุน Shrapnel บรรจุลูกกระสุนเล็ก (steel balls) ใน canister
- ระเบิดในอากาศ → ลูกกระสุนพุ่งไปข้างหน้าในรูปทรงกรวย
- มีประสิทธิภาพกับกำลังพลในที่โล่ง ระยะสั้น–กลาง **ถึง 4,000 yards**
- **Height of burst (HOB)** ต้องปรับให้ถูกต้อง — ระเบิดสูงหรือต่ำเกินลดประสิทธิภาพอย่างมาก
- 75mm gun: ที่ HOB ปกติ กระสุน 1/4 ถึง 1/8 จะ graze
- Zero height of burst: ยก site 15/R mils เพื่อได้ height ที่เหมาะสมสำหรับ effect

### par 89 — Chemical Shell ^chemical-shell-fm640

| ชนิด | รหัส | คุณสมบัติ |
|------|------|---------|
| **Mustard gas** | HS | Persistent 5–10 วัน; Vesicant (ทำลายผิวหนัง/ตา); อุณหภูมิ ±25% ต่อปริมาณ |
| **Tear gas** | CNS | ไม่ถึงตาย; Harassing; 1 ชั่วโมงในที่โล่ง; นานกว่าในป่าหรือพืชหนา |
| **Phosgene** | CG | Lethal; ไม่ persistent; <10 นาที; ใช้กับ 155mm เท่านั้น; ยิงไม่เกิน 2 นาที |

> ดู neutralization requirements โดยละเอียดที่ [[ch04-conduct-of-fire|Ch.4 Section X Gas]]

---

## ความสัมพันธ์กับโปรแกรม FDC

- **Fork** = ค่าที่ดึงจาก Firing Table ใช้ใน adjustment logic ([[../TC-3-09.81/ch07-firing-tables|TC 3-09.81 Ch.7]])
- **Probable Error** = รากฐานของ bracket methodology ทั้งหมดใน [[ch04-conduct-of-fire|Ch.4]]
- **Drift** = correction ที่บวกเข้า deflection เสมอ — ดึงจากตาราง ([[../TC-3-09.81/ch07-firing-tables|TFT]])
- **Time of flight (TI)** = ใช้ใน fuze setting สำหรับ time fuze ([[../TC-3-09.81/ch09-fire-mission-processing|Ch.9]])
- **Neutralization rounds** ใน par 87 = รากฐานของ ammunition planning ใน [[ch05-fire-direction-technique|Ch.5 Section IV]]

---

## ดูเพิ่มเติม / See Also
- [[ch01-firing-battery|Ch.1 Fire Commands & Battery Organization]]
- [[ch03-preparation-of-fire|Ch.3 Preparation of Fire — Site, Charge Selection]]
- [[ch04-conduct-of-fire|Ch.4 Conduct of Fire — Adjustment Methods, Fork Usage]]
- [[../TC-3-09.81/ch03-ballistics|TC 3-09.81 Ch.3 Ballistics]]
- [[../TC-3-09.81/ch07-firing-tables|TC 3-09.81 Ch.7 Firing Tables (TFT)]]
- [[../TC-3-09.81/ch16-ammunition|TC 3-09.81 Ch.16 Ammunition]]
