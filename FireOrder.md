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
- `MissionFiringPointSetup` เก็บ setup ต่อ triple `missionId + firingUnitId + firingPointId`: `computedData`, `computationSnapshot`, `controls`, และ precision registration flag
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

หลังออก Fire Order แล้ว snapshot นี้เป็น immutable Fire Data evidence ของ exact `Firing Unit + Firing Point + CFF` (`Unit + FP + CFF`): `PRIMARY COMPUTATION`, Firing Sheet, และ Fire Data modal ใน issued context ต้องอ่านจาก snapshot นี้เท่านั้น แม้ผู้ใช้จะเปลี่ยน DDL/source toggle หรือ compute candidate ใหม่ภายหลัง. ก่อนออก Fire Order อนุญาตให้ Compute/save/apply Special Correction candidate โดยยังไม่มี setup ได้; ขั้น issue เป็นผู้สร้าง/update setup และ freeze candidate ที่ Apply แล้ว.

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
| 8 | `AMMUNITION LOT AND CHARGE IN EFFECT` | `lotChgEffect`, computation charge, firing table charge | Issue modal แยก lot input กับ read-only computation charge แล้วรวมกลับเป็น `lotChgEffect`; SOP คง DDL |
| 9 | `FUZE IN EFFECT` | `fuzeEffect`, fuze selection, time/VT computations บางส่วน | มี DDL จำกัด `ช.ไว`, `ช.เวลา`, `ช.วีที` |
| 10 | `TARGET NUMBER` | `targetNumber` จาก mission/CFF หรือเลขใหม่ที่ assign ตอนออก Fire Order | มี rule ให้ assign ตอน issue ไม่รอ EOM |

### Fire Order Line Discipline

- หลังออก Initial Fire Order สำเร็จ ให้สร้าง persistent staff alert `FIRE_ORDER_ISSUED` สำหรับ exact `Scenario + Firing Unit + Firing Point` เพื่อเข้า HUB/DUAL Command Alert Deck พร้อมกับ Gun delivery alert เดิม. Socket เป็น fast path และ pending API เป็น recovery path; ห้ามสร้าง ephemeral Fire Order card ซ้ำ.
- Role COMPUTER ออก/ยกเลิก Fire Order และทำ workflow ปฏิบัติการอื่นได้เท่ากับ FDO บน HUB/CLASSIC; ข้อยกเว้นคือ COMPUTER เข้า DUAL ไม่ได้.

