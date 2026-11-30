---
tags: [agentic, mirror, dtg]
---

# DTG Rule — Date Time Group (Mirror)

> **Root source-of-truth:** `DTG.md` — page นี้ mirror + cross-link

DTG (Date Time Group) ในโปรแกรม FDC ใช้รูปแบบเดียวทั้ง project: **`DDTTTTMMYY`**

## Section I: Formation

| Segment | Meaning | Example |
|---|---|---|
| `DD` | Day of month, 2 digits | `13` |
| `TTTT` | 24-hour `HHMM`, 4 digits | `1400` |
| `MM` | Month, 2 digits | `05` |
| `YY` | Buddhist Era year, last 2 digits | `69` |

```text
13 พ.ค. 2569 เวลา 1400  =  1314000569
```

## Section II: Display Color Segmentation

เมื่อ UI ไม่ใช่ native `<option>` และแยกสีได้:

- `DD` = สีขาวนวล `#FFD400`
- `TTTT` = neon yellow `#FFD400`
- `MMYY` = สีขาวนวล `#FFD400`
- ตัวเลขวางติดกัน ไม่มีช่องว่างระหว่าง segment
- native `<option>` แสดง string เดียวไม่มี prefix: `1314000569`

```js
dtgParts = { day:"13", time:"1400", month:"05", year:"69", tail:"0569", value:"1314000569" }
```

## Section III: Conversion

- source `Date`/ISO → `DD`/`TTTT`/`MM` local, `YY = (Gregorian + 543) last 2 digits`
- legacy numeric `DDTTTTMMYY` len 10 → ใช้ตรง; ปี 4 หลัก → แปลง BE last 2; มีแค่ day/time + reference date → ใช้ month/year จาก reference

## Program Rule

- DTG ทุกจุดใน UI/program ใช้ formation นี้เท่านั้น แต่ display ไม่ต้องใส่คำว่า `DTG`
- การประกาศวันที่/เวลาใน UI ถือเป็น DTG ใช้ formatter + color segmentation เดียวกัน
- ชื่อ saved correction/worksheet: DTG = เวลาที่ record ถูกบันทึก (`savedAt`) ไม่ใช่ DTG ของ raw MET message; ไม่มี `savedAt` → fallback source time อื่น
- `correctionIdentity` ยังเก็บ UCARET/source metadata ตาม Ch.10

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[shared/target-number|Target Number (DTG แยกภารกิจ)]]
- [[../TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label]]
- [[../TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
