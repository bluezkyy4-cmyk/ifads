---
tags: [agentic, mirror, computation]
---

# Rounding Rule — Round Half to Even (Mirror)

> **Root source-of-truth:** `ROUNDING_RULE.md` — page นี้ mirror + cross-link

ระบบปัดเลขในโปรแกรม FDC ใช้ **Round Half to Even** (Banker's Rounding) สำหรับค่าที่ขอ FDC rounding ห้ามใช้ `Math.round`/half-up โดยไม่ตั้งใจ

## กฎ

| เศษ (fraction) | การปัด |
|---|---|
| < 0.5 | ปัดลง (truncate) |
| > 0.5 | ปัดขึ้น |
| = 0.5 (ตรงกลางพอดี) | ดูเลขข้างหน้า — คี่ → ปัดขึ้น (เป็นคู่), คู่ → ปัดลง (คงไว้) |

> "ตรงกลางพอดี" = ค่าหลังจุด = 0.5 เป๊ะ (หรือ 0.5 + ε ที่ < floating-point epsilon)

## ตัวอย่าง

```text
1.5 → 2.0   (1 คี่ → ขึ้น)
2.5 → 2.0   (2 คู่ → ลง)
25  → 20    (2 คู่ → ลง)     [ปัดหลักสิบ]
35  → 40    (3 คี่ → ขึ้น)   [ปัดหลักสิบ]
1.5000000001 → 2.0  (เศษ > 0.5 จริง → ขึ้นปกติ)
```

## Implementation (JavaScript)

```js
function roundHalfToEven(value, step = 1) {
  if (!Number.isFinite(Number(value))) return null;
  const scaled = Number(value) / step;
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  const EPSILON = 1e-10;

  if (Math.abs(frac - 0.5) < EPSILON) {
    return (floor % 2 === 0 ? floor : floor + 1) * step;
  }
  return Math.round(scaled) * step;
}
```

### ข้อควรระวัง

- `Math.round(2.5)` ใน JS = `3` (half-up) ไม่ใช่ half-to-even
- `roundTo()` และ `roundHalfAwayFromZero()` ในโค้ดใช้ half-up ทั้งคู่
- ใช้ `roundHalfToEven()` เฉพาะค่าที่ต้องการ Banker's Rounding

## ใช้ที่ไหนใน FDC

- Safety Block Cell 5 `= RG ENTRY` = `TOT RG × K` ปัด nearest 10 ด้วย Banker's Rounding → [[safety/safety-rule|Safety Rule]]
- Precision Registration Correction Transfer ใช้ checkpoint: ผล MVV/ระยะ/Lazy Z ใกล้ `10 m`, RK/TK ที่ `0.001`, EL ใหม่ใกล้ `1 mil` เมื่อมีใน Table F และ Drift/TI ของหลักฐานต้นทางที่ `1 mil`/`0.1 s`; ห้ามปัดค่าดิบก่อน checkpoint. Lazy Z นอก Table F ให้ EL เป็น `—` โดยไม่ extrapolate และไม่ยกเลิก RK/TK/DK.

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[safety/safety-rule|Safety Rule]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Computational procedures]]
