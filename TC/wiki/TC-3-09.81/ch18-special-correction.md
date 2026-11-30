# Ch.18 — Special Correction / Converge, Linear Target & Special Sheaf

## Section I: Purpose and Source Context

**Special Correction** ใช้เมื่อ FDC ต้องคำนวณข้อมูลยิงรายกระบอก ไม่ใช่ใช้ค่า battery-level เดียวกันทุกปืน โดยเฉพาะเมื่อใช้ **Converged Sheaf / กรวยปิด**, **Linear Target / เป้าหมายเป็นแนว**, หรือ **Special Sheaf / กรวยพิเศษ** ที่ต้องการให้แต่ละปืนสัมพันธ์กับ aimpoint/burst ของตัวเอง

แหล่งอ้างอิงหลักใน wiki:
- [[ch12-terrain-gun-position-corrections|Ch.12 Terrain & Gun Position Corrections]] — Section V ระบุ Special Corrections และ DA Form 4757 Section III
- [[ch15-techniques-of-fire|Ch.15 Techniques of Fire]] — Converged Sheaf formula
- [[../M17 Plotting Board/ch-sheaf-aol|M17 Sheaf Corrections & AOL]] — วิธี plot base piece, howitzer, target และอ่าน correction

ตาม Ch.12, Special Corrections ต่างจาก TGPCs เพราะใช้ **chart range to target** ของ mission นั้นโดยตรง และต้องคำนวณซ้ำราย howitzer เมื่อตำแหน่งปืน/aimpoint ไม่เท่ากัน

---

## Section II: Converge Correction Concept

**Converge Correction** = ค่าปรับรายปืนเพื่อดึง impact/burst ของแต่ละกระบอกเข้าจุดกลางหรือ aimpoint เดียวกัน

```
Converged Sheaf:
  ทุกปืนยิงเข้าจุดเดียว
  แต่ละปืนมี deflection และอาจมี range/QE correction ต่างกัน
```

หลักการบน M17:
1. วาง **base piece / ปืนหลัก** ที่ pivot หรือ center reference
2. plot ตำแหน่งปืนแต่ละกระบอกจากปืนหลัก
3. ตั้ง plotting index เป็น G-T direction เมื่อจะดู burst relation ต่อเป้าหมาย
4. นับ lateral และ range จากตำแหน่ง burst/howitzer ไปยัง aimpoint
5. แปลง lateral เป็น deflection correction และ range เป็น range/QE correction

---

## Section III: Direction Rules

### Gun Position

Gun Position คือระยะลดเหลื่อมของปืนจากปืนหลักตาม **AOL**:

```
หน้า  = อยู่ตามแนว AOL ไปข้างหน้า
หลัง  = อยู่ย้อนแนว AOL
ซ้าย  = อยู่ซ้ายของ AOL
ขวา   = อยู่ขวาของ AOL
```

ปืนหลักมีค่า:

```
ซ้าย/ขวา = 0
หน้า/หลัง = 0
```

### Converge Adjust

Converge Adjust คือค่าปรับกลับทิศจากตำแหน่ง burst เพื่อดึงเข้ากลาง:

```
burst อยู่ซ้าย  → แก้ขวา
burst อยู่ขวา   → แก้ซ้าย
burst อยู่หน้า  → ลด
burst อยู่หลัง  → เพิ่ม
```

ในโปรแกรม FDC ให้แสดงแกนด้านข้างเป็น **ซ้าย/ขวา** และแกนระยะเป็น **เพิ่ม/ลด** เพื่อให้ตรงกับภาษาการสั่งแก้ทางยิง

---

## Section IV: Core Formulas

### Lateral to Deflection

อ้างอิง Ch.15 Converged Sheaf และ Ch.12 Special Corrections:

```
DF Corr (mils) = round((Lateral Corr / Chart Range) × 1000)
```

หรือในรูป Ch.12:

```
DF Corr = Lateral Corr × (100/R) / 100
```

โดย:
- `Lateral Corr` = ระยะซ้าย/ขวาจาก howitzer/burst ไป aimpoint
- `R` = chart range / gun-target range ของ mission
- sign ต้องสอดคล้องกับ L/R convention ของระบบ deflection ที่ใช้

### Range Correction

Ch.12 ใช้ **Pos RG Corr** และรวมเข้ากับ MV range correction:

```
Total RG Corr = MV RG Corr + Pos RG Corr
```

ใน UI กรวยปิด:

```
burst อยู่หน้า aimpoint → ลดระยะ
burst อยู่หลัง aimpoint → เพิ่มระยะ
```

---

## Section V: Linear Target Workflow

**Linear Target** ใช้เมื่อ target มีลักษณะเป็นแนว เช่น road, trench, tree line, หรือ formation ตาม axis ที่กำหนด FDC ต้องสร้าง aimpoint รายปืนตามแนว target แล้วนับ correction จากตำแหน่ง burst/current plot ไปยัง aimpoint นั้น

