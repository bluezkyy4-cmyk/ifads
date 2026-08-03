# firetableimport.md - Fire Table Import Rule Hub

## Purpose
เอกสารนี้เป็น rule hub สำหรับการ rename CSV, import firing tables เข้า database, parser mapping, และ UI filter ของ `FiringTable`

อ่านไฟล์นี้ก่อนทุกครั้งเมื่อแตะ `Firing Table/M56_CSV/`, `backend/prisma/seed.js`, `/api/firing-tables`, `FiringTablePanel`, Primary Computation charge choices, หรือ logic ที่ทำให้ข้อมูล Table A-K เปลี่ยน

## Doctrine References
- `TC/wiki/TC-3-09.81/ch07-firing-tables.md`
  - Table A-K descriptions, Table G CSF columns, Table J fuze-setting correction columns
- `TC/wiki/TC-3-09.81/ch08-site.md`
  - Low-angle / high-angle site relation and `CAS = |angleSI| x CSF`
- `TC/wiki/TC-3-09.81/ch11-meteorological-techniques.md`
  - Met technique context for temperature, density, wind, and MV corrections
- `ROUNDING_RULE.md`
  - Use Round Half to Even for FDC-facing rounded outputs unless user explicitly directs otherwise

## Source of Truth
- CSV source lives in `Firing Table/M56_CSV/`
- `M56.mdb` may be used only to audit/export source gaps or confirm missing data
- `TC/raw/` remains read-only and is not the import target
- Database import is owned by `backend/prisma/seed.js`; avoid hand-entering DB table JSON
- Every import rule/data correction must be logged in `TC/wiki/log.md`

## Filename Rules
- 105mm M1 charge tables must use canonical names:

```text
105mm_Charge{N}_TableA.csv
105mm_Charge{N}_TableB.csv
105mm_Charge{N}_TableE.csv
105mm_Charge{N}_TableF.csv
105mm_Charge{N}_TableG.csv
105mm_Charge{N}_TableH.csv
105mm_Charge{N}_TableI.csv
105mm_Charge{N}_TableJ.csv
105mm_Charge{N}_TableK.csv
```

- `Charge3P` / `Charge4P` keep the `P` suffix in the charge token
- Legacy `TableTE`, `TableTH`, `TableTI`, and `TableTJ` filenames are invalid; rename to `TableE`, `TableH`, `TableI`, and `TableJ`
- Underscore metadata/support files such as `_Book.csv`, `_Charge.csv`, `_SmokeSpeedOfFire.csv`, and `_TableAttack.csv` are not firing-table charge CSVs and must not be renamed as charge tables
- ILLUM M314A3 source files use:

```text
105mm_ILLUM_M314A3_Charge{N}_TableA.csv
```

## Import Scope
- M1 supported charges: `CHG 1`, `CHG 2`, `CHG 3`, `CHG 3P`, `CHG 4`, `CHG 4P`, `CHG 5`, `CHG 6`, `CHG 7`
- Import all parser-supported M1 table types present in CSV: `A`, `B`, `E`, `F`, `G`, `H`, `I`, `J`, `K`
- ILLUM M314A3 imports under `weaponType = 105mm ILLUM M314A3`, `tableType = A`
- ILLUM data must remain out of normal Primary Computation charge choices unless Table F/G support is later added for that weapon type
- Source-empty tables are allowed when source is confirmed empty. `105mm_Charge3_TableG.csv` remains source-empty if CSV and `M56.mdb` have no usable firing rows

## Parser Rules
- Seed import must be filename-driven. Do not hard-code only selected charges such as CHG 1/4/6/7
- Upsert key is `weaponType + charge + tableType`
- Preserve canonical source fields and parser names used by computation code:
  - Table F primary firing data
  - Table G supplementary / CSF data
  - Table E/H/I/J correction tables
  - Table A line-number/QE ranges for normal M1 charges
  - Table B static 16-row met-line height trajectory base table
  - Table K charge-specific height trajectory base tables
- CHG 7 reverse-CSF correction in Table G low-angle rows must be preserved as 3-decimal strings in DB JSON when the source CSV carries 3-decimal values

## Table B Rule
- Table B source files are `105mm_Charge{N}_TableB.csv` for M1 charges `1`, `2`, `3`, `3P`, `4`, `4P`, `5`, `6`, and `7`
- Table B is a static 16-row met-line height trajectory base table with fields:

```text
MET_LINE,HEIGHT_TRAJECTORY_BASE_M
```

- Parser stores `MET_LINE` as `met_line` string preserving two-digit source format, and `HEIGHT_TRAJECTORY_BASE_M` as numeric `height_trajectory_base_m`
- Do not create ILLUM Table B unless ILLUM source/support rules are explicitly expanded

## Table K Rule
- Table K source files exist for all supported M1 charges: `1`, `2`, `3`, `3P`, `4`, `4P`, `5`, `6`, and `7`
- Table K uses source fields:

```text
CHT RG,HEIGHT_TRAJECTORY_BASE_M,Curve
```

- Parser stores `CHT RG` as numeric `cht_rg`, `HEIGHT_TRAJECTORY_BASE_M` as numeric `height_trajectory_base_m`, and explicit `Curve` as numeric `curve`
- `curve = 0` means low angle; `curve = 1` means high angle. Do not infer Table K curve from row order when the source carries an explicit `Curve` column

## Table G Curve Rule
- `curve = 0` means `มุมยิงเล็ก`
- `curve = 1` means `มุมยิงใหญ่`
- If source CSV Curve is wrong or missing for Table G high-angle rows, infer high angle from the high-angle branch and elevation. Rows at or above 800 mils are high-angle rows and must persist as `curve: 1`
- Low-angle rows persist as `curve: 0`
- UI must display:

```text
0 = มุมยิงเล็ก
1 = มุมยิงใหญ่
```

## Table J Column Correction
- Table J CSV columns 6-7 are fuze-setting corrections for air density decrease/increase
- Table J CSV columns 8-9 are fuze-setting corrections for air temperature decrease/increase
- Table J source order is authoritative: `FS, MV DEC, MV INC, HW, TW, DEN DEC, DEN INC, TEMP DEC, TEMP INC, WT DEC, WT INC`
- Correction is header-only; do not swap value columns
- Parser must map columns by source position:
  - `fs_dens_dec` / `fs_dens_inc` receive columns 6-7
  - `fs_temp_dec` / `fs_temp_inc` receive columns 8-9
- Any display/export/debug table must show DEN before TEMP for Table J.
- Downstream computation/UI must use stored field meaning directly; no additional Air Temp/Air Density repair layer

## UI Guard
- Firing Table viewer may show every imported group, including ILLUM
- Primary Computation charge choices must include only firing-table groups with usable Table F and usable Table G rows
- When duplicate charge names may appear across weapon types, display choices with weapon type context while preserving canonical `weaponType` and `charge` payload values

## Change Discipline
- Update this root file and `TC/wiki/Agentic/firetableimport.md` together when import behavior changes
- Update `TC/wiki/index.md` when adding or moving the mirror page
- Log every firing-table source/import correction in `TC/wiki/log.md`
