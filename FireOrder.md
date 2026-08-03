# FireOrder.md - Fire Order Standing Rule

## Purpose

เอกสารนี้เป็น root standing rule สำหรับงานที่เกี่ยวกับ `Fire Order`, `Message to Observer (MTO)`, `Fire Commands`, `Fire Mission Processing`, firing sheet snapshot, และ gap assessment ของการออกคำสั่งยิงในโปรแกรม FDC

เมื่อแก้ UI, schema, API, computation snapshot, worksheet, หรือ workflow ที่เกี่ยวกับการออก `Fire Order` ให้อ่านไฟล์นี้ร่วมกับ:

- `FireMissionProcessing.md`
- `Ammocount.md`
- `firingsheet.md`
- `ROUNDING_RULE.md`
- `SafetyRule.md` ถ้างานแตะ safety, danger close, safety corridor, หรือ safety diagram

ทุกการประเมินต้องยึด Five Requirements for Accurate Predicted Fire:

1. Accurate target location
2. Accurate firing unit location
3. Accurate weapon and ammunition information
4. Accurate meteorological information
5. Accurate computational procedures

## Doctrine References

- `TC/wiki/TC-3-09.81/ch01-gunnery-problem.md` - Five Requirements และกรอบความถูกต้องของ predicted fire
- `TC/wiki/TC-3-09.81/ch05-fire-mission-messages.md` - Fire Order 10 elements, MTO, Fire Commands
- `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md` - Fire Mission Processing, DA Form 4504, chart data, firing data
- `TC/wiki/TC-3-09.81/ch11-meteorological-techniques.md` - Met corrections, position constants, met validity
- `TC/wiki/TC-3-09.81/ch13-special-missions.md` - ILLUM, WP/Smoke, DPICM, FASCAM, Copperhead
- `TC/wiki/TC-3-09.81/ch14-safety.md` - Danger Close, safety, high-angle restrictions
- `TC/wiki/TC-3-09.81/ch15-techniques-of-fire.md` - Sheaf, Zone/Sweep, TOT, FPF, massing
- `TC/wiki/TC-3-09.81/ch16-ammunition.md` - Projectile, fuze, propellant, lot, MV, square weight

## ตอนนี้โปรเจคมีข้อมูลอะไรบ้าง

### Doctrine / Knowledge Workspace

- `TC/raw/` มี source หลัก: TC 3-09.81, FM 6-40, และ TM M17 Plotting Board
- `TC/wiki/` มี TC 3-09.81 ingested เป็น chapter pages `ch01` ถึง `ch18`
- `TC/wiki/` มี FM 6-40, M17 Plotting Board, และแบบฝึก plotting
- `TC/wiki/index.md` เป็น catalog หลัก
- `TC/wiki/log.md` เป็น append/prepend change log ของ wiki work
- `TC/wiki/program/gaps.md` ถูกอ้างใน index แต่ยังไม่มีไฟล์จริง เป็น known documentation gap

### Root Rule Documents

- `FireMissionProcessing.md` กำหนดชื่อ canonical, workflow, correction state, cleanup, และ snapshot behavior ของ Fire Mission Processing
- `Ammocount.md` กำหนด ammo identity เป็น `Shell + Fuze` และการขยายจำนวนยิงด้วย `gunCount`
- `firingsheet.md` กำหนด firing sheet source-of-truth, cell display, underline, repeat fire, และ issue snapshot behavior
- `SafetyRule.md` กำหนด Safety UI, safety corridor, safety block, Safety-T, และ Hub/Classic parity
- `ROUNDING_RULE.md` เป็น rule กลางสำหรับ FDC rounding: Round Half to Even
- `DTG.md` เป็น rule กลางของ program DTG format `DDTTTTMMYY`

### Program Data / Storage

