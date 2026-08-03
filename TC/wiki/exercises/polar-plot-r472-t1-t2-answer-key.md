# Answer Key — ร้อย.ป.472 Polar Plot: ต.1 / ต.2

## Section I: Basis

เฉลยนี้ใช้พิกัดใน Chart ของ **ร้อย.ป.472**:

| Item | Grid E | Grid N | Alt |
|---|---:|---:|---:|
| ร้อย.ป.472 active FP: รด.1 | 9298 | 8663 | 268 |
| ต.1 | 9216 | 9478 | 325 |
| ต.2 | 9351 | 9449 | 357 |

Chart data ในตารางตรวจจาก active FP `รด.1` โดยใช้ `Base DF 4400` และ `AOL 0000`.

หน่วย:
- Direction เป็น mils
- Distance / Chart RG เป็น meters
- พิกัด chart ในโปรแกรมใช้ `1 coordinate unit = 10 m`

Formula basis:

```text
Grid Distance = Distance meters / 10
Target E = Observer E + Grid Distance × sin(Direction × 2π / 6400)
Target N = Observer N + Grid Distance × cos(Direction × 2π / 6400)

Gun Target Azimuth = POL(Firing Point, Target).direction
Chart Range = sqrt((Target E - Firing Point E)^2 + (Target N - Firing Point N)^2) × 10
Chart Deflection = normalize(Base DF + AOL - Gun Target Azimuth)
```

Rounding: target grid nearest 1 coordinate unit, direction nearest 1 mil, chart range nearest 10 meters. Manual chart work should be checked with a practical tolerance set by the instructor.

---

## Section II: ต.1 Answer Key

| Target | OP Dir | OP Dist (m) | Target E | Target N | Gun Az | Chart RG (m) | CHT DF |
|---|---:|---:|---:|---:|---:|---:|---:|
| ต.1-01 | 6000 | 1000 | 9178 | 9570 | 6266 | 9150 | 4534 |
| ต.1-02 | 6080 | 1100 | 9182 | 9583 | 6272 | 9270 | 4528 |
| ต.1-03 | 6160 | 1200 | 9188 | 9595 | 6280 | 9380 | 4520 |
| ต.1-04 | 6240 | 1300 | 9196 | 9606 | 6290 | 9490 | 4510 |
| ต.1-05 | 6320 | 1400 | 9205 | 9618 | 6301 | 9600 | 4499 |
| ต.1-06 | 0000 | 1500 | 9216 | 9628 | 6314 | 9680 | 4486 |
| ต.1-07 | 0160 | 1600 | 9241 | 9636 | 6340 | 9750 | 4460 |
| ต.1-08 | 0320 | 1700 | 9269 | 9640 | 6370 | 9770 | 4430 |
| ต.1-09 | 0640 | 1800 | 9322 | 9624 | 0025 | 9610 | 4375 |
| ต.1-10 | 0700 | 1000 | 9279 | 9555 | 6378 | 8920 | 4422 |

---

## Section III: ต.2 Answer Key

| Target | OP Dir | OP Dist (m) | Target E | Target N | Gun Az | Chart RG (m) | CHT DF |
|---|---:|---:|---:|---:|---:|---:|---:|
| ต.2-01 | 6000 | 1800 | 9282 | 9615 | 6383 | 9520 | 4417 |
| ต.2-02 | 6100 | 1700 | 9302 | 9612 | 0004 | 9490 | 4396 |
| ต.2-03 | 6200 | 1600 | 9320 | 9606 | 0024 | 9430 | 4376 |
| ต.2-04 | 6300 | 1500 | 9336 | 9598 | 0041 | 9360 | 4359 |
| ต.2-05 | 0000 | 1400 | 9351 | 9589 | 0058 | 9280 | 4342 |
| ต.2-06 | 0100 | 1300 | 9364 | 9578 | 0073 | 9170 | 4327 |
| ต.2-07 | 0250 | 1200 | 9380 | 9565 | 0092 | 9060 | 4308 |
| ต.2-08 | 0500 | 1100 | 9403 | 9546 | 0121 | 8890 | 4279 |
| ต.2-09 | 0750 | 1000 | 9418 | 9523 | 0141 | 8680 | 4259 |
| ต.2-10 | 1000 | 1800 | 9501 | 9549 | 0229 | 9090 | 4171 |

---

## ดูเพิ่มเติม / See Also

- [[polar-plot-r472-t1-t2|Exercise — ร้อย.ป.472 Polar Plot: ต.1 / ต.2]]
- [[observer-grid-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Observer Grid Plot]]
- [[../TC-3-09.81/ch06-chart|Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