อ้างอิง Ch.12: Linear Target ใช้ข้อมูล **grid + length + attitude** และแบ่ง length เพื่อหา aimpoints ราย howitzer (→ [[ch12-terrain-gun-position-corrections|Ch.12 Terrain & Gun Position Corrections]]). อ้างอิง M17: หมุน board ให้ปลาย target อยู่บน vertical line เพื่ออ่าน target line azimuth และนับ correction (→ [[../M17 Plotting Board/ch-sheaf-aol|M17 Sheaf Corrections & AOL]]).

### Inputs

ใน Classic Special Correction, Linear Target ใช้ inputs:

| Input | Meaning |
|------|---------|
| `Target Attitude` | แนว target axis เป็น mils; ถ้าไม่กรอก ใช้ GTL DIR จาก CFF เป็น fallback |
| `Target Length` | ความยาว target axis เป็น meters; default `150m` |
| `Lethal Radius` | ความกว้างทำลายรวมที่ใช้กำหนด spacing; default `30m` หมายถึงซ้าย `15m` และขวา `15m` จาก aimpoint |

ระบบสร้าง aimpoints ตามแนว `Target Attitude` โดยใช้ target CFF เป็น center:

```
Nominal spacing = Lethal Radius input
Max spacing     = Target Length / (No. Guns − 1)
Actual spacing  = min(Nominal spacing, Max spacing)
Displayed radius on M17 = Lethal Radius input / 2

Aimpoint offset for gun i =
  (i − (No. Guns − 1) / 2) × Actual spacing
```

ถ้า `Actual spacing × (No. Guns − 1)` สั้นกว่า `Target Length`, UI แจ้งว่า coverage สั้นกว่า target length.

### M17 Board Modes

M17 card ใน Linear Target มีสาม frame สำหรับดูงานคนละอย่าง:

| Board mode | Display purpose |
|-----------|-----------------|
| `AOL` | แสดงเฉพาะระยะลดเหลื่อมปืนจากปืนหลักตาม AOL |
| `GTL DIR xxxx` | หมุน plotting index ไปตาม Gun-Target Line Direction 4 หลัก เช่น `0920`, `0020` |
| `LINEAR AXIS` | หมุนให้ Target Attitude ตั้งเป็นแนวตั้ง เพื่ออ่าน relation ตามแนว target |

ใน `AOL` mode:
- ไม่แสดง target attitude line, aimpoints, หรือ adjust lines
- hover จุดปืนจะแสดง L-shape guide จากปืนหลัก:
  - neon yellow = หน้า/หลัง
  - cyan = ซ้าย/ขวา
- comment box แสดง `ระยะลดเหลื่อม` พร้อมค่า `SIDE` และ `RANGE`

ใน `GTL DIR` และ `LINEAR AXIS` mode:
- แสดงเส้น **Target Attitude : xxxx** สีแดงนีออน ลากทะลุกรอบ M17 เล็กน้อย
- จุด current plot และ aimpoint ใช้เลขหมู่ปืนเท่านั้น
- hover เส้น adjust แสดงเส้นฉากและ comment box `ADJUST 2→3`
- comment box ต้องไม่บังเส้น adjust/guide line

### Linear Table Output

ข้อมูลด้านล่าง M17 ต้องไม่เปลี่ยนเมื่อผู้ใช้ toggle board ระหว่าง `AOL`, `GTL DIR`, หรือ `LINEAR AXIS`. ตาราง Linear Target แสดงค่า fixed ตาม doctrine frame:

| Field | Frame | Meaning |
|------|-------|---------|
| `Gun Position (Mode AOL)` | AOL | ระยะลดเหลื่อมของปืนจากปืนหลัก |
| `Adjust To Linear` | GTL DIR | correction จาก current plot ไปยัง Linear aimpoint; ปัดเป็น nearest 1 meter |
| `Gun Direction to Aimpoint` | Grid/polar | ใช้ `pol(gunPosition, aimpoint)` รายกระบอก |

### Linear Computation Notes

ตำแหน่งจริงของปืนคำนวณจากปืนหลัก:

```
Primary gun grid = firingUnit.easting/northing
Gun position =
  primary gun grid
  + rangeOffset along AOL
  + lateralOffset left/right perpendicular to AOL
```

ตำแหน่ง aimpoint:

```
Aimpoint =
  target center grid
  + aimpointOffset along Target Attitude
```

ค่า `Adjust To Linear` ใช้ GTL frame คงที่:

```
Current plot in GTL frame = project(primary gun → gun position, GTL DIR)
Aimpoint in GTL frame     = project(target center → aimpoint, GTL DIR)

Adjust lateral = round(Aimpoint lateral − Current plot lateral)
Adjust range   = round(Aimpoint range − Current plot range)
```

การแสดง range:

```
positive adjust range → เพิ่ม
negative adjust range → ลด
```

`Gun Direction to Aimpoint` ใช้:

```
POL(gunPosition, aimpoint)
  → direction
  → deflection
  → range
```

---

## Section VI: Special Sheaf Workflow