- `Scenario` เก็บ LLHC, `azimuthOfLay`, default gun altitude, target prefix/counter, SOP, และ `safetyConfig`
- `FireStation` เก็บ destination/FDC call sign และตำแหน่งถ้ามี
- `FiringUnit` เก็บหน่วยยิง, call sign, unit name, active firing point, `gunCount`, per-gun MVV, SOP
- `FiringPoint` เก็บตำแหน่งยิงจริง: easting, northing, altitude, AOL, deflection
- `Observer` เก็บ call sign, ชื่อ, easting, northing, altitude
- `Position` เก็บ GP/OP/KP/saved target พร้อม target number, fuze, charge, high angle flag
- `FireMission` เก็บ CFF JSON, `fireOrder` JSON, `computedData`, status, rounds, firing sheets, และ per-FP setup links
- `MissionFiringPointSetup` เก็บ setup ต่อคู่ `missionId + firingPointId`: `computedData`, `computationSnapshot`, `controls`, และ precision registration flag
- `FiringSheet` เก็บ `cellValues`, `fireOrder` snapshot, และ DTG
- `MissionRound` เก็บ record การยิงราย round: corrections, computed, ammo, firedAt
- `RegistrationCorrection` เก็บ correction จาก registration พร้อม source mission และ firing condition
- `MetMessage` เก็บ raw/met message data ตาม scenario
- `MetCorrectionRecord` เก็บผล concurrent/met+VE/subsequent/special correction พร้อม `computeResult` และ `computeMeta`
- `SafetyBlockExecution` เก็บ executed safety block snapshot ต่อ `scenario + firingPoint + charge`

### CFF JSON ที่มีอยู่

`CFFForm` สร้าง CFF payload ที่มีข้อมูลหลักเหล่านี้:

- `dtg`
- `firingUnit` พร้อม id, call sign, unit name, `gunCount`
- `destination`
- `observer` พร้อม location snapshot
- `warningOrder`
- `locMethod`: `grid`, `polar`, `shift`, หรือ `target-number`
- target coordinate fields: `targetEasting`, `targetNorthing`, `targetAltitude`
- grid/polar/shift provenance ตามวิธีที่ใช้
- `targetDescription`, `projectile`, `fuze`, `methodOfControl`, `dangerClose`, `remarks`
- suppression/immediate suppression metadata เมื่อเป็น flow ยิงข่ม

### Fire Order JSON ที่มีอยู่

`FireOrderPanel` ออกคำสั่งยิงผ่าน `PUT /missions/:id/fire-order` และเก็บ `FireMission.fireOrder` เป็น JSON โดยมี field หลัก:

- `unitToFire`
- `adjustingElement`
- `adjustRounds`
- `projectileAdj`
- `lotChgAdj`
- `fuzeAdj`
- `basisForCorrections`
- `distribution`
- `specialInstructions`
- `methodOfFireEffect`
- `projectileEffect`
- `lotChgEffect`
- `fuzeEffect`
- `targetNumber`
- `cffNumber`
- `issuedAt`
- `computationSetup`
- `computationSnapshot`

หลังออก Fire Order แล้ว mission status เป็น `FIRE_ORDER_ISSUED` และ `PRIMARY COMPUTATION`, `PRIMARY COMPUTATION DETAIL`, และ `Firing Sheet` ต้องใช้ `issueSnapshot` ชุดเดียวกันเป็นหลัก

### Computation Snapshot ที่มีอยู่

`useMissionComputation` สร้าง `issueSnapshot` ที่เก็บ:

- correction identity: correction label, selected correction policy, registration/met correction id และ selected line
- controls: firing unit id/name, table key, charge, weapon type, curve, shell, fuze, correction mode/id, precision registration flag, firing point id/name/location
- values: chart range, expressed range, adjusted range, chart deflection, direction correction, deflection to fire, fuze setting, elevation, site, VI, CAS, angle T, drift, QE, range factors, Table F/G readings

นี่คือข้อมูลหลักที่ต้องถูก frozen เมื่อออก Fire Order เพื่อป้องกันการ recompute แล้วขัดกับคำสั่งยิงที่ออกไปแล้ว

ถ้า Hub/Classic `Special Correction` เปิดอยู่และมี applied batch ก่อนออก Fire Order ต้องเพิ่ม `computationSnapshot.specialCorrectionFireData` เพื่อ freeze Fire Data รายปืนจาก batch ที่ apply แล้วเท่านั้น:

