# DTG — Date Time Group Rule

## Section I: Program Formation

ในโปรแกรม FDC, **DTG (Date Time Group)** ใช้รูปแบบเดียวทั้ง project:

```text
DDTTTTMMYY
```

โดย:

| Segment | Meaning | Example |
|---------|---------|---------|
| `DD` | Day of month, 2 digits | `13` |
| `TTTT` | 24-hour time `HHMM`, 4 digits | `1400` |
| `MM` | Month, 2 digits | `05` |
| `YY` | Buddhist Era year, last 2 digits | `69` |

ตัวอย่าง:

```text
13 พ.ค. 2569 เวลา 1400
= 1314000569
```

---

## Section II: Display Color Segmentation

เมื่อ UI ไม่ใช่ native `<option>` และสามารถแยกสีได้ ให้แยกสีตาม segment เพื่ออ่านเร็ว:

```text
DDTTTTMMYY
```

ตัวเลขต้องวางติดกัน ไม่มีช่องว่างระหว่าง segment:

```text
07(สี1)1503(สี2)0569(สี3)
```

Program color rule:

- `DD` = สีขาวนวล `#FFD400`
- `TTTT` = สี neon yellow `#FFD400`
- `MMYY` = สีขาวนวล `#FFD400`

โปรแกรมควร render เป็น segment แยก 3 ช่วง:

```js
dtgParts = {
  day: "13",
  time: "1400",
  month: "05",
  year: "69",
  tail: "0569",
  value: "1314000569"
}
```

Native dropdown `<option>` ให้แสดงเป็น string เดียว และไม่ต้องมี prefix:

```text
1314000569
```

---

## Section III: Conversion Rule

เมื่อ source เป็น JavaScript `Date` หรือ ISO timestamp:

```text
DD   = local day of month
TTTT = local hour/minute in 24-hour time
MM   = local month number
YY   = (Gregorian year + 543) last 2 digits
```

เมื่อ source เป็น legacy numeric string:

- `DDTTTTMMYY` length 10 → ใช้ตรง
- legacy value ที่มีปี 4 หลัก → แปลงปีเป็น Buddhist Era last 2 digits
- ถ้ามีแค่ day/time และมี reference date → ใช้ month/year จาก reference date

---

## Program Rule

- DTG ใน UI/program context ทุกจุดต้องใช้ formation นี้เท่านั้น แต่ display ไม่ต้องใส่คำว่า `DTG`
- การประกาศวันที่/เวลาใน UI ให้ถือเป็น DTG และใช้ formatter + color segmentation เดียวกันนี้ทุกจุดที่ render แยกสีได้
- สำหรับชื่อ saved correction/worksheet, DTG หมายถึงเวลาที่ record ถูกบันทึก (`savedAt`) ไม่ใช่ DTG ของ raw MET message; ถ้าไม่มี `savedAt` จึง fallback ไป source time อื่น
- `correctionIdentity` ยังเก็บ UCARET/source metadata ตาม `TC/wiki/TC-3-09.81/ch10-ucaret-label.md`

---

## See Also

- `TC/wiki/TC-3-09.81/ch10-ucaret-label.md`
- `TC/wiki/TC-3-09.81/ch18-special-correction.md`
- `TC/wiki/TC-3-09.81/ch09-fire-mission-processing.md`