**Special Sheaf** ใช้เมื่อ FDC ต้องกำหนด burst/impact รายปืนอย่างอิสระบน M17 แทนการบังคับเข้ากลางแบบ Converge หรือแบ่ง aimpoint ตามเส้น target แบบ Linear Target. โหมดนี้ยังใช้ Target Attitude เป็น reference line สำหรับ plotting และใช้ Lethal Radius เพื่อแสดงวง lethal effect รอบ burst แต่ละจุด.

### Inputs

Special Sheaf ใช้ inputs:

| Input | Meaning |
|------|---------|
| `Target Attitude` | แนวอ้างอิงของ special sheaf เป็น mils; ใช้ลาก attitude line ผ่าน target center |
| `Lethal Radius` | รัศมี/ความกว้างทำลายที่แสดงรอบ burst รายปืน |

Special Sheaf ไม่ใช้ `Target Length` เพราะ burst รายปืนถูกวางอิสระ ไม่ได้กระจายตามความยาว target line.

### M17 Editing Behavior

ใน `AOL` mode:
- แสดง Gun Position จากปืนหลักเหมือน Converge/Linear
- ไม่แก้ burst และไม่แสดงเส้น adjust

ใน `GTL` mode:
- ผู้ใช้ right-click drag จากจุดปืนไปยังตำแหน่ง burst เพื่อสร้างหรืออัปเดต burst ของปืนนั้น
- ผู้ใช้ drag burst เดิมเพื่อย้ายตำแหน่งได้
- จุด burst snap เข้าจุดตัด grid ทุก `5m`
- โปรแกรมปิด browser context menu ระหว่าง right-click drag บน M17
- แสดงเส้น Target Attitude ผ่าน target center และแสดงวง Lethal Radius รอบ burst แต่ละจุด

### Special Sheaf Computation Notes

Burst รายปืนเก็บเป็น canonical frame ใน GTL frame relative to target center:

```
specialSheafBurstsByGun[gun] = {
  range,
  lateral
}
```

การคำนวณรายปืน:

```
Burst grid position = target center + burst offset resolved from GTL frame
Gun Direction to Aimpoint = POL(gunPosition, Burst grid position)
Adjust = Burst frame − current gun/burst frame
```

Subsequent Met ใช้ pipeline เดียวกับ Linear/Converge:

```
Common POS constants
+ per-gun MVV
+ per-gun SUB TEMP
+ CHT RG/DF from gun position to Burst grid position
→ Total CORR
→ To Fire RG / DF / QE
```

ถ้าผู้ใช้แก้ `Target Attitude`, `Lethal Radius`, หรือย้าย burst หลังมี saved batch แล้ว:
- `Adjust` update สดจาก geometry ใหม่
- `To Fire` ของ saved evidence ถูกขีดทับและแสดง `NEED COMPUTE`
- เมื่อ `Compute` สำเร็จ โปรแกรมบันทึก snapshot ใหม่และ stale state หายไป

---

## Section VII: Program FDC Implementation Notes

สำหรับ Classic Special Correction:

1. Firing Unit เก็บ `primaryGun` เพื่อระบุปืนหลัก
2. พิกัด Firing Unit ถือเป็นพิกัดของปืนหลัก
3. `rangeOffset` และ `lateralOffset` รายปืนเป็นระยะจากปืนหลักตาม AOL
4. Converge ใช้ M17 board สอง frame:
   - **AOL frame** สำหรับแสดง Gun Position
   - **GTL DIR frame** สำหรับ plot burst/impact และหา Converge Adjust
5. Linear Target เพิ่ม **LINEAR AXIS frame** สำหรับหมุน target attitude ให้ตั้งตรง
6. Special Sheaf เพิ่ม burst editing ใน **GTL frame**:
   - ใช้ right-click drag จาก gun point ไป burst หรือ drag burst เดิม
   - snap burst เข้าจุดตัด M17 grid ทุก `5m`
   - เก็บ burst รายปืนใน `specialSheafBurstsByGun` เป็น GTL frame relative to target center
   - Special Sheaf ใช้ `Target Attitude` และ `Lethal Radius` เท่านั้น ไม่ใช้ `Target Length`
7. ใช้ `pol(gunPosition, target/aimpoint/burst)` รายกระบอก เพื่อหา:
   - Gun Direction to Target
   - Gun Direction to Aimpoint
   - Deflection รายปืน
   - Range รายปืน
8. Converge, Linear Target, และ Special Sheaf ใช้ behavior UI เดียวกันสำหรับ M17/table/shared workflow:
   - Toggle `AOL/GTL` ไม่เปลี่ยนค่าในตารางรายปืน; ตารางเป็น fixed output จาก geometry และ computed/restored data
   - `AOL` mode แสดงระยะลดเหลื่อมจากปืนหลักและ hover guide แบบเดียวกัน
   - `GTL` mode แสดง current/burst plot และ adjust line เข้าหา aimpoint ของ mode นั้น
   - Converge aimpoint คือ target center ของ CFF; Linear aimpoint คือ aimpoint รายปืนบน target axis; Special Sheaf aimpoint คือ burst รายปืนที่ผู้ใช้วางบน M17
   - Converge ไม่มี `LINEAR AXIS`, `Target Attitude`, `Target Length`, หรือ `Lethal Radius`
   - Special Sheaf แสดง Target Attitude line แต่ไม่มี Linear aimpoint distribution หรือ Target Length