```js
{
  batchId,
  primaryGunNumber,
  rows: [
    { gun, range, site, elevation, chartDeflection, totalDfCorrection, deflection, qe, shell, fuze }
  ]
}
```

Firing Sheet หลักต้องอ่าน snapshot นี้เพื่อเขียน Initial Fire Data ของปืนหลักและ per-gun Fire Data ใน section `คำสั่งยิงขั้นต่อไป`; ห้าม recompute Special Correction ใหม่ตอนออก worksheet

หลังออก Fire Order แล้ว snapshot นี้เป็น immutable Fire Data evidence ของคู่ `CFF + Firing Point`: `PRIMARY COMPUTATION`, Firing Sheet, และ Fire Data modal ใน issued context ต้องอ่านจาก snapshot นี้เท่านั้น แม้ผู้ใช้จะเปลี่ยน DDL/source toggle หรือ compute candidate ใหม่ภายหลัง

### Firing Tables ที่มีอยู่

- repo มี `Firing Table/M56_CSV/` สำหรับ 105mm M56 หลาย charge และ table หลายชนิด
- seed ปัจจุบันโหลด 105mm M1 สำหรับ `CHG 1`, `CHG 4`, `CHG 6`, `CHG 7` เป็นหลัก
- `CHG 4` มี Table A ใน seed; charge อื่นที่ต้องใช้ Table A หรือ ILLUM Part II ยังไม่ครบใน seed
- UI มี charge options มากกว่า table ที่ seed โหลดจริง จึงต้อง validate table availability ก่อนใช้จริง

## Fire Order ตามตำราและสถานะในโปรแกรม

| # | TC 3-09.81 Fire Order Element | ข้อมูลที่มีในโปรแกรม | สถานะ |
|---|---|---|---|
| 1 | `UNIT TO FIRE` | `unitToFire`, CFF `firingUnit`, SOP per firing unit | มี แต่ควร bind กับ active `FiringPoint` ตอน issue |
| 2 | `ADJUSTING ELEMENT AND/OR MOF` | `adjustingElement`, `adjustRounds`, `projectileAdj`, `lotChgAdj`, `fuzeAdj` | มี basic field |
| 3 | `BASIS FOR CORRECTIONS` | `basisForCorrections`, `correction`, `activeCorrectionPolicy`, met/registration correction ids | มี แต่ต้องแสดง provenance ชัด |
| 4 | `DISTRIBUTION` | `distribution`, `SHEAF_TYPES`/`SHEAF_OPTIONS`, Special Correction/Ch.18 | มี DDL ไทยตามลำดับ `กรวยปกติ`, `กรวยปิด`, `กรวยเปิด`, `กรวยพิเศษ` แต่ per-gun sheaf computation ยังไม่ครบ |
| 5 | `SPECIAL INSTRUCTIONS` | `specialInstructions` array, `SPECIAL_INSTRUCTION_OPTIONS` metadata | มี checkbox หลายรายการพร้อม English/Eng Abbr/ไทย/ไทยย่อ |
| 6 | `METHOD OF FIRE FOR EFFECT` | `methodOfFireEffect`, ammo count rules | มี basic text/count |
| 7 | `PROJECTILE IN EFFECT` | `projectileEffect`, shell selection, `PROJECTILE_OPTIONS` mapping | มี DDL ไทยเต็มพร้อม canonical payload |
| 8 | `AMMUNITION LOT AND CHARGE IN EFFECT` | `lotChgEffect`, computation charge, firing table charge | มี DDL แยก Lot/Charge แล้วรวมกลับเป็น `lotChgEffect` |
| 9 | `FUZE IN EFFECT` | `fuzeEffect`, fuze selection, time/VT computations บางส่วน | มี DDL จำกัด `ช.ไว`, `ช.เวลา`, `ช.วีที` |
| 10 | `TARGET NUMBER` | `targetNumber` จาก mission/CFF หรือเลขใหม่ที่ assign ตอนออก Fire Order | มี rule ให้ assign ตอน issue ไม่รอ EOM |

### Fire Order Line Discipline

