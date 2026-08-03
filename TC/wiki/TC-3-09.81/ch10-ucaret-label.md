# Ch.10 — UCARET Label Construction

หน้านี้นิยามกฎการสร้าง **UCARET label** ที่โปรแกรม FDC ใช้แสดงใน dropdown ตัวแก้ (Registration Correction และ Met Correction) เพื่อให้ FDC สามารถระบุ firing condition ของ correction set ได้ทันทีโดยไม่ต้องเปิด record

> **ที่มา**: UCARET เป็น mnemonic จาก TC 3-09.81 สำหรับ GFT setting — Unit / Charge / Ammunition / Range / Elevation / Time. โปรแกรม FDC ใช้รูปแบบย่อของ UCARET (ตัด A ออก) เป็น display label ใน UI.

---

## Section I: UCARET Mnemonic — Field Mapping

| ตำแหน่ง | ย่อมาจาก | ค่าที่ใช้ | Data Field |
|---------|----------|-----------|-----------|
| **U** | Unit | ชื่อ firing unit ที่ทำ registration | `firingUnit.unitName` |
| **C** | Charge | หมายเลข charge ที่ใช้ยิง | ถอด prefix "CHG" ออกก่อน → ประกอบเป็น `CHG N` |
| **A** | Ammunition | lot ยิง | ไม่แสดงใน short label — ใช้ใน GFT full format เท่านั้น |
| **R** | Range | **CHT RG = `dhd.range`** (ซ้ายของ Lazy Z) | `lazyZSnapshot.diagramData.dhd.range` |
| **E** | Elevation | ADJ ELEV = `dhd.el` | `lazyZSnapshot.diagramData.dhd.el` |
| **T** | Time | ADJ TI = `dhd.ti` | `lazyZSnapshot.diagramData.dhd.ti` |

**ตัวอย่าง label:**
```
ร้อย.ป.472 CHG 3 RG 9680 EL 293 TI 27.1
```

---

## Section II: R — ใช้ CHT RG ไม่ใช่ RG @ ELEV

กฎที่สำคัญที่สุดของ UCARET label: **R = CHT RG (ซ้ายของ Lazy Z)** เสมอ.

```text
Lazy Z Diagram Layout:

          [RG @ ELEV]          ← TOP  = lazyZ.rangeAtAdjEl   ← ห้ามใช้เป็น R
[CHT RG]  [ADJ ELEV]  [ADJ TI] ← LEFT/CENTER/RIGHT
          (bottom row)
```

| ตำแหน่ง Lazy Z | ฟิลด์ | ใช้เป็น UCARET |
|----------------|-------|----------------|
| บน (Top) | `lazyZ.rangeAtAdjEl` = RG @ ELEV | ❌ ห้ามใช้ |
| ซ้าย (Left) | `dhd.range` = CHT RG | ✅ ใช้เป็น R |
| กลาง (Center) | `dhd.el` = ADJ ELEV | ✅ ใช้เป็น E |
| ขวา (Right) | `dhd.ti` = ADJ TI | ✅ ใช้เป็น T |

ความแตกต่าง: RG @ ELEV คือ range ที่อ่านจาก Table F ที่ DHD elevation — ใช้คำนวณ RK แต่ไม่ใช่ range ที่ GFT ถูก set. CHT RG คือ range จริงที่ยิงและ set GFT.

---

## Section III: CHG Deduplication Rule

`charge` field ที่มาจาก `selectedTable.charge`, `metVeCharge`, หรือ `firingConditions.charge` อาจมี prefix "CHG" ติดมาแล้ว. ต้องถอดออกก่อนประกอบ label:

```js
const _metCharge = _metChargeRaw?.replace(/^CHG\s*/i, '');
const chargeToken = _metCharge ? `CHG ${_metCharge}` : null;
```

| Input | ผลลัพธ์ที่ถูก | ผลลัพธ์ที่ผิด |
|-------|--------------|--------------|
| `"CHG 3"` | `"CHG 3"` ✓ | `"CHG CHG 3"` ✗ |
| `"3"` | `"CHG 3"` ✓ | `"3"` ✗ |
| `"CHG4"` | `"CHG 4"` ✓ | `"CHG CHG4"` ✗ |

---

## Section IV: Data Source Priority

### Registration Correction

```text
Unit = firingUnit.unitName
CHG  = selectedTable.charge  (strip "CHG" prefix)
R    = precisionDiagramData.dhd.range  → expressRange10m() → round to 10 m
E    = precisionDiagramData.dhd.el     → Math.round()
T    = precisionDiagramData.dhd.ti     → toFixed(1)
```

### Met Correction (Subsequent / MetVE Mode)

```text
Primary source:
  R = totalCorrections.lazyZSnapshot.diagramData.dhd.range
  E = totalCorrections.lazyZSnapshot.diagramData.dhd.el
  T = totalCorrections.lazyZSnapshot.diagramData.dhd.ti

Fallback (ถ้า lazyZSnapshot ไม่มี):
  R → round(chartRange + step9.totalRangeCorr, 10)
  E → nextResult.adjElevation → nextResult.result.elevation
  T → nextResult.adjFs → nextResult.result.fuzeSetting
```