9. Correction source workflow เลือกได้ว่าจะใช้ตัวแก้ใดกับ Special Correction:
   - `NO CORR` ไม่ใช้ Registration/Met correction ของ RG/FZ แต่ยังใช้ Table F drift เป็นตัวแก้ทางทิศมาตรฐาน. ค่า interpolate 0.1 mil เป็น raw audit; ก่อนใช้ยิงต้อง express `DFT` nearest `1 mil` ด้วย Round Half to Even ตาม Ch.9 Table 9-9 แล้วใช้ `TOT DF CORR = expressed DFT`, `DF TO FIRE = CHT DF + TOT DF CORR` ตาม Ch.12 Table 12-10
   - `REG CORR` ใช้ Precision Registration factors `RK/TK/DK` กับ chart data รายปืน และ deflection correction ที่ใช้ยิงต้องเป็น `DRIFT + DK` โดย `DRIFT` มาจาก Table F ที่ firing range หลัง apply `RK`; express ทั้ง `DRIFT` และ `DK` เป็น whole mil ก่อนรวมและเก็บ raw 0.1-mil source แยกไว้เพื่อ audit
   - `MET CORR > MET + VE` ใช้ raw Met Message คำนวณ Met+VE รายปืนโดยตรง
   - `MET CORR > SUBS MET` แยก **common POS constants** ออกจาก firing data รายปืน:
     - **Registration** ให้ registration basis คือ `ADJ ELEV + CHG RG` พร้อม charge/registration target
     - **Concurrent Met** ต้องเลือกจาก saved `MetCorrectionRecord.mode = "concurrent"` ที่คำนวณไว้แล้ว ไม่ใช้ raw Met Message ใน Special Correction โดยตรง
     - saved Concurrent record นี้สร้างจากหน้า Met Correction ด้วยปุ่ม `Compute` ซึ่งคำนวณและบันทึก record พร้อม `correctionIdentity.displayName` ตาม Ch.10
     - DDL ของ Concurrent แสดงเป็น `CONC #x Fire Unit / CHG N DDTTTTMMYY` ตาม [[../../DTG|DTG Rule]] เพื่อให้ผู้ใช้เลือกจากลำดับข่าว concurrent, หน่วยยิง, charge, และวันที่/เวลา โดยยังเก็บ `correctionIdentity` เต็มไว้ใน record
     - เมื่อเลือก saved Concurrent record แล้ว โปรแกรมแสดง `POS DF / POS VE / POS FZ` และเปิด Concurrent Met worksheet ได้ทันที โดยไม่ต้องกด `Compute`
     - Special Correction ไม่เรียกคำนวณ Concurrent ใหม่; ใช้ Concurrent worksheet/source record นั้นเป็น common POS constants source สำหรับทุกปืน
     - `POS DF CORR`, `POS VE`, และ `POS FUZE CORR` ที่ได้เป็น position constants ระดับ battery/charge สำหรับ condition นั้น และใช้ร่วมกันทุกปืน
     - **Subsequent Met** คำนวณรายปืน โดยใช้ common POS constants ทั้ง 3 + CHT/DF จากปืนจริงไป target/aimpoint + MVV ของปืนนั้น + propellant temperature รายปืน เพื่อให้ `Total CORR`, `DEFL ใช้ยิง`, และ `QE` สะท้อนปืนจริงรายกระบอก
10. ปุ่ม `Compute` ของ Special Correction คือ **compute + save snapshot** เสมอ ทั้ง Classic และ Hub:
   - เมื่อกด `Compute` โปรแกรมต้องคำนวณ, สร้าง `tb_spc_correction_batches`, source detail table ตาม policy, `tb_spc_correction_gun_results` รายปืน, และ `FiringSheet` รายปืน แล้ว reload batch ล่าสุดของ CFF นั้นกลับมาเป็น display source
   - Hub ห้ามใช้ live compute ที่ยังไม่ save เป็น final firing evidence; live geometry ใช้ได้เฉพาะ `Adjust`
   - ถ้า source/input/FP ทำให้ evidence เก่า stale ให้ `To Fire` แสดง `NEED COMPUTE` แทนชุด `RG/DF/QE` เดิม ไม่ใช้ strikethrough ค่าเก่าเป็นหลักฐานยิง