- Elements 1-10 ต้องแสดงเป็น line ของตัวเองตามลำดับ doctrine
- Element 1 (`UNIT TO FIRE`) ต้องใช้ mapping กลางเดียวกับ `Ammocount.md` และ `firingsheet.md`: `BATTERY` แสดง `ร้อย.472`, `1ST_PLT` แสดง `มว.1`, `2ND_PLT` แสดง `มว.2`, `LEFT` แสดง `คู่ซ้าย`, `CENTER` แสดง `คู่กลาง`, `RIGHT` แสดง `คู่ขวา`, และรายกระบอกใช้ `#1` ถึง `#4`
- Fire Order DDL ต้องแสดงภาษาไทย แต่ payload ต้องเก็บ canonical value เพื่อไม่ทำให้ข้อมูลเก่าและ logic เดิมพัง
- ข้อมูลเก่า `PLATOON` ให้ fallback เป็น `1ST_PLT` / `มว.1` และนับ `2 กระบอก`
- Element 4 (`DISTRIBUTION`) ต้องใช้ mapping กลาง: `PARALLEL` แสดง `กรวยปกติ`, `CONVERGED` แสดง `กรวยปิด`, `OPEN` แสดง `กรวยเปิด`, `SPECIAL` แสดง `กรวยพิเศษ`; DDL เรียงตามลำดับนี้และ payload ยังเก็บ canonical value
- Element 5 (`SPECIAL INSTRUCTIONS`) ต้องเป็น checkbox หลายรายการ ค่า default `[]` และ payload เก็บ canonical array เช่น `["DO_NOT_LOAD","SWEEP"]`
- Element 5 checkbox label แสดงไทยเต็มเท่านั้น แต่ mapping ต้องเก็บครบ `English`, `Eng Abbr`, `ไทย`, และ `ไทยย่อ`
- Element 5 options เรียงตามนี้: `อย่าบรรจุ`, `ตามคำสั่งข้าพเจ้า`, `มุมยิงใหญ่`, `ใช้เครื่องตั้งมุมยิงประณีต`, `มุมภาค`, `ตัวแก้พิเศษ`, `ยิงกวาด`, `ยิงเป็นเขต`, `ยิงกวาดเป็นเขต`
- ถ้า Hub `Special Correction` toggle เป็น ON ตอนเปิด Fire Order ให้ auto-select `ตัวแก้พิเศษ` และ lock checkbox ห้ามแก้
- ถ้า `PRIMARY COMPUTATION` ใช้ `Angle = มุมยิงใหญ่` (`curve === "1"`) ให้ auto-select `มุมยิงใหญ่` และ lock checkbox ห้ามแก้
- `มุมภาค`, `ยิงกวาด`, `ยิงเป็นเขต`, และ `ยิงกวาดเป็นเขต` ต้องเปิด input `mils` เมื่อถูกเลือก และ persist ใน `specialInstructionDetails`
- `มุมภาค` ต้องเป็น integer `0-6399`; `ยิงกวาด`, `ยิงเป็นเขต`, และ `ยิงกวาดเป็นเขต` ต้องเป็น integer มากกว่า `0`
- `ยิงกวาด`, `ยิงเป็นเขต`, และ `ยิงกวาดเป็นเขต` เป็น mutual exclusive group เลือกได้ครั้งละหนึ่งรายการ; `มุมภาค` เลือกร่วมกับกลุ่มนี้ได้
- Element 2 ใช้เฉพาะภารกิจ `ADJUST FIRE`; ถ้า warning order อื่นให้แสดงเป็น `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` ในเฉดเทา และห้ามส่งค่า default ไปใช้เป็น adjusting data
- ข้อความ `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` เป็น UI hint เท่านั้น ห้าม persist ลง Fire Order payload, Firing Sheet, หรือ worksheet command line
- Element 2 `Rounds in adj` ต้องเป็น positive integer, default `1`, payload เก็บตัวเลขล้วน และ worksheet display เป็นเลขวงกลม เช่น `①`
- Element 2 `Fuze (adj)` ในหน้า Issue Fire Order และ Fire Order SOP ต้องใช้ DDL 3 ตัวเลือกเดียวกับ Element 9: `QUICK` แสดง `ช.ไว`, `TIME` แสดง `ช.เวลา`, `VT` แสดง `ช.วีที`; legacy `MTSQ` normalize เป็น `TIME` และ `PROX` normalize เป็น `VT`
- Element 6 (`METHOD OF FIRE FOR EFFECT`) ให้ input เป็นตัวเลขจำนวนรอบยิงเท่านั้น เช่น `2`; UI/display เติมหน่วย `ROUND(S)` ด้านหลังเอง
- Element 7 (`PROJECTILE IN EFFECT`) ต้องใช้ mapping กลาง: `HE` = `ระเบิด`/`รบ.`, `WP` = `ควันขาว`/`คข.`, `ICM` = `ระเบิดปรับปรุง`/`ICM`, `ILLUM` = `กระสุนส่องแสง`/`สส.`, `SMOKE` = `ควัน`/`ค.`, `RAP` = `ต่อระยะ`/`ต่อระยะ`
- Projectile DDL แสดงไทยเต็มพร้อม canonical เช่น `ระเบิด (HE)` แต่ payload และ computation state ต้องเก็บ canonical value เดิม; worksheet/command compact display ใช้ไทยย่อ
- Element 8 (`LOT/CHARGE IN EFFECT`) ในหน้า Issue Fire Order ต้องแยกเป็น 2 DDL: `งวดงาน` มี `งวดงาน ก`, `งวดงาน ข`, `งวดงาน ค`; `ส่วนบรรจุ` แสดง charge list ทั้งหมดเป็น `บจ. X`
- Payload เดิมยังเก็บเป็น string `lotChgEffect` โดยรวมกลับเป็นรูปแบบ canonical ใหม่ เช่น `งวดงาน ก บจ. 4`
- ถ้า computation setup ส่ง charge มา ให้ DDL เลือก charge นั้นเป็น `บจ. X` โดยคง lot จาก SOP/current value หรือ fallback `งวดงาน ก`; legacy `LOT A/H CHG 4` ต้อง parse/normalize เป็น `งวดงาน ก บจ. 4` เมื่อเปิด form ใหม่
- Elements 6, 7, 8, และ 9 ห้ามรวมเป็นกลุ่มเดียวแบบ `6-9 Fire for Effect`
- Element 8 ใน SOP ต้องแยก DDL เช่นเดียวกัน และอยู่ใต้ line ของ Element 8 ไม่ปนกับ Element 7 หรือ 9
- Element 9 (`FUZE IN EFFECT`) ในหน้า Issue Fire Order และ Fire Order SOP ต้องเหลือ DDL 3 ตัวเลือกเท่านั้น: `QUICK` แสดง `ช.ไว`, `TIME` แสดง `ช.เวลา`, และ `VT` แสดง `ช.วีที`; legacy `MTSQ` normalize เป็น `TIME` และ `PROX` normalize เป็น `VT`
- Element 10 ต้องมีเลขก่อนหรือพร้อมออก Fire Order: ถ้า CFF ขอด้วย target-number ให้ใช้เลขนั้น; ถ้าไม่ใช่ ให้ backend assign จาก `scenario.targetPrefix + scenario.missionCounter` และ increment counter ตอน issue
- UI, worksheet, SOP detail, issue preview, และ Fire Order summary ต้องอ่านง่ายแบบ FDO ตรวจทีละ line ได้ทันที
- ถ้าพื้นที่ UI จำกัด ให้ใช้ compact row ได้ แต่ห้ามทำให้ element number 6, 7, 8, 9 หายหรือถูก merge เป็น label เดียว

