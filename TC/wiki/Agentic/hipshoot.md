---
tags: [agentic, standing-rule, hip-shoot, firing-point, safety]
source: TC-3-09.81; MCWP-3-16.1
---

# Hip Shoot FP Mode Rule

Mirror of root `hipshoot.md`. Read this before changing Hub `FIRING POINT`, emergency occupation, firing-point self-location, Hip Shoot chart preview, or active-FP Safety side effects.

## Doctrine Basis

- **MCWP 3-16.1, Ch.6, Emergency Occupation (Hip Shoot):** Hip Shoot is emergency occupation while the battery is moving, in response to a call for fire. The convoy leader/XO must know his location, choose possible emergency firing positions by map and visual reference, pass coordinates and AoF to the FDC, and lay the unit using aiming point-deflection, grid azimuth, or howitzer back-lay preference.
- **TC 3-09.81, Ch.14, Emergency FDC Procedures:** emergency FDC work prioritizes initial firing data and expedient methods for subsequent data; the emergency firing chart is temporary until a surveyed chart can be constructed.
- **[[../TC-3-09.81/ch06-chart|TC 3-09.81 Ch.6 Firing Chart]]:** emergency firing charts are the lowest-accuracy chart type; map spot survey should be as accurate as possible, and three-point resection is preferred for establishing unit center.

> ⚠️ Implementation inference: the app's v1 Hip Shoot solve uses two visible known reference points and two directions to solve a 2D intersection. This is a chart/resection expedient consistent with emergency self-location, but TC 3-09.81's map spot survey note prefers three-point resection. Treat the result as temporary until surveyed control or stronger resection is available.

## Terminology

| Term | Program meaning |
|---|---|
| Reference point / known point | Visible mapped point with known grid, or manual grid/label visible to the firing unit |
| Observer | Not a Hip Shoot input unless deliberately entered as a known visible reference point with grid |
| Direction | Direction measured from unknown FP to reference point |
| Back Direction | Reciprocal direction plotted from the reference point back toward the FP |

## Geometry Rule

```text
backDirection = (direction + 3200) mod 6400
```

Algorithm:

1. Resolve Reference Point 1 and 2 from existing `Position`/`KP` records or manual grid input.
2. Validate each direction as an integer mil value `0000` through `6399`.
3. Plot a ray from each reference point along its Back Direction.
4. Intersect the two rays to solve the firing point easting/northing.
5. Block save if either point is missing, points duplicate, direction is invalid, rays are near parallel, or the intersection is behind either ray.

Altitude cannot be solved from two horizontal directions. User must enter FP altitude manually.

## Hub UI Rule

- Hub `FIRING POINT` panel exposes separate header buttons: `FP` opens the Manual Grid FP modal and `Hip Shoot` opens a separate Hip Shoot modal.
- Route `XO` แสดง `HIP SHOOT` เป็น mode แยกข้าง `M17`, reuse canonical Hip Shoot modal และจำกัด Firing Unit/save/activation ตาม Scenario + Firing Unit mapping ของ XO
- ส่วนบรรจุที่เลือกจาก footer ของ XO เป็น transient context เฉพาะการ execute Hip Shoot/Safety โดยส่งเข้า canonical Hip Shoot flow ผ่าน `primaryCharge`; ห้าม persist กลับ Fire Order, Gunline command หรือ mission data
- Do not place Hip Shoot inside the `FP` add flow or share the same modal design/component.
- Hip Shoot input captures Firing Unit, FP name, altitude, two reference point sources, two directions, read-only back directions, and read-only solved FP grid.
- Existing `Position` records are allowed as reference points; `KP` should sort first, but manual grid/label must work without pre-created records.
- Manual reference points are solve-only for v1 and are not persisted as `Position`.
- XO Hip Shoot ใช้ `FiringPoint`, active-FP action, `DF 4400`, `scenario.safetyConfig.diagram`, และ conditional Safety Block execution ชุดเดียวกับ Hub; ห้ามสร้าง XO-only FP/Safety source

## Preview Rule

Hip Shoot chart preview must show only:

- Safety Area.
- The two reference points.
- Back-direction rays.
- Solved FP marker when valid.

Must not show existing FP, firing unit, CFF targets, mission GTL/OT lines, corridor boxes, `BOX`, or `GTL CORRIDOR`.

## Save / Safety Rule

- Create/update a normal `FiringPoint` through existing API.
- Immediately activate the saved point.
- Force `DF 4400`.
- If Safety Area has four corners, compute centroid AOL, persist `scenario.safetyConfig.diagram`, and maintain the same canonical `scenario.safetyConfig` shape as Hub/Classic Safety.
- Auto-execute Safety Block when charge prerequisites exist.
- No backend schema migration required for v1.

## Accuracy Notes

- This mode supports the second requirement in [[shared/five-requirements|Five Requirements]]: accurate firing unit location. It does not remove target, weapon/ammunition, met, or computational-procedure checks.
- Because v1 uses two lines instead of the TC-preferred three-point resection for map spot survey, keep invalid geometry explicit and keep save blocked until the plotted solution is defensible.

## See Also

- [[../TC-3-09.81/ch06-chart|Ch.6 Firing Chart]]
- [[../TC-3-09.81/ch14-safety|Ch.14 wiki page]] — existing wiki title is Safety; TC raw Ch.14 source text is Emergency FDC Procedures.
- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[safety/safety-rule|Safety Rule]]
- [[fontset|FDC Font Set]]