11. Saved snapshot บันทึก Special Correction เป็น persistent snapshot ต่อ CFF/mission:
   - ข้อมูลใหม่เก็บใน dedicated tables: `tb_spc_correction_batches` เป็น parent, `tb_spc_correction_gun_results` เป็นผลรายปืน, และ source detail tables (`tb_spc_corr_with_no_corr`, `tb_spc_corr_with_reg_corr`, `tb_spc_corr_with_met_ve_corr`, `tb_spc_corr_with_subs_met_corr`) เป็นหลักฐาน source ที่เลือก
   - `MetCorrectionRecord.computeMeta.specialCorrection` เป็น legacy fallback/backfill เท่านั้นใน migration แรก
   - เก็บ `correctionIdentity` ของ correction source ที่เลือกจริงไว้กับ batch ได้แก่ `sourceRegistrationIdentity`, `sourceConcurrentIdentity`, และ `sourceSubsequentIdentity` เพื่อให้ Classic/Hub DDL และ workflow header restore ชื่อจากต้นทางจริง
   - `correctionIdentity.displayName` ใช้ UCARET display name จาก [[ch10-ucaret-label|Ch.10 UCARET Label Construction]] และ token หน่วยใช้ `firingUnit.unitName` เท่านั้น ไม่ใช้ call sign
   - Linear Target ต้องเก็บ `Target Attitude`, `Target Length`, และ `Lethal Radius` เพื่อ restore mode/input ได้ครบเมื่อเปิด CFF เดิม
   - Special Sheaf ต้องเก็บ `Target Attitude`, `Lethal Radius`, `specialSheafBurstsByGun`, burst รายปืน, Adjust รายปืน, และ final firing data เพื่อ restore burst/input/table ได้ครบ
   - เมื่อกลับมาเปิด CFF เดิม โปรแกรมโหลด batch ล่าสุดอัตโนมัติ และแสดงตารางรายปืน, `Met Worksheet`, `Setup`, และหลักฐานใช้ยิงจาก saved data โดยไม่ต้องกด Compute ใหม่
   - ถ้าผู้ใช้กดสลับ `Converge / Linear Target / Special Sheaf` เอง ให้ถือเป็น manual mode selection: โปรแกรมต้องไม่ restore batch ล่าสุดของอีก mode กลับมาทับ แต่ให้โหลด latest batch ของ mode ที่เลือก หรือเปิด live state ว่างถ้ายังไม่มี batch ของ mode นั้น
   - CFF หนึ่งรายการต้องมี active Special Correction ได้เพียงรูปแบบเดียวต่อ source ที่ `Apply`; batch เก่ายังเป็น snapshot สำหรับ audit/restore และ legacy `MetCorrectionRecord` จะยังไม่ถูกลบใน migration แรก
12. Met workflow card ใน Classic แสดงเป็น single surface 3 ส่วน:
   - **Registration Basis**: selector `Precision Registration` และ output `CHT RG / ADJ ELEV / TI`
   - **Concurrent / POS CORR**: selector `Concurrent Met` จาก saved records โดยแสดง `CONC #x Fire Unit / CHG N DDTTTTMMYY`, ปุ่ม `Met Sheet` สำหรับ Concurrent worksheet หลังเลือก record, และ output `POS DF / POS VE / POS FZ`
   - **Subsequent Met Per Gun**: selector `Subsequent Met` และช่อง propellant temperature รายปืน (`#1`, `#2`, ...)
13. ช่องอุณหภูมิ propellant ต้องเป็น non-destructive:
   - ลบค่าหรือแก้ค่าไม่ล้าง records/results เดิม
   - ค่าว่าง/invalid แสดงเป็น red state และ block เฉพาะตอนกด `Compute`
   - ค่าที่ valid แสดงเป็น green state และใช้ในการคำนวณรอบถัดไป
   - `CONC TEMP` ใช้กับ Concurrent จากปืนหลัก; `SUB TEMP` ใช้กับ Subsequent รายปืน
14. `Mission / Setup` modal เป็น mission-level evidence summary:
   - Header เป็น single-line metric strip: `CFF / Mission / Fire Unit / Charge / Shell / Fuze / CHT RG / GTL / CHT DEFL`
   - ปุ่ม `Setup` เป็นปุ่มเดียวที่ footer ของตารางรายปืน และเปิดหลักฐานของทุกปืนใน batch
   - แต่ละปืนแสดง single-line summary และ evidence grid แยกช่อง:
     - Summary: `# / TOT RG / TOT DF / TOT TI / ELEV / QE`
     - Line 1: `CHT RG / TOT RG CORR / ENTRY RG / CHT DF / TOT DF CORR / DF TO FIRE`
       - ใน `REG CORR`, tile ระยะใช้ label `ENTRY RG` เท่านั้น; ค่า source ยังเป็น `ENTRY RG = CHT RG x RK` และ `TOT RG CORR` เป็น audit delta ที่ไม่แสดงเป็น primary tile
       - ใน `REG CORR`, deflection evidence แทน `TOT DF CORR` tile เดี่ยวด้วย `DK / Drift / TOT DF CORR` โดยใช้ sign convention `L/ซ้าย = +`, `R/ขวา = -`
     - Line 2: `VI / ∠SI / CAS / SI / ELEV / QE`
   - `CAS` comment box แสดง `CSF+` หรือ `CSF-`, raw formula และ raw result ที่ 0.001 mils แล้วแสดง rounded output ที่ 0.1 mil
   - `QE` comment box แสดง `QE raw = ELEV + SI` ที่ 0.1 mil ก่อนปัดเป็น 1 mil
