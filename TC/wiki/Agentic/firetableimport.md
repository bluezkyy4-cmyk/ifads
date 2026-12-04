---
tags: [agentic, mirror, firing-table-import]
source: TC-3-09.81
---

# Fire Table Import Rule (Mirror)

> **Root source-of-truth:** `firetableimport.md` — page นี้ mirror + cross-link

Rule hub สำหรับ rename CSV, import firing tables เข้า DB, parser mapping, และ UI filter ของ `FiringTable` อ่านก่อนแตะ `Firing Table/M56_CSV/`, `backend/prisma/seed.js`, `/api/firing-tables`, `FiringTablePanel`, หรือ Primary Computation charge choices

## Core Rules

- **Source**: CSV อยู่ที่ `Firing Table/M56_CSV/`; `M56.mdb` ใช้ audit/export gap เท่านั้น; ห้าม hand-enter DB JSON
- **Filename**: ใช้ `TableA/B/E/F/G/H/I/J/K`; legacy `TableTE/TH/TI/TJ` ต้อง rename เป็น `TableE/H/I/J`; underscore metadata/smoke files ไม่ใช่ charge tables
- **Import scope**: M1 charges `CHG 1`, `CHG 2`, `CHG 3`, `CHG 3P`, `CHG 4`, `CHG 4P`, `CHG 5`, `CHG 6`, `CHG 7`; import parser-supported tables present in CSV
- **ILLUM**: `105mm_ILLUM_M314A3_Charge{N}_TableA.csv` import เป็น `weaponType = 105mm ILLUM M314A3`, `tableType = A`; ไม่เข้า Primary Computation จนกว่าจะมี usable F/G support
- **Seed**: import ต้อง filename-driven; upsert ด้วย `weaponType + charge + tableType`; ห้าม hard-code แค่ CHG ที่มีอยู่เดิม
- **Source-empty**: table ที่ source empty ได้เฉพาะเมื่อยืนยันจาก CSV/MDB เช่น `105mm_Charge3_TableG.csv`
- **CHG 7 reverse CSF**: Table G low-angle corrected CSF values ต้อง preserve เป็น string ทศนิยม 3 หลักใน DB JSON เมื่อ CSV ตั้งค่าไว้เช่นนั้น

## Table B

- Table B source files are `105mm_Charge{N}_TableB.csv` for M1 charges `1`, `2`, `3`, `3P`, `4`, `4P`, `5`, `6`, and `7`
- Table B is a static 16-row met-line height trajectory base table with source fields `MET_LINE,HEIGHT_TRAJECTORY_BASE_M`
- Parser stores `MET_LINE` as `met_line` string preserving two-digit source format, and `HEIGHT_TRAJECTORY_BASE_M` as numeric `height_trajectory_base_m`
- Do not create ILLUM Table B unless ILLUM source/support rules are explicitly expanded

## Table K

- Table K source files exist for all supported M1 charges: `1`, `2`, `3`, `3P`, `4`, `4P`, `5`, `6`, and `7`
- Source fields are `CHT RG,HEIGHT_TRAJECTORY_BASE_M,Curve`
- Parser stores `CHT RG` as numeric `cht_rg`, `HEIGHT_TRAJECTORY_BASE_M` as numeric `height_trajectory_base_m`, and explicit `Curve` as numeric `curve`
- `curve = 0` = low angle; `curve = 1` = high angle. Do not infer Table K curve from row order when source carries explicit `Curve`

## Table G Curve

- `curve = 0` = `มุมยิงเล็ก`
- `curve = 1` = `มุมยิงใหญ่`
- ถ้า source CSV ไม่มี/ผิดใน high-angle branch ให้ infer จาก elevation/branch; rows ที่ elevation ตั้งแต่ 800 mils ขึ้นไป persist เป็น `curve: 1`
- Low-angle rows persist เป็น `curve: 0`
- UI ต้องแสดง `0 = มุมยิงเล็ก`, `1 = มุมยิงใหญ่`

## Table F Elevation Interpolation

- Precision Registration ใช้ `TI @ ELEV` จากค่า `fuze_setting_graze` ใน Table F ที่ DHD Elevation โดย interpolate ระหว่าง elevation สองแถวที่คร่อมค่า และปัด Round Half to Even ที่ 0.1
- `DHD TI` เป็นหลักฐานชนวนจริงคนละ source; ห้ามแทน Table F ที่ขาด/นอกช่วงด้วย DHD TI และห้ามคัดลอก `TI @ ELEV` กลับไปเป็น DHD TI
- ถ้าไม่มี Table F rows ที่คร่อมค่า ให้แสดง `—` และให้ total TI correction/TK เป็น unavailable เช่นกัน

## Precision Registration Transfer

