# Ch.10 — Registration K Factors (RK / TK / DK)

## Section I: Purpose

หน้านี้นิยาม **RK** และ **TK** เป็นตัวชี้วัดเชิงอัตราส่วนสำหรับโปรแกรม FDC เพื่ออ่านผลของ registration แบบย่อจากข้อมูล **SHD / DHD / Lazy Z** ใน [[ch10-registration|Ch.10 Registration]].

> หมายเหตุ: TC 3-09.81 กล่าวถึง GFT setting, Range K line, Fuze K line, SHD/DHD และ Lazy Z. ชื่อย่อ **RK / TK** ในหน้านี้เป็น terminology ของโปรแกรม FDC เพื่อทำให้การแสดงผลและการ audit สูตรสั้นลง ไม่ใช่คำย่อ doctrine ตรงจาก TC.

---

## Section II: Source Theory

### SHD / DHD

- **SHD (Should Hit Data)** = firing data ที่ควรถูกเป้าหมายภายใต้ standard conditions
- **DHD (Did Hit Data)** = firing data จริงที่ทำให้กระสุนไปถึง registration point ภายใต้ actual/nonstandard conditions
- **Lazy Z** ใช้เปรียบเทียบข้อมูลรอบ adjusted elevation เพื่อหา total corrections:

```text
RG @ DHD ELEV = range corresponding to DHD elevation on GFT/Table F
TOT RG CORR   = (RG @ DHD ELEV) − (SHD RG)

TI @ DHD ELEV = time/fuze setting corresponding to DHD elevation
TOT TI CORR   = (DHD TI) − (TI @ DHD ELEV)
```

### GFT Setting Link

ใน GFT setting construction แนวคิด **Range K line** และ **Fuze K line** ใช้แทนความสัมพันธ์ที่ถูกปรับหลัง registration. โปรแกรมจึงแสดง RK/TK เป็น ratio เพื่อให้เห็นว่า DHD เบี่ยงจาก SHD/standard table มากน้อยแค่ไหน.

---

## Section III: RK — Range K Ratio

**RK** คืออัตราส่วนระหว่าง range ที่อ่านจาก elevation ของ DHD กับ range ฝั่งซ้ายใน Lazy Z ที่ถูกปรับแล้วจาก worksheet.

```text
RK = (RG_at_DHD_ELEV) / (DHD_RG)
```

### Precision Registration Worksheet Exception

ถ้าคำนวณจาก worksheet ของ **Precision Registration / Lazy Z** ให้ใช้เลขช่องใน worksheet เป็นหลัก:

```text
RK = Lazy Z ช่อง 2 / Lazy Z ช่อง 4
```

Mapping ในโปรแกรม:

| Lazy Z ช่อง | ความหมาย |
|-------------|----------|
| 2 | `RG @ DHD ELEV` — range ที่อ่านจาก DHD elevation บน Table F/GFT |
| 4 | `DHD RG / corrected chart range` — range ที่ถูกปรับจาก correction ทางระยะใน worksheet |

ดังนั้นใน worksheet:

```text
RK = (RG @ DHD ELEV) / (DHD RG)
```

เมื่อมี correction ทางระยะจาก ป.คลาด ศก.ร้อย ห้ามใช้ `CHT RG` เดิมเป็น denominator ของ RK ใน worksheet เพราะ range ด้านซ้ายของ Lazy Z เปลี่ยนแล้ว. ให้ยึดค่าช่อง 4 ที่แสดงจริงใน worksheet เป็น denominator เสมอ.

การตีความ:

| ค่า RK | ความหมาย |
|--------|----------|
| `RK = 1.000` | range จาก DHD elevation เท่ากับ DHD RG / corrected chart range |
| `RK > 1.000` | range ที่สัมพันธ์กับ DHD elevation ยาวกว่า corrected chart range |
| `RK < 1.000` | range ที่สัมพันธ์กับ DHD elevation สั้นกว่า corrected chart range |

ตัวอย่าง:

```text
DHD_RG = 2620
RG_at_DHD_ELEV = 2480

RK = 2480 / 2620 = 0.947
```

---

## Section IV: TK — Time K Ratio

**TK** คืออัตราส่วนระหว่าง time/fuze setting ที่ยิงได้จริงใน DHD กับ time/fuze setting ที่อ่านจาก DHD elevation.

```text
TK = (DHD_TI) / (TI_at_DHD_ELEV)
```

การตีความ:

| ค่า TK | ความหมาย |
|--------|----------|
| `TK = 1.000` | DHD TI เท่ากับ TI จาก table ที่ DHD elevation |
| `TK > 1.000` | DHD TI มากกว่า standard TI ที่ DHD elevation |
| `TK < 1.000` | DHD TI น้อยกว่า standard TI ที่ DHD elevation |

ตัวอย่าง:

```text
DHD_TI = 13.2
TI_at_DHD_ELEV = 11.9

TK = 13.2 / 11.9 = 1.109
```

---

## Section V: DK — Deflection K

**DK** คือค่าตัวแก้มุมทิศ (deflection correction in mils) จาก registration ที่ใช้ปรับมุมทิศที่ยิงจริง.

```text
DK = GFT DF CORR
   = Total DF correction − Drift ที่ DHD ELEV
```