- Elements 1-10 ต้องแสดงเป็น line ของตัวเองตามลำดับ doctrine
- Element 1 (`UNIT TO FIRE`) ต้องใช้ mapping กลางเดียวกับ `Ammocount.md` และ `firingsheet.md`: draft ใหม่ใน Issue Fire Order modal default เป็น canonical `BATTERY` เสมอและห้าม SOP ทับ; DDL แสดงชื่อย่อของ Firing Unit ที่เลือกจริง เช่น `ร้อย.ป.471` แสดง `ร้อย.471` โดย payload ยังเป็น `BATTERY`; ตัวเลือกอื่นคง canonical `1ST_PLT`, `2ND_PLT`, `LEFT`, `CENTER`, `RIGHT`, `#1` ถึง `#4`
- เมื่อเลือก source Firing Unit ที่มี child platoons หรือเลือก child `มว.1/มว.2` โดยตรง Element 1 ต้อง fix เป็น canonical `BATTERY`: source หมายถึงทั้งกองร้อย ส่วน child หมายถึงทุกปืนจริงในหมวดนั้น. ห้ามใช้ `1ST_PLT/2ND_PLT` ซ้ำภายใน child เพราะจะตัด scope สองชั้น.
- Fire Order DDL ต้องแสดงภาษาไทย แต่ payload ต้องเก็บ canonical value เพื่อไม่ทำให้ข้อมูลเก่าและ logic เดิมพัง
- Firing Unit ที่เลือกใน HUB/DUAL/Classic เป็น context ของชื่อ `BATTERY` และ Fire Order SOP; ห้ามใช้ CFF Unit เดิมแทนเมื่อ computation snapshot ระบุ Unit ที่เลือกแล้ว
- Firing Sheet command cells ต้องรักษา context เดียวกัน: `BATTERY` ใน Cell 67, 77 และ 118 อ่าน `firingUnitName` จาก issued computation snapshot ก่อนเสมอ; default label ใช้ได้เฉพาะข้อมูล legacy ที่ไม่มี Unit context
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
- Element 2 `Adjusting Element` ใช้ DDL เฉพาะปืนที่มี active Gun User assignment ใน Firing Unit ปัจจุบัน, แสดง `#N DisplayName` และ fallback `username`; default เป็นเลขปืนต่ำสุด แต่ payload เก็บเพียง canonical `#N`. ถ้าไม่มี assignment ที่ match ต้อง block การ issue Adjust Fire
- Element 2 Lot/Charge และ Element 8 ใน Issue modal แยกเป็น input `งวดงาน` default `ก` กับ read-only `ส่วนบรรจุ` ที่ derive จาก CHG ของ computation เท่านั้น; ตอน issue รวมกลับเป็น canonical `lotChgAdj` / `lotChgEffect` เช่น `งวดงาน ก บจ. 7`
- Element 2 `Fuze (adj)` ในหน้า Issue Fire Order และ Fire Order SOP ต้องใช้ DDL 3 ตัวเลือกเดียวกับ Element 9: `QUICK` แสดง `ช.ไว`, `TIME` แสดง `ช.เวลา`, `VT` แสดง `ช.วีที`; legacy `MTSQ` normalize เป็น `TIME` และ `PROX` normalize เป็น `VT`
- Element 6 (`METHOD OF FIRE FOR EFFECT`) ให้ input เป็นตัวเลขจำนวนรอบยิงต่อปืน, draft ใหม่ default `1` และห้าม SOP ทับ; UI/display เติมหน่วย `ROUND(S)` ด้านหลังเอง. ยอดรวมระดับ Unit คำนวณแยกด้วยจำนวนปืนและห้ามนำยอดรวมนั้นไปเป็น Gun shot count
- Element 7 (`PROJECTILE IN EFFECT`) ต้องใช้ mapping กลาง: `HE` = `ระเบิด`/`รบ.`, `WP` = `ควันขาว`/`คข.`, `ICM` = `ระเบิดปรับปรุง`/`ICM`, `ILLUM` = `กระสุนส่องแสง`/`สส.`, `SMOKE` = `ควัน`/`ค.`, `RAP` = `ต่อระยะ`/`ต่อระยะ`
- Projectile DDL แสดงไทยเต็มพร้อม canonical เช่น `ระเบิด (HE)` แต่ payload และ computation state ต้องเก็บ canonical value เดิม; worksheet/command compact display ใช้ไทยย่อ
- Element 8 (`LOT/CHARGE IN EFFECT`) ใน Issue Fire Order ใช้ input `งวดงาน` รับ `ก/ข/ค` และ read-only input `ส่วนบรรจุ` ที่แสดง numeric CHG จาก computation; ส่วน SOP editor ยังใช้ DDL ตามเดิม
- Payload เดิมยังเก็บเป็น string `lotChgEffect` โดยรวมกลับเป็นรูปแบบ canonical ใหม่ เช่น `งวดงาน ก บจ. 4`
- Issue modal ใช้ charge จาก computation setup และอัปเดตตาม CHG ล่าสุด; ห้าม SOP หรือผู้ใช้เขียนทับค่า charge นี้
- Elements 6, 7, 8, และ 9 ห้ามรวมเป็นกลุ่มเดียวแบบ `6-9 Fire for Effect`
- Element 8 ใน SOP ต้องแยก DDL เช่นเดียวกัน และอยู่ใต้ line ของ Element 8 ไม่ปนกับ Element 7 หรือ 9
- Element 9 (`FUZE IN EFFECT`) ในหน้า Issue Fire Order และ Fire Order SOP ต้องเหลือ DDL 3 ตัวเลือกเท่านั้น: `QUICK` แสดง `ช.ไว`, `TIME` แสดง `ช.เวลา`, และ `VT` แสดง `ช.วีที`; legacy `MTSQ` normalize เป็น `TIME` และ `PROX` normalize เป็น `VT`
- Element 10 ต้องมีเลขพร้อมออก Fire Order: ถ้า CFF ขอด้วย target-number ให้ใช้เลขนั้น; ถ้าไม่ใช่ ให้ backend increment `scenario.missionCounter` แบบ atomic ใน transaction เดียวกับ issue และใช้ค่า pre-increment. ก่อน commit UI แสดง `กำหนดเมื่อยืนยัน` แทนเลขคาดการณ์; หลัง commit แสดง success modal เลขจริงก่อนทำ flow ถัดไป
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
- `MissionFiringPointSetup` เก็บ setup ต่อ `missionId + firingUnitId + firingPointId`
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
- ขยาย Mass Fire ที่มีแล้วไปสู่ per-battery TTF และ multi-battery target distribution ขั้นสูง
- ทำ Excalibur/precision munition workflow และ 10-digit MGRS parser