### CHG Source Fallback Chain (Subsequent Mode)

Subsequent met correction ไม่มี `metVeCharge` ตรงๆ — ต้องดึง CHG จากต้นทาง:

```text
nextMeta.metVeCharge
  || nextMeta.firingConditions?.charge
  || nextMeta.regCorr?.charge
  || nextMeta.regCorr?.data?.firingConditions?.charge
  || nextMeta.sourceConcurrentRecord?.charge
```

ถ้าหาไม่ได้จาก chain ข้างบนทั้งหมด → ไม่แสดง CHG token (filter(Boolean) จะตัดออก).

---

## Section V: Format Rule

```text
[UnitName] CHG [N] RG [NNNN] EL [NNN] TI [NN.N]
```

**Rounding:**

| Field | Method |
|-------|--------|
| RG | `expressRange10m(range)` → nearest 10 m (e.g. 9680, 2240) |
| EL | `Math.round(el)` → nearest 1 mil |
| TI | `Number(ti).toFixed(1)` → 1 decimal |

**Assembly:**
```js
[unitName, chargeToken, rgToken, elToken, tiToken]
  .filter(Boolean)
  .join(' ')
```

ถ้า field ใด null → ไม่แสดง field นั้น. label ที่สั้นลงยังคงใช้ได้ (เช่น ไม่มี TI ถ้ายิง PD fuze).

---

## Section VI: Implementation Notes

- label ถูกสร้างที่ **save time** (ใน `buildMetRecord()` และ registration save handler) — ไม่ใช่ display time
- ใน Met Correction, ปุ่ม `Compute` ของ `Concurrent Met`, `Met + VE`, และ `Subsequent Met` ทำงานเป็น compute + save record สำหรับ record ใหม่ โดยรอค่า worksheet output (`POS CORR` หรือ `TOTAL CORR`) ก่อนสร้าง `correctionIdentity`
- สำหรับ `Concurrent Met`, UCARET `RG/EL/TI` ต้องอ้างอิง DHD ของ source Registration (`regCorr.data.dhd`) ไม่ใช่ corrected entry range/elevation ที่เกิดจากการคำนวณ MET
- สำหรับ `Concurrent Met Worksheet` ใน UI ให้แสดงชื่อ record แบบ operational short name:

```text
CONC #x  [Fire Unit] / CHG [N]  [DDTTTTMMYY]
```

โดย `#x` คือเลขลำดับ concurrent record ในรายการ, `Fire Unit` ใช้ `firingUnit.unitName`, `CHG` ใช้กฎ CHG deduplication เดียวกับ UCARET, และวันที่/เวลาใช้เวลา record ถูกบันทึก (`savedAt`) ตาม [[../../DTG|DTG Rule]] รูป `DDTTTTMMYY` เช่น `1314000569`. UI ที่ไม่ใช่ native `<option>` ให้แยกสี `CONC #x`, `Fire Unit / CHG`, และวันที่/เวลาแบบตัวเลขติดกัน 3 ช่วง `DD` สีขาว / `TTTT` สีตัดพื้นหลัง / `MMYY` สีขาว โดยไม่ต้องมี prefix `DTG`.
- โปรแกรมเก็บ UCARET label เป็น `correctionIdentity.displayName` พร้อม snapshot ของ formation/source:

```js
correctionIdentity: {
  displayName,
  sourceType,
  formation: {
    firingUnitId,
    unitName,
    weaponType,
    charge,
    curve,
    projectile,
    fuze
  },
  source: {
    missionId,
    targetNumber,
    metMessageId,
    registrationCorrectionId,
    savedAt
  },
  ucaret: {
    unit,
    charge,
    range,
    elevation,
    time
  }
}
```

- `formation.unitName` และ `ucaret.unit` ใช้ **ชื่อหน่วยจาก `firingUnit.unitName` เท่านั้น** เช่น `ร้อย.ป.472`; ไม่ใช้ `callSign` เช่น `Bravo` ใน UCARET display name หรือ metadata display
- ถ้า `unitName` ไม่มีจริง โปรแกรมอาจ fallback เป็น `shortName` หรือ `callSign` เพื่อไม่ให้ record เก่าหรือข้อมูลไม่ครบแสดงว่าง แต่ record ใหม่ควรบันทึกจาก `unitName`
- legacy label ยังเก็บไว้ใน `computeMeta.gftLabel` (Met) และ `data.registration.gftLabel` (Registration) เพื่อ fallback กับ record เก่า
- Dropdown ใช้ helper กลาง `getCorrectionDisplayName()` โดย priority:

```text
correctionIdentity.displayName
→ data.correctionIdentity.displayName
→ computeMeta.correctionIdentity.displayName
→ data.registration.gftLabel
→ computeMeta.gftLabel
→ legacy fallback
```

---

## ดูเพิ่มเติม / See Also

- [[ch10-registration|Ch.10 Registration (SHD/DHD, Lazy Z, GFT Setting)]]
- [[ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK/DK)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (GFT, Table F)]]