## สิ่งที่ขาดสำหรับใช้งานจริงตาม Five Requirements

### 1. Accurate Target Location

มีแล้ว:

- CFF รองรับ `grid`, `polar`, `shift from KNPT`, และ suppression target-number reuse
- CFF payload เก็บ observer snapshot และ resolved target coordinate
- chart preview/mission queue ใช้ target coordinate จาก CFF

ต้องเพิ่ม:

- ห้าม silently fallback `targetAltitude` เป็น `0` โดยไม่บอก operator; ต้องมีสถานะชัดเจนว่า altitude known หรือ unknown
- ต้องคง rule ว่า `targetNumber` ถูก assign หรือยืนยันตอนออก Fire Order ไม่ใช่รอ EOM
- ต้องแสดง provenance ของ target location เช่น Grid direct, Polar from observer, Shift from KNPT, หรือ existing target-number source
- Danger Close ต้องไม่เป็นแค่ checkbox; ต้องมี distance/safety evidence เมื่อ friendly data มีพอ
- Suppression/Immediate Suppression ที่อ้าง target เดิมต้องเก็บ source target id/number และ coordinate snapshot สำหรับ audit

### 2. Accurate Firing Unit Location

มีแล้ว:

- มี `FiringUnit` และ `FiringPoint` แยกกัน
- active firing point เก็บ easting/northing/altitude/AOL/deflection
- `MissionFiringPointSetup` เก็บ setup ต่อ `missionId + firingPointId`
- `issueSnapshot.controls` เก็บ firing point id/name/location เมื่อมี active FP

