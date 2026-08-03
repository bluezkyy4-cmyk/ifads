# Hip Shoot FP Mode Rule

> Read this before changing Hub `FIRING POINT`, emergency occupation, firing-point self-location, Hip Shoot chart preview, or active-FP Safety side effects.

## Doctrine Basis

- **MCWP 3-16.1, Ch.6, Emergency Occupation (Hip Shoot):** Hip Shoot is an emergency occupation from convoy/tactical movement in response to a call for fire. The convoy leader/XO must know the unit location during movement, select emergency firing positions by map and visual reference, pass coordinates and azimuth of fire to the FDC, and lay by aiming point-deflection, grid azimuth, or howitzer back-lay preference. Source: Marines official publication, `MCWP 3-16.1 Artillery Operations`, Ch.6.
- **TC 3-09.81, Ch.14, Emergency FDC Procedures:** emergency FDC must quickly determine initial firing data and prepare expedient subsequent-data methods; the emergency firing chart is a temporary expedient until a surveyed chart can be constructed.
- **TC 3-09.81, Ch.6, Firing Charts:** emergency charts are the lowest-accuracy chart type; map spot survey should be as accurate as possible, and three-point resection is preferred for establishing unit center.

> ⚠️ Implementation inference: the software's v1 Hip Shoot solve uses two visible known reference points and two directions to solve a 2D intersection. This is a chart/resection expedient consistent with emergency self-location, but TC 3-09.81's map spot survey note prefers three-point resection. Treat the result as temporary until surveyed control or stronger resection is available.

## Terminology

- **Reference point / known point:** a visible mapped point with known grid, or a manually entered grid/label visible to the firing unit.
- **Observer:** not used by this mode. Do not model the human observer as the Hip Shoot input unless that observer is intentionally entered as a visible known reference point with a known grid.
- **Direction:** direction measured from the unknown firing point to the reference point.
- **Back Direction:** reciprocal direction used to plot from the known reference point back toward the firing point.

## Geometry Rule

```text
backDirection = (direction + 3200) mod 6400
```

1. Resolve Reference Point 1 and 2 from existing `Position`/`KP` records or manual grid input.
2. Validate each direction as an integer mil value `0000` through `6399`.
3. Plot a ray from each reference point along its Back Direction.
4. Intersect the two rays to solve the firing point easting/northing.
5. Block save if either point is missing, points duplicate, direction is invalid, rays are near parallel, or the intersection is behind either ray.

Altitude cannot be solved from two horizontal directions. The user must enter FP altitude manually.

## Hub Behavior

- Hub `FIRING POINT` panel exposes separate header buttons: `FP` opens the Manual Grid FP modal and `Hip Shoot` opens a separate Hip Shoot modal.
- XO route exposes `HIP SHOOT` as a separate mode beside `M17`, reuses the canonical Hip Shoot modal, and scopes Firing Unit selection/save/activation to the XO user's mapped Scenario and Firing Unit.
- The charge selected from the XO footer is transient Hip Shoot/Safety execution context only. Pass it to the canonical Hip Shoot flow as `primaryCharge`; do not persist it to Fire Order, Gunline command, or mission data.
- Do not place Hip Shoot inside the `FP` add flow or share the same modal design/component.
- Hip Shoot form captures Firing Unit, FP name, altitude, two reference point sources, two directions, read-only back directions, and read-only solved FP grid.
- Chart preview in Hip Shoot mode must show only:
  - Safety Area.
  - The two reference points.
  - Back-direction rays.
  - Solved FP marker when valid.
- Chart preview must not show existing firing points, firing units, CFF targets, mission GTL/OT lines, corridor boxes, `BOX`, or `GTL CORRIDOR`.
- Save creates or updates a normal `FiringPoint`, immediately sets it active, forces `DF 4400`, computes centroid AOL when four Safety Area corners exist, persists `scenario.safetyConfig.diagram`, and executes Safety Block when charge prerequisites exist.
- Manual reference points are solve-only for v1; they are not persisted as chart positions.
- XO Hip Shoot uses the same normal `FiringPoint` persistence, active-FP action, `DF 4400`, Safety diagram persistence, and conditional Safety Block execution as Hub; it must not create a second XO-only FP or Safety data source.

## Safety / Accuracy Notes

- This mode supports the second requirement for accurate predicted fire: accurate firing unit location. It does not remove the requirement to verify target location, weapon/ammunition, met, and computational procedures.
- The solved FP is emergency data. Replace or verify it with surveyed control, map spot survey refinement, or additional resection as soon as practical.
- Do not silently hide invalid geometry. Show the inline reason and keep save blocked.

## See Also

- `TC/wiki/Agentic/hipshoot.md`
- `TC/wiki/TC-3-09.81/ch06-chart.md`
- `TC/wiki/TC-3-09.81/ch14-safety.md` (wiki title currently covers Safety, but TC raw Ch.14 is Emergency FDC Procedures)
- `TC/wiki/Agentic/safety/safety-rule.md`
