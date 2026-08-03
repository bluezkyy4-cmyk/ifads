# Answer Key — ร้อย.ป.472 Shift From Known Point: ต.1 / ต.2

## Section I: Basis

Known Point:

| Known Point | E | N |
|---|---:|---:|
| KP-1 | 9200 | 9700 |

Gun evidence basis:

| Firing Unit | E | N | Base DF | AOL |
|---|---:|---:|---:|---:|
| ร้อย.ป.472 active FP: รด.1 | 9298 | 8663 | 4400 | 0000 |

หน่วย:
- พิกัด chart ใช้ `1 coordinate unit = 10 m`
- Shift values เป็น meters; แปลงเป็น coordinate units โดยหาร 10
- Target grid ปัดเป็น nearest coordinate unit
- `CHT RG` เป็น meters ปัดจาก chart distance เป็น nearest coordinate unit แล้วคูณ 10

Formula basis:

```text
Along = [sin(Direction), cos(Direction)]
Right = [cos(Direction), -sin(Direction)]

Target = KP
       + (RIGHT as + / LEFT as -) × (Lateral meters / 10) × Right
       + (ADD as + / DROP as -) × (Range shift meters / 10) × Along

Gun Az = azimuth from active FP รด.1 to target
CHT RG = range from active FP รด.1 to target
CHT DF = normalize(Base DF + AOL - Gun Az)
```

---

## Section II: ต.1 Answer Key

| Ex | Direction | L/R | Lateral (m) | ADD/DROP | Range Shift (m) | Target E | Target N | Check OT Dir | Check OT RG (m) | Gun Az | CHT RG (m) | CHT DF |
|---|---:|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ต.1-01 | 0000 | RIGHT | 200 | ADD | 300 | 9220 | 9730 | 0016 | 2520 | 6326 | 10700 | 4474 |
| ต.1-02 | 0100 | LEFT | 150 | ADD | 400 | 9189 | 9741 | 6296 | 2640 | 6297 | 10830 | 4503 |
| ต.1-03 | 6200 | RIGHT | 250 | DROP | 200 | 9228 | 9685 | 0059 | 2070 | 6330 | 10240 | 4470 |
| ต.1-04 | 6000 | LEFT | 300 | ADD | 250 | 9163 | 9712 | 6173 | 2400 | 6270 | 10580 | 4530 |
| ต.1-05 | 0400 | RIGHT | 100 | DROP | 350 | 9196 | 9664 | 6291 | 1870 | 6297 | 10060 | 4503 |
| ต.1-06 | 5800 | RIGHT | 350 | ADD | 150 | 9221 | 9732 | 0020 | 2540 | 6327 | 10720 | 4473 |
| ต.1-07 | 0300 | LEFT | 250 | DROP | 300 | 9167 | 9679 | 6156 | 2070 | 6269 | 10240 | 4531 |
| ต.1-08 | 6100 | RIGHT | 150 | ADD | 450 | 9201 | 9747 | 6343 | 2690 | 6309 | 10880 | 4491 |
| ต.1-09 | 0000 | LEFT | 400 | DROP | 100 | 9160 | 9690 | 6137 | 2190 | 6264 | 10360 | 4536 |
| ต.1-10 | 0500 | RIGHT | 300 | ADD | 200 | 9236 | 9703 | 0090 | 2260 | 6339 | 10420 | 4461 |

---

## Section III: ต.2 Answer Key

| Ex | Direction | L/R | Lateral (m) | ADD/DROP | Range Shift (m) | Target E | Target N | Check OT Dir | Check OT RG (m) | Gun Az | CHT RG (m) | CHT DF |
|---|---:|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ต.2-01 | 5900 | LEFT | 200 | ADD | 300 | 9168 | 9717 | 5790 | 3250 | 6275 | 10620 | 4525 |
| ต.2-02 | 5700 | RIGHT | 250 | DROP | 200 | 9232 | 9700 | 5949 | 2780 | 6335 | 10390 | 4465 |
| ต.2-03 | 6100 | LEFT | 150 | ADD | 450 | 9173 | 9739 | 5839 | 3400 | 6282 | 10830 | 4518 |
| ต.2-04 | 0000 | RIGHT | 300 | DROP | 250 | 9230 | 9675 | 5899 | 2560 | 6332 | 10140 | 4468 |
| ต.2-05 | 5500 | LEFT | 350 | ADD | 150 | 9166 | 9682 | 5716 | 2980 | 6269 | 10280 | 4531 |
| ต.2-06 | 6200 | RIGHT | 200 | ADD | 400 | 9212 | 9743 | 5950 | 3250 | 6319 | 10830 | 4481 |
| ต.2-07 | 5800 | LEFT | 100 | DROP | 300 | 9208 | 9670 | 5815 | 2630 | 6309 | 10110 | 4491 |
| ต.2-08 | 6000 | RIGHT | 400 | ADD | 250 | 9227 | 9738 | 5987 | 3140 | 6333 | 10770 | 4467 |
| ต.2-09 | 6300 | LEFT | 250 | DROP | 150 | 9177 | 9683 | 5749 | 2920 | 6280 | 10270 | 4520 |
| ต.2-10 | 5600 | RIGHT | 150 | ADD | 500 | 9175 | 9746 | 5855 | 3450 | 6285 | 10900 | 4515 |

---

## ดูเพิ่มเติม / See Also

- [[shift-known-point-r472-t1-t2|Exercise — ร้อย.ป.472 Shift From Known Point]]
- [[observer-grid-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Observer Grid Plot]]
- [[../TC-3-09.81/ch06-chart|Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