ต้องเพิ่ม:

- ออก Fire Order ต้อง block ถ้าไม่มี active `FiringPoint` ที่ชัดเจน
- Fire Order ต้อง freeze `FiringUnit + FiringPoint + AOL + deflection + altitude` snapshot เสมอ
- ถ้า CFF ถูกเปิดกับ FP อื่น ต้องใช้ link/reassign rule จาก `FireMissionProcessing.md` ไม่ fallback ไป FP อื่นเงียบ ๆ
- Mass fire หรือ multi-battery workflow ต้องตรวจ common survey/common azimuth ก่อนใช้ shared fire order

### 3. Accurate Weapon and Ammunition Information

มีแล้ว:

- มี projectile, fuze, charge option lists
- มี firing table DB และ CSV source สำหรับ 105mm M56
- มี `gunCount` และ `gunMvvs`
- มี ammo count rule: `Shell + Fuze` เป็น identity, จำนวนจริงขยายด้วย `gunCount`
- มี registration/met correction records ที่ผูก firing condition บางส่วน

ต้องเพิ่ม:

- Validate ว่า selected `weaponType + charge + tableType + curve` มี table จริงก่อน issue Fire Order
- เติม seed/table support ให้ตรงกับ charge options ที่ UI เปิดให้เลือก โดยเฉพาะ `CHG 2`, `CHG 3`, `CHG 5`, `CHG 4S/5S/6S` ถ้าจะให้ใช้จริง
- เติม Table A/line-number support ให้ครบทุก charge ที่ใช้กับ met workflow
- เพิ่ม shell/fuze compatibility ตาม Ch.5 และ Ch.16 เช่น HE/Q, HE/TI, HE/VT, ILLUM/TIME, DPICM/MTSQ, WP rules
- เก็บ lot, charge, projectile square weight, propellant temperature, MVV/EFC และ per-gun data ให้ตรวจย้อนกับ Fire Order ได้
- เติม special ammunition data: ILLUM Part II, DPICM/FASCAM MTSQ data, Copperhead timing, Excalibur coordinate precision

### 4. Accurate Meteorological Information

มีแล้ว:

- มี `MetMessage`
- มี `MetCorrectionRecord` สำหรับ concurrent, met+VE, subsequent, special correction
- มี Ch.11 wiki สำหรับ met message, validity, line checks, position constants
- มี DA4200/met correction workflow บางส่วนในโปรแกรม

ต้องเพิ่ม:

- Met message ต้องมี validity/age warning ตาม Ch.11 เช่น firing position ใหม่, เคลื่อนที่เกิน 4 km, direction of fire เปลี่ยนมาก, weather change, dawn/dusk
- ต้องตรวจ line-to-line errors: wind direction, wind speed, temperature, pressure trend
- Fire Order ต้องแสดงว่าใช้ `ไม่ใช้ตัวแก้`, registration correction, concurrent met, met+VE, subsequent met, หรือ special correction ใด พร้อม record id/display name
- ต้องเก็บ met source/provenance ใน issue snapshot เพื่อ audit ไม่ให้หลัง reload ดึง correction stale
- ถ้า selected met/correction หายหรือ owner ไม่ตรง mission/firing point ต้อง clear หรือ block ตาม cleanup rule