> TC 3-09.81: cell 122 ใน DA 4200 Sheet — `GFT DF CORR = Total DF − Drift(Table F @ DHD ELEV)`.

### Convention

```text
DK_mils = +magnitude  เมื่อ label = "L" / "LEFT" / "ซ้าย"  (correction ไปซ้าย = เพิ่ม DEFL)
DK_mils = −magnitude  เมื่อ label = "R" / "RIGHT" / "ขวา" (correction ไปขวา = ลด DEFL)
```

ตัวอย่าง:
```text
GFT DF CORR = "R 41.4"  →  DK_mils = −41.4
GFT DF CORR = "L 12"    →  DK_mils = +12.0
GFT DF CORR = "ขวา 5"   →  DK_mils = −5.0
```

### การใช้ใน Computation

```text
ADJ DEFL = CHT DF + Drift(Table F @ ADJ RG) + DK_mils
```

> สำคัญ: Drift ที่บวกต้องเป็น drift ที่ **ADJ RG** (= CHT RG × RK) ไม่ใช่ drift ที่ CHT RG.

ตัวอย่าง:
```text
CHT DF  = 4280
DRIFT   = +6   (Table F @ ADJ RG)
DK      = −41  (GFT DF CORR "R 41.4")

ADJ DEFL = 4280 + 6 + (−41) = 4245
```

### Software Parsing Rule

`lrText()` ใน DA 4200 Sheet ส่งออก label รูปแบบอังกฤษ ("R 41.4", "L 12"). `parseLateralCorrectionThai()` ต้องรับทั้ง Thai และ English:

| Format | ตัวอย่าง | รองรับ? |
|--------|----------|---------|
| Thai | "ซ้าย 12", "ขวา 41.4" | ✅ |
| English | "L 12", "R 41.4", "LEFT 12", "RIGHT 41.4" | ✅ |
| Dash | "—" | ❌ → null (ไม่ apply DK) |

ถ้า `parseLateralCorrectionThai()` รับเฉพาะ Thai → DK_mils = null → DEFL ผิด (ขาด DK ไป).

---

## Section VI: Rounding and Guardrails

```text
RK display = nearest 0.001
TK display = nearest 0.001
```

- ถ้า denominator เป็น `0`, `null`, หรือไม่มี table reading ให้แสดง `—`
- RK/TK เป็น **dimensionless ratio**
- RK/TK ไม่แทนที่ total corrections ใน Lazy Z; เป็น summary ratio สำหรับอ่านเร็วและตรวจความสัมพันธ์ของ data
- การคำนวณ correction ที่ใช้ยิงต่อยังต้องอ้างอิง total range, fuze, และ deflection corrections ตาม [[ch10-registration|Ch.10 Registration]]

---

## ความสัมพันธ์กับโปรแกรม FDC

- Precision Registration modal สามารถแสดง RK/TK ถัดจาก Lazy Z เพื่อให้เห็น distortion ratio จาก SHD → DHD
- RK ใช้ `RG @ DHD ELEV` และ `DHD RG / corrected chart range` จาก Lazy Z worksheet
- ใน worksheet ของ Precision Registration ให้ถือเป็นข้อยกเว้นแบบช่อง: `RK = Lazy Z ช่อง 2 / Lazy Z ช่อง 4`
- TK ใช้ `DHD TI` และ `TI @ DHD ELEV`
- ปุ่ม `บันทึกตัวแก้` เก็บผล registration เป็น **Chart Global Correction** ระดับ scenario แต่ต้องผูก source mission, firing unit, weapon, charge, curve, projectile/fuze และ Lazy Z snapshot เพื่อ audit
- การเลือกใช้ตัวแก้ใน Computation เป็น **Manual Select**: ผู้ใช้เลือก correction set เองก่อนระบบจึงนำไปคำนวณ
- ลำดับการใช้ range correction:
```text
RG_base = CHT_RG + MVV_RG_CORR + WT_RG_CORR
ADJ_RG = RG_base × RK
```
- ลำดับการใช้ time/fuze correction:
```text
TI_table = Table F lookup at ADJ_RG
ADJ_TI  = TI_table × TK
```
- `Table Reading / Table F @ ADJ RG` ต้องแสดง `FS` เป็นค่า table ดิบจาก `ADJ_RG` ก่อนคูณ `TK`; ค่า `ADJ_TI` แสดงแยกใน Firing Data
- การใช้ deflection correction: ดู [[ch10-registration-k-factors#section-v-dk--deflection-k|Section V: DK]]
- ควรบันทึกค่า RK/TK เป็น derived display value ไม่ใช่ source-of-truth แทน Lazy Z corrections
- ถ้าเปลี่ยน worksheet input แล้ว Lazy Z live calculate ค่าใหม่ RK/TK ควร live calculate ตามด้วย

---

## ดูเพิ่มเติม / See Also

- [[ch10-registration|Ch.10 Registration (SHD/DHD, Lazy Z, GFT Setting)]]
- [[ch10-ucaret-label|Ch.10 UCARET Label Construction (CHG/RG/EL/TI format rules)]]
- [[ch07-firing-tables|Ch.7 Firing Tables (GFT, Table F, Fuze Setting)]]
- [[ch09-fire-mission-processing|Ch.9 Fire Mission Processing (FS, TI, adjustment procedures)]]