## Operating Rules

- ก่อนแก้ Fire Order หรือ Fire Mission Processing ต้องตรวจ Ch.5, Ch.9, และ Five Requirements จาก Ch.1
- Fire Order ที่ออกแล้วต้องใช้ issue snapshot เป็น source-of-truth; ห้ามให้ worksheet/detail recompute แล้วขัดกับคำสั่งยิงเดิม
- ถ้างานเกี่ยวกับ ammo count หรือ firing sheet ให้ตรวจ `Ammocount.md` และ `firingsheet.md`
- ถ้างานเกี่ยวกับ safety, danger close, safety corridor, หรือ safety diagram ให้ตรวจ `SafetyRule.md`
- ถ้างานเกี่ยวกับ rounding ให้ใช้ `ROUNDING_RULE.md` และห้ามใช้ half-up rounding โดยไม่ตั้งใจ
- ทุกการแก้เอกสาร doctrine/wiki ต้องบันทึกใน `TC/wiki/log.md`

## Destination FDC — Firing Unit Gate

- การ issue Fire Order ใหม่ต้องมี Firing Unit ที่อยู่ใน operational scope ของ Destination FDC: direct assignment ของสถานีนั้นหรือของ Lower Level station ใดใน subtree. Backend ต้องตรวจแม้ payload แบบ legacy ไม่มี Firing Point.
- ถ้า Destination FDC ไม่มี mapping, ไม่มี Destination FDC หรือ Unit อยู่นอก scope ให้ block issue โดยไม่เปลี่ยน CFF/alert state.
- Fire Order ที่ออกแล้ว freeze Unit/FP ใน issued setup/snapshot ตามเดิม; การแก้หรือลบ mapping ภายหลังห้ามลบหรือ rewrite Fire Order, Firing Sheet และ Record of Fire เดิม.

## DUAL Mass Fire — System Contract

> ส่วนนี้เป็น implementation contract ของระบบ ไม่ใช่การเพิ่ม doctrine ใหม่; หลัก Fire Order ยังยึด Ch.5/Ch.9 และ Five Requirements ตามรายการอ้างอิงด้านบน

- Higher FDC ที่มี Lower Level ต้องกำหนด `นามหน่วยยิง`; ค่านี้เป็น Unit To Fire กลางของคำสั่ง Mass Fire และห้ามรับค่าจาก client แทนข้อมูลสถานี canonical.
- DUAL ออกคำสั่งพร้อมกันได้เมื่อ LEFT/RIGHT เป็น CONTROL, เลือก Mission/Target เดียวกัน, Unit และ FP ต่างกัน, ทั้งสอง Unit อยู่ใน Lower Level subtree ของ Higher FDC เดียวกัน และมี CHG ใน issue snapshot ครบ.
- ผู้ใช้ต้องยืนยัน Common Survey / Common Azimuth ก่อน issue. Backend ต้องตรวจ FP grid, altitude และ AOL อีกครั้ง แล้ว commit Fire Order สองชุด, Gun commands, alerts และ Firing Sheets สามแผ่นใน transaction เดียว.
- ถ้า Mission เป็น `ADJUST FIRE`, Element 2 ต้องเป็น DDL รวมของ active Gun User assignments จาก LEFT และ RIGHT และเลือกได้เพียง 1 กระบอกต่อ Mass Fire group. Backend ต้อง revalidate exact `Unit + FP + gunNumber + active approved Gun User`, เก็บ canonical `massFire.adjustingContext` และใส่ `adjustingElement` เฉพาะ member ที่ถูกเลือก; member อีกหน่วยคงอยู่ใน group แต่ยังไม่เป็นผู้ยิงช่วงปรับการยิง.
- Adjusting Element ที่เลือกเป็น authority เดียวตลอดช่วงปรับการยิงจนมี correction Record `ยิงหาผล`; หลังจากนั้น firing scope เปลี่ยนเป็นทุกกระบอกของทั้งสอง member. ข้อมูล legacy ที่ไม่มี `massFire.adjustingContext` คงพฤติกรรมเดิมเพื่อไม่ rewrite Fire Order ที่ออกไปแล้ว.
- ลำดับสมาชิก canonical คือ LEFT แล้ว RIGHT. การยกเลิกต้องยกเลิกทั้ง group และต้องปฏิเสธเมื่อมี Record of Fire ของสมาชิกใดแล้ว; ห้ามลบ Fire Order เพียงฝั่งเดียว.
- Higher Firing Sheet ต้องรวม frozen computation evidence ของสมาชิกทั้งสองหน่วยโดยคง cumulative ammo แยกต่อ Unit; ห้ามซ่อนหลักฐานที่มีอยู่ใน member snapshot และห้ามเติมค่าที่ snapshot ไม่มี. ถ้าเป็น DUAL Special Correction ให้ backend freeze snapshot เต็มจาก applied database pair, member sheet เรียงหลักฐานรายปืนติดกัน และ Higher คั่น exactly 1 blank row ระหว่างสอง Unit.