15. Hub mode ใช้ Special Correction เป็น toggle ใน `PRIMARY COMPUTATION`:
   - Toggle อยู่ข้าง `Fuze`; Off = normal correction workflow, On = แสดง Special Correction state
   - เมื่อ On, center panel เปลี่ยนจาก Firing Chart Preview เป็น M17 board และมี selector `Converged / Linear Target / Special Sheaf` ที่ผูกกับ `specialMode` จริง
   - เมื่อเลือก `Linear Target`, Hub M17 แสดง inputs เดียวกับ Classic: `Target Attitude`, `Target Length`, และ `Lethal Radius`
   - เมื่อเลือก `Special Sheaf`, Hub M17 แสดง `Target Attitude` และ `Lethal Radius` เท่านั้น และให้แก้ burst รายปืนบน M17 ด้วย right-click drag/snap 5m เหมือน Classic
   - Hub Linear Target inputs เป็น bridge เข้า `SpecialCorrectionPanel` state จริง จึงใช้กับ Compute/Save และ restore saved batch เดียวกัน
   - M17 ใน Hub แสดงเส้น `Target Attitude` และ aimpoints จาก projection เดียวกับ Classic ไม่ใช่ preview แยก
   - Toggle `AOL` อยู่ล่างซ้ายของ M17 board และ `GTL` อยู่ล่างขวาของ M17 board
   - เมื่อ On, panel `CORRECTION` เปลี่ยนเป็น `SPECIAL CORRECTION` แบบ single surface และใต้ header มี underline toggle แถวเดียว: `NO CORR / REG CORR / MET CORR`
   - `NO CORR` หมายถึงไม่ใช้ Registration/Met source; สร้างหลักฐานยิงรายปืนจาก Gun Direction to Aimpoint, Table F, SI/CAS, และ geometry ของปืนนั้น โดยยังบวก Table F drift เข้ากับ CHT DF ก่อนออก `DF TO FIRE`
   - `REG CORR` แสดง DDL `Precision Registration`, ปุ่ม `Lazy Z` สำหรับเปิด saved Registration/Lazy Z detail เดิม, และ metric `RK / TK / DK` จริงจาก registration ที่เลือก; ถ้าขาด factor ใดต้อง block `Compute`
   - ใน `REG CORR`, firing data รายปืนใช้ `ENTRY RG = round(CHT RG x RK, nearest 10m)`, `TOT RG CORR = ENTRY RG - CHT RG`, `TI = Table F FS @ ENTRY RG x TK`, และ `DF TO FIRE = CHT DF + DRIFT + DK` ไม่ใช่บวก `DK` เดี่ยว ๆ
   - Mission/Setup evidence ของ `REG CORR` ต้องแสดง `RK` และ tile `ENTRY RG` แบบสั้น; ไม่ต้องแสดงบรรทัดสูตร `CHT RG x RK = ENTRY RG` หรือ `RG Δ AUDIT` รายปืนใน UI แต่ยังเก็บ metadata ไว้สำหรับ audit/restore
   - Mission/Setup evidence ของ `REG CORR` ต้องแตก deflection source เป็น `DK / Drift / TOT DF CORR` โดยใช้ `L/ซ้าย = +`, `R/ขวา = -`, `TOT DF CORR = Drift + DK`, และ `DF TO FIRE = CHT DF + TOT DF CORR`
   - `MET CORR` มี underline ย่อย `MET + VE / SUBS MET`
   - `MET + VE` แสดง custom DDL `Met Message` พร้อม comment/รายละเอียดจาก Met Message และคำนวณ live รายปืน โดยใช้ Primary Computation `weaponType / CHG / curve` เป็น table source แล้วหา met line จาก `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE`; ถ้า Table F/B/K/G หาย, CHT RG out-of-range, Table B ไม่มี ceiling row, หรือ Met Message ไม่มี line ที่ lookup ได้ ต้องหยุดพร้อม error รายปืน ห้าม fallback เป็น line `03`
   - ใน `MET + VE`, final Fire Data ต้องมาจาก DA4200 cell path: `TOTAL RG CORR = Cell 237`, `ENTRY RG = CHT RG + round(Cell 237, nearest 10m)`, final `ELEV = Table F @ ENTRY RG`, `QE = ELEV + SI`, `TOTAL DF CORR = Cell 113`, และ `TOTAL FZ CORR = Cell 314`; endpoint `/compute/concurrent-met` ใช้ seed worksheet evidence ได้ แต่ห้ามใช้ Step 9/Step 10 เป็น final firing source หรือ fallback `TOTAL RG CORR = 0` เมื่อ Cell 237 หาย
   - ก่อน compute `MET + VE` ต้อง normalize raw Met temperature แบบ project-wide: ค่า `>=1000` คือ Kelvin x10, ค่า `100-999` คือ Kelvin ดังนั้น raw `296` ต้องได้ประมาณ `103%`; batch เก่าที่บันทึก raw `200-350` แต่ `airTempPercent <= 20` ถือว่า stale และแสดง `NEED COMPUTE`
   - `SUBS MET` ต้องจัดเป็น compact single-line source flow: `POS CORR` + DDL `Select POS CORR` + ปุ่ม `Met Worksheet` อยู่บรรทัดเดียว และ `MET MESSAGE` + DDL `Select Met` + ปุ่ม `Met Message` อยู่บรรทัดเดียว; selected summary นอก DDL ไม่ต้องแสดง
   - DDL `POS CORR` ใน `SUBS MET` แสดง saved Concurrent source แบบสั้น เช่น `CONC#1 | DF ... | VE ... | FZ ...`; เมื่อเปลี่ยน record ต้องอัปเดต `POS DF / POS VE / POS FZ` ทันทีและเปิด `Met Worksheet` ได้ทันที
   - Final `QE` ของ `SUBS MET` ต้องมาจาก `ELEV + SI` แล้วปัดเป็น nearest `1 mil` ด้วย Round Half to Even ก่อนบันทึก/restore
   - Header ของ panel ต้องมี CHG check strip เพื่อเทียบ `PRIMARY CHG` กับ `SOURCE CHG`; ถ้า `REG CORR` หรือ `SUBS MET` source CHG ไม่ตรงกับ Primary CHG ให้แสดง `CHG MISMATCH` และ block `Compute`
   - Hub workflow DDL ต้องผูกกับ Classic Special Correction state จริง ไม่ใช่ UI แยก; source policy ที่เลือกต้องบันทึกใน batch snapshot เพื่อ restore กับ CFF เดิมได้
   - DTG และการประกาศวันที่/เวลาใน Hub/Classic ใช้ [[../../DTG|DTG Rule]] เดียวกันทั้ง project โดยแสดงตัวเลขติดกัน ไม่มี prefix `DTG` และ UI ที่แยกสีได้ใช้ `DD` สีขาว / `TTTT` สีตัดพื้นหลัง / `MMYY` สีขาว
   - Header ของ Hub `SPECIAL CORRECTION` มีปุ่ม `DETAIL` เพื่อเปิด Mission Setup evidence modal ของ Special Correction batch ปัจจุบัน
   - ใน `SUBS MET`, ปุ่ม `Met Worksheet` เปิด Concurrent DA4200 ของ saved POS source; ใน `MET + VE`/`SUBS MET`, ช่อง propellant temperature รายปืนต้อง valid ก่อนปุ่ม `Compute` เปิด
   - ปุ่ม `Compute` ต้อง disabled จนข้อมูลของ source mode นั้นครบ; เมื่อพร้อมให้เป็นสีแดง และกดแล้ว recompute+save จาก source ที่เลือกปัจจุบันเสมอ
   - ปุ่ม `Apply` อยู่ข้าง `Compute` ใน footer และกินพื้นที่ครึ่ง panel เท่ากัน; `Apply` ใช้เลือก saved batch ที่ match กับ `missionId + firingPointId + specialMode + sourceKey` เป็นตัวแก้ที่ใช้จริงใน Hub/Primary Computation โดยไม่คำนวณซ้ำ และบันทึกใน `tb_spc_correction_applications`
   - ถ้า source policy ที่เลือกเคย `Compute` ไว้แล้ว โปรแกรมต้องดึง saved batch ที่ match กลับมาแสดง `To Fire` ทันที; ถ้าไม่มี batch ที่ match จึงแสดง `NEED COMPUTE`
   - CORR source ที่ถูก `Apply` ต้อง highlight เหลืองนีออนใน underline toggle และ `PRIMARY COMPUTATION` strip ต้องแสดงรายปืนเป็น `# / To Fire / DF / QE` จาก applied saved batch
   - เมื่อ Special Correction On แถวที่ 2 ของ `PRIMARY COMPUTATION` ต้องให้ per-gun strip กินเต็มความกว้าง. แต่ละ `#N / To Fire` ใช้กล่องพื้นดำ; identifier/label เป็นสีขาว และค่าข้อมูล `DF/QE` เป็นเขียวนีออน เพื่อแยก label กับ issued data โดยไม่พึ่งสีอย่างเดียว
   - รายปืนใน Hub right panel แสดงแบบ aligned text ไม่ใช่ table cell: `Gun / Adjust / To Fire / Fire Data`; `Gun Position` อยู่ใน `PRIMARY COMPUTATION` strip แทน
   - ปุ่ม `Fire Data` รายปืนเปิด modal `MISSION / SETUP · #gun` และ header มี toggle `FIRE DATA / MET WORKSHEET`; `MET WORKSHEET` เปิด DA4200 ของปืนนั้นสำหรับ `MET + VE` หรือ `SUBS MET` และ disabled ใน `NO CORR`/`REG CORR`
   - Direction abbreviations: lateral ใช้ `L/R`, gun position range ใช้ `F/B`, adjust range ใช้ `A/D`; ตัวเลขใช้สีตัดพื้นหลังเพื่ออ่านเร็ว
   - ถ้าแก้ `Target Attitude`, `Target Length`, หรือ `Lethal Radius` หลังมี saved Linear batch แล้ว `Adjust` ต้อง update สด แต่ `To Fire` ต้องแสดง `NEED COMPUTE` แทนเลข `RG/DF/QE` เก่าจนกว่าจะ compute/save ใหม่
   - ถ้าแก้ `Target Attitude`, `Lethal Radius`, หรือย้าย burst หลังมี saved Special Sheaf batch แล้ว `Adjust` ต้อง update สด แต่ `To Fire` ต้องแสดง `NEED COMPUTE` แทนเลข `RG/DF/QE` เก่าจนกว่าจะ compute/save ใหม่
   - ปุ่ม `Compute` ใน Hub เรียก Classic `SpecialCorrectionPanel` compute/save flow ผ่าน shared instance เพื่อให้ `Compute`, `Save Batch`, และ rule ล้าง mode ตรงข้ามใช้ source of truth เดียวกัน