- ย้ายได้จาก Precision Registration ต้นฉบับเท่านั้น; record ที่รับโอนห้ามเป็น source ต่อ และ source เดิมต้องไม่ถูกแก้ไข.
- identity ปลายทางคือ `sourceCorrectionId + destinationFiringUnitId`; ส่งซ้ำให้ update record เดิมแบบ idempotent.
- record ที่ถ่ายทอดเป็น operational correction ใหม่ของหน่วยปลายทาง: database owner, `firingConditions`, `correctionIdentity`, snapshot identity และ UCARET/GFT ต้องเป็นหน่วยปลายทางทั้งหมด. หน่วยต้นทางเก็บได้เฉพาะ provenance (`transferredFromCorrectionId`, `sourceSnapshot`, transfer history) และห้ามหลุดมาเป็นตัวแก้ที่เลือกใช้ของหน่วยปลายทาง.
- ใช้ Table F ชุดเดียวที่ตรง weapon, charge, curve/angle และ table identity ของ source; ข้อมูลนอกช่วงให้ unavailable และห้าม extrapolate.
- หา `MVV ปลายทางเฉลี่ย − MVV ต้นทางเฉลี่ย`: ค่าลบใช้ Table F column 10, ค่าบวกใช้ column 11, ค่า 0 ใช้ factor 0.
- สูตร canonical ยึดเครื่องหมายจากคอลัมน์ Table F: `ผล MVV แบบมีเครื่องหมาย = |ΔMVV| × factor แบบมีเครื่องหมาย`; `ระยะหลัง MVV = DHD range ต้นทาง + ผล MVV แบบมีเครื่องหมาย`; `Lazy Z ปลายทาง = ระยะหลัง MVV × RK ต้นทาง`; `RK ปลายทาง = Lazy Z ÷ DHD range ต้นทาง`. UI อาจแสดง ΔMVV พร้อมเครื่องหมายเพื่อบอกคอลัมน์ที่เลือก แต่ห้ามทิ้งเครื่องหมายจากตารางหรือแสดงเป็นการลบค่าติดลบ.
- ให้คง TK จากหลักฐานต้นทางเป็น time factor ที่ถ่ายทอด. เมื่อหา EL ปลายทางได้ ให้เปิด Table F ด้วย EL ดิบก่อนปัดเพื่อหา `TI @ ELEV` และ `Drift @ ELEV` ปลายทาง แล้วคำนวณ `DHD TI ปลายทาง = TI @ ELEV ปลายทาง × TK ต้นทาง`, `total TI = DHD TI ปลายทาง − TI @ ELEV ปลายทาง` และ `DK = total DF ต้นทาง − Drift @ ELEV ปลายทาง`; ห้ามคัดลอก DHD TI, TI @ ELEV หรือ Drift ต้นทางไปเป็นหลักฐานปลายทาง.
- ป้าย GFT/UCARET เปลี่ยน Unit แต่คง Charge และ DHD RG ต้นทาง; เฉพาะ EL ใหม่อ่าน Table F ที่ Lazy Z ใหม่ เช่นกรณีนอกตาราง `ร้อย.ป.472 CHG 6 RG 7590 EL 605 → ร้อย.ป.473 CHG 6 RG 7590 EL —`.
- ปัด Round Half to Even ตาม checkpoint: ระยะ/Lazy Z ใกล้ 10 m, RK/TK ที่ .001 และ EL ใหม่ใกล้ 1 mil เมื่อมีค่าในตาราง.
- ถ้า Lazy Z ใหม่อยู่นอก Table F ให้ EL, TI @ ELEV, DHD TI ปลายทาง, Drift, total TI และ DK เป็น `—`; คง Lazy Z/RK ที่คำนวณได้และ TK ต้นทาง, ไม่ block การสร้าง correction แต่ห้าม extrapolate หรือคัดลอกหลักฐานต้นทางลงปลายทาง. FP, AOL, mission status และ Common Survey ของหน่วยรับไม่ใช่ input.
- Preview ฝั่ง clientเป็นข้อมูลประกอบ; backend ต้องคำนวณ canonical ใหม่ตอน commit.

## Table J Column Correction

- Table J CSV columns 6-7 = fuze-setting correction for air density decrease/increase
- Table J CSV columns 8-9 = fuze-setting correction for air temperature decrease/increase
- Table J source order is authoritative: `FS, MV DEC, MV INC, HW, TW, DEN DEC, DEN INC, TEMP DEC, TEMP INC, WT DEC, WT INC`
- แก้เฉพาะ header; ห้ามสลับ value columns
- Parser map ตาม source position:
  - `fs_dens_dec` / `fs_dens_inc` รับ columns 6-7
  - `fs_temp_dec` / `fs_temp_inc` รับ columns 8-9
- Any display/export/debug table ต้องแสดง DEN ก่อน TEMP สำหรับ Table J
- Downstream computation/UI ใช้ stored field meaning ตรง ๆ; ไม่มี Air Temp/Air Density repair layer ซ้ำ

## UI Guard

- Firing Table viewer แสดงทุก imported group ได้ รวม ILLUM
- Primary Computation charge choices ต้องมีเฉพาะ group ที่มี usable Table F และ usable Table G rows
- ถ้ามี charge ซ้ำต่าง weapon type ให้แสดง weapon type context แต่คง payload canonical `weaponType` + `charge`

## Doctrine References

- [[../TC-3-09.81/ch07-firing-tables|Ch.7 Firing Tables]]
- [[../TC-3-09.81/ch08-site|Ch.8 Site / CAS / CSF]]
- [[../TC-3-09.81/ch11-meteorological-techniques|Ch.11 Meteorological Techniques]]
- [[rounding-rule|Rounding Rule]]

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[schema|Agentic Schema]]
- [[../index|FDC Wiki Index]]
- [[../log|Change Log]]
