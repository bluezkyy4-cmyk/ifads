# M17 Plotting Board — Overview

> **Source:** TM 9-1220-223-14 (24 May 1971)  
> **NSN:** 1220-588-7282 · Carrying Case M72: 1220-769-1903  
> **Sections:** Description · Components · Scales · Accuracy

---

## ประวัติและวัตถุประสงค์

**Plotting Board M17** = เครื่องมือ Fire Control แบบ Analog สำหรับ indirect fire artillery  

ใช้งานหลัก 3 อย่าง:
1. **หาทิศทาง WT (Weapon-to-Target azimuth)** จากข้อมูล OP
2. **แปลงค่า mils เป็น meters** (หรือกลับกัน) — สำหรับแก้ไข deflection/sheaf
3. **Survey** — หาตำแหน่ง weapon section โดย back-azimuth traverse

---

## ส่วนประกอบ (Components)

### Base (ฐาน)

- ทำจาก white laminated plastic, ทรงสี่เหลี่ยม ~10" × 10"
- **Pivot point** ที่ center — จุดหมุนของ azimuth disk
- **Grid lines**: ตารางกริดตลอดพื้นผิว
- **Index line**: เส้นแนวตั้งจาก pivot ขึ้นสู่ขอบบน (ทิศทาง reference)
- **Map scales**: 3 scale บนฐาน (ใช้วัดระยะจาก OP ถึง W หรือ T)

### Azimuth Disk (จานวัดทิศ)

- แผ่น **transparent** (ใสมองผ่านได้) หมุนรอบ pivot
- มาตราส่วน **0–6400 mils** ตามเข็มนาฬิกา (clockwise)
- **Vernier scale**: ความแม่น **1 mil**
- **Centerline**: เส้นกลางของ disk ผ่าน pivot
- **Plus/Minus site scales**: scale สำหรับ angle of site
- **Middle/Inner mil scales**: ใช้คู่กับ small T และ large T problems

---

## Scales บนฐาน

| Scale | ตารางละ (กริดเล็ก) | ใช้กับแผนที่ |
|-------|--------------------|--------------|
| Standard | **50 m** | 1:25,000 |
| Double | **100 m** | 1:50,000 |
| — | — | 1:100,000 |

> กริดเล็ก 1 ช่อง = 50 m (standard scale) หรือ 100 m (double scale)  
> ใช้นับช่องเพื่ออ่านระยะ WT หรือวัด lateral offset เป็น meters

---

## ความแม่นยำ (Accuracy Specification)

**para 2-10:** WT azimuth ที่ได้จาก M17 ต้องแม่นภายใน **±5 mils**

---

## TOC / หน้าที่เกี่ยวข้อง

- [[ch02-operation|Ch.2 การใช้งาน M17 (Setup, Azimuth, Mil Relation, Survey)]]
- [[ch-sheaf-aol|Sheaf Corrections & AOL — การแปลง Observer Correction เป็น Gun Deflection]]

---

## ดูเพิ่มเติม / See Also

- [[../TC-3-09.81/ch06-chart|TC 3-09.81 Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch15-techniques-of-fire|TC 3-09.81 Ch.15 Techniques of Fire (Sheaf, TOT)]]
- [[../TC-3-09.81/ch09-fire-mission-processing|TC 3-09.81 Ch.9 Fire Mission Processing]]