การแสดงผลที่ควรรักษา:

### DUAL paired Special Correction สำหรับ Mass Fire

ข้อกำหนดระบบนี้เป็น implementation contract ที่ต่อยอดจากหลัก Special Corrections ราย howitzer ใน Ch.12 และการจัด sheaf/mass fire ใน Ch.15:

- บริบท canonical คือสองชุด exact `Unit + FP + CFF` และต้องเป็น CFF เดียวกัน; ห้ามอ่าน Unit จาก CFF.
- Special mode/target geometry ใช้ร่วมกัน แต่ correction source และ firing-condition evidence คงแยกต่อ Unit.
- ใช้ gun roster จริงของแต่ละ Unit เป็น `N + M`; Linear Target แจก aimpoint ต่อเนื่องหนึ่งครั้งตลอด formation รวม แล้วจึง split ผลราย Unit.
- DUAL Linear Target เริ่มด้วย `Target Length = 400m` และ `Lethal Radius = 30m`; saved paired batch ที่มี input snapshot ต้อง restore ค่าที่บันทึกแทน default.
- ภายในการ์ด M17 มุมบนซ้าย/ขวาแสดง Unit + สีฝั่งและ `ซ่อน/แสดง`; ล่างซ้ายเป็น `ภย.` (AOL) และล่างขวาเป็น `ปม.` (GTL). การซ่อน Unit เป็น display-only; computation ยังคงรวมปืนทุกกระบอกของทั้งสอง Unit. Target Attitude line แสดงเฉพาะ GTL และค่ามุม 4 หลักเหนือวงแสดงเฉพาะ active rail.
- จุด plot ต้องคงพิกัดจริง. เมื่อ label ใกล้หรือทับกันให้ fan เฉพาะ label พร้อม leader line; gun label ใช้เลขในวงกลมสี Unit และ burst/aimpoint ใช้ `L1/L2/...` หรือ `R1/R2/...` ตาม physical plot side. Linear burst และ GTL adjust link ใช้สีแดง.
- `Compute` สร้าง paired batch ของทั้งสอง Unit atomically และเปิด result modal เพื่อแสดง firing data/evidence รายปืนก่อน Fire Order; `Apply Both Units` ใน modal เลือก paired batch เดียว atomically และ modal คงเปิดพร้อมสถานะ applied.
- Mass Fire Order ต้อง freeze canonical schema-version-2 snapshot จาก applied database pair ของแต่ละ Unit และตรวจว่าทั้งสอง application ยังชี้ pair เดียวกันพร้อม gun roster ครบก่อน issue. Snapshot ต้องคง identity, mode/source/geometry, firing conditions/inputs, correction-source evidence และ calculation/audit evidence เต็มรายปืน เพื่อเปิดย้อนหลังโดยไม่ recompute.
- Firing Sheet สมาชิกบันทึก initial Special Correction หนึ่งแถวต่อปืนเรียงติดกันโดยไม่เว้นบรรทัด. Higher summary เรียงปืนของ Unit แรกทั้งหมด คั่น exactly 1 blank/separator row แล้วจึง Unit ที่สอง; formation `6 + 6` ใช้ 13 tracks เป็น `6 + 1 + 6` และ cumulative ammo เริ่มใหม่ต่อ Unit.

| Field | Meaning |
|------|---------|
| Gun Position | ตำแหน่งปืนจากปืนหลักตาม AOL |
| Converge Adjust | ค่าปรับ burst/impact ให้กลับเข้ากลาง |
| Adjust To Linear | ค่าปรับจาก current plot ไปยัง Linear aimpoint ใน GTL frame |
| Adjust To Burst | ค่าปรับจาก current plot ไปยัง Special Sheaf burst รายปืนใน GTL frame |
| Gun Direction to Target | `POL` รายปืนไป target จริง |
| Gun Direction to Aimpoint | `POL` รายปืนไป Linear aimpoint หรือ Special Sheaf burst |

---

## ดูเพิ่มเติม / See Also

- [[ch12-terrain-gun-position-corrections|Ch.12 Terrain & Gun Position Corrections — Special Corrections]]
- [[ch15-techniques-of-fire|Ch.15 Techniques of Fire — Converged Sheaf]]
- [[../M17 Plotting Board/ch-sheaf-aol|M17 Sheaf Corrections & AOL]]
- [[../M17 Plotting Board/ch02-operation|M17 Operations — WT Azimuth, Range, Mil Relation]]
- [[ch07-firing-tables|Ch.7 Firing Tables — TFT DR and MV corrections]]