### 5. Accurate Computational Procedures

มีแล้ว:

- คำนวณ chart range/chart deflection จาก target กับ firing point
- คำนวณ Table F/G readings, elevation, drift, site, QE, fuze setting, range factors, Angle T บางส่วน
- มี issue snapshot เป็น source-of-truth หลัง Fire Order
- มี firing sheet display rules ที่ห้าม recompute ขัดกับ snapshot

ต้องเพิ่ม:

- `MTO` generator/panel: Units to Fire, changes/additions, number of rounds, target number
- MTO additional info: `Angle T`, `PE_R`, `TOF`, `SPLASH`, `SHOT`, `ROUNDS COMPLETE`
- `Fire Commands` 11 elements generator ที่ดึงจาก Fire Order + issueSnapshot
- `TOT / TTF`: คำนวณ `TTF = TOT - TOF` และรองรับ short-count TOT
- `Zone/Sweep`: สร้าง volley list ของ QE/DF sequence
- `Converged/Open Sheaf`: คำนวณ per-gun DF adjustment ไม่ใช่แค่เลือก distribution
- `High Angle`: ต้องมี HA firing table/site/drift procedure และ block ถ้าไม่มี HIGH ANGLE ใน Fire Order
- `ILLUM`: ต้องมี HOB/FS computation, OPT HOB, rate/sustained fire, SPLASH
- `FPF`: ต้องมี pre-loaded fire data record และ activation path
- `FASCAM`: ต้องมี report generator และ minefield/self-destruct data
- `Copperhead`: ต้องมี laser code, TOF, laser on/off timing
- `Mass Fire`: ต้องมี BN fire order/multi-battery target distribution และ per-battery TTF

## ลำดับความสำคัญ

### High

- เพิ่ม Fire Order issue gate: target number, target altitude state, active FiringPoint, table availability, and correction provenance
- บังคับ freeze issue snapshot ให้มี `FiringUnit + FiringPoint + weapon/ammo + correction + computed firing data` ครบ
- ทำ MTO panel/generator พร้อม Angle T, PE_R, TOF, SPLASH และ rounds
- Validate charge/table availability ให้ตรงกับ charge ที่ UI ให้เลือก
- แสดง safety/danger close evidence ใน Fire Order workflow เมื่อข้อมูลเพียงพอ

### Medium

- เติม met validity checks และ line-to-line validation
- เติม shell/fuze compatibility และ Fire Order announcement rule ตาม Ch.5
- ทำ TOT/TTF, Zone/Sweep, Converged/Open sheaf per-gun computation
- ทำ High Angle workflow และ ILLUM HOB/FS workflow
- เติม Table A/Part II seed support ให้ workflow ที่ต้องใช้ line number และ special ammo ทำงานจริง

### Low

- ทำ FPF pre-loaded fire data activation
- ทำ FASCAM report generator
- ทำ Copperhead laser timing workflow
- ทำ mass fire/multi-battery module
- ทำ Excalibur/precision munition workflow และ 10-digit MGRS parser

## Operating Rules

- ก่อนแก้ Fire Order หรือ Fire Mission Processing ต้องตรวจ Ch.5, Ch.9, และ Five Requirements จาก Ch.1
- Fire Order ที่ออกแล้วต้องใช้ issue snapshot เป็น source-of-truth; ห้ามให้ worksheet/detail recompute แล้วขัดกับคำสั่งยิงเดิม
- ถ้างานเกี่ยวกับ ammo count หรือ firing sheet ให้ตรวจ `Ammocount.md` และ `firingsheet.md`
- ถ้างานเกี่ยวกับ safety, danger close, safety corridor, หรือ safety diagram ให้ตรวจ `SafetyRule.md`
- ถ้างานเกี่ยวกับ rounding ให้ใช้ `ROUNDING_RULE.md` และห้ามใช้ half-up rounding โดยไม่ตั้งใจ
- ทุกการแก้เอกสาร doctrine/wiki ต้องบันทึกใน `TC/wiki/log.md`