## Exact-context Issue Contract (2026-11-26)

- Normal Fire Order ห้าม issue โดยมีเพียง Mission หรือ FP; request, computation snapshot และ resolved setup ต้องระบุ exact `missionId + firingUnitId + firingPointId` ตรงกัน และ Unit/FP ต้องอยู่ใน Scenario เดียวกัน.
- Backend เป็นผู้สร้าง canonical Firing Sheet identity (`NORMAL`, `SPECIAL`, `MASS_MEMBER`, `MASS_HIGHER`) ใน transaction เดียวกับ issued setup และ Gun commands. Client อาจเติม presentation cells ภายหลัง แต่ห้ามเปลี่ยน Unit/FP/kind/context key ที่ server freeze แล้ว.
- Command แต่ละกระบอกต้องมี Initial Fire Order evidence สำหรับ shot 1 จาก issued snapshot; ถ้า DF/QE/shot span/context บังคับขาด ให้ rollback Fire Order. การ re-issue ต้องสร้าง identity/revision ของ exact context เดิมโดยไม่ยืม sheet หรือ draft จาก Unit อื่น.
- ผู้สั่งต้องมี authority จาก Owner FDC หรือ ancestor ที่ครอบ descendant นั้น; alert WATCH และ Destination FDC ไม่ใช่ authorization source.

## Reissued Fire Order Execution Contract (2026-11-27)

- Canonical setup context ยังคงเป็น `Mission/Target + Firing Unit + Firing Point` แต่ภายใน context เดียวกันมี Fire Order execution ได้หลายครั้ง โดยใช้ persisted `FireOrderExecution` และลำดับ local `#1`, `#2`, ...; `#N` ไม่ใช่ presentation-only label.
- Issue ครั้งแรกเป็น `#1`. ปุ่มออกคำสั่งยิงใหม่สร้าง `#N+1` ได้เมื่อ execution ก่อนหน้าจบภารกิจแล้วเท่านั้น และใช้เฉพาะ Normal Fire Order; Mass Fire ใช้ group lifecycle เดิม.
- Fire Order snapshot, Firing Sheet, MissionRound, GunlineCommand, evidence dispatch, READY/HOLD/FIRE, ammo count, alert และ EOM ต้องผูก `executionId` เดียวกัน. ห้ามอ่าน เขียน นับ หรือ fallback ข้าม execution แม้ Mission, Unit และ FP ซ้ำกันทั้งหมด.
- Gunline sidebar และ Firing Sheet header ต้องเลือก persisted execution record จริง. การเปลี่ยน `#N` ต้องเปลี่ยน command/sheet/evidence/status/history context ไม่ใช่เปลี่ยนเฉพาะข้อความ.
- แสดงหมายเลขเป็น `AA1054 #1`, `AA1054 #2` โดย `#N` ใช้ข้อความสีตัด ไม่มี badge หรือกรอบล้อม. DUAL MIRROR เป็น read-only และห้ามแสดง action ออกคำสั่งยิงใหม่.
