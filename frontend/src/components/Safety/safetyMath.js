import { pol, rec } from '../../utils/military';

// ── A1: Two-corner (NW+SE) → 4 corners ──────────────────────────────────────
export function cornersFromTwoPoints(e1, n1, e2, n2) {
  const minE = Math.min(Number(e1), Number(e2));
  const maxE = Math.max(Number(e1), Number(e2));
  const minN = Math.min(Number(n1), Number(n2));
  const maxN = Math.max(Number(n1), Number(n2));
  return [
    { easting: minE, northing: maxN, label: 'NW' },
    { easting: maxE, northing: maxN, label: 'NE' },
    { easting: maxE, northing: minN, label: 'SE' },
    { easting: minE, northing: minN, label: 'SW' },
  ];
}

// ── A2: Center + width + depth + azimuth → 4 corners ─────────────────────────
export function cornersFromCenterDim(centerE, centerN, widthM, depthM, azMils) {
  const az = ((Number(azMils) % 6400) + 6400) % 6400;
  const rightAz = (az + 1600) % 6400;
  const backAz  = (az + 3200) % 6400;
  const leftAz  = (az + 4800) % 6400;
  const hw = Number(widthM) / 2;
  const hd = Number(depthM) / 2;

  const front = rec(centerE, centerN, az,      hd);
  const back  = rec(centerE, centerN, backAz,  hd);
  if (!front || !back) return null;

  const fl = rec(front.easting, front.northing, leftAz,  hw);
  const fr = rec(front.easting, front.northing, rightAz, hw);
  const br = rec(back.easting,  back.northing,  rightAz, hw);
  const bl = rec(back.easting,  back.northing,  leftAz,  hw);
  if (!fl || !fr || !br || !bl) return null;

  return [
    { ...fl, label: 'FL' },
    { ...fr, label: 'FR' },
    { ...br, label: 'BR' },
    { ...bl, label: 'BL' },
  ];
}

// ── B1: Azimuth-to-corner traverse limits ────────────────────────────────────
export function computeTraverseLimits(gunE, gunN, corners) {
  const azimuths = corners
    .map(c => { const p = pol(gunE, gunN, c.easting, c.northing); return p?.directionMils ?? null; })
    .filter(a => a !== null);

  if (azimuths.length === 0) return null;

  const sorted = [...azimuths].sort((a, b) => a - b);
  const simpleSpan = sorted[sorted.length - 1] - sorted[0];
  const wrapSpan   = 6400 - simpleSpan;

  if (simpleSpan <= wrapSpan) {
    return { leftLimit: sorted[0], rightLimit: sorted[sorted.length - 1], span: simpleSpan, azimuths, wrapped: false };
  }
  return { leftLimit: sorted[sorted.length - 1], rightLimit: sorted[0], span: wrapSpan, azimuths, wrapped: true };
}

// ── B3: Mechanical traverse check ────────────────────────────────────────────
export const WEAPON_TRAVERSE = {
  'M109A6': { label: 'M109A6 (360°)', type: 'full' },
  'M109A7': { label: 'M109A7 (360°)', type: 'full' },
  'M109A5': { label: 'M109A5 (360°)', type: 'full' },
  'M198':   { label: 'M198 (±400 mils)', type: 'limited', halfMils: 400 },
  'M777':   { label: 'M777 (±400 mils)', type: 'limited', halfMils: 400 },
  'M777A1': { label: 'M777A1 (±400 mils)', type: 'limited', halfMils: 400 },
  'M777A2': { label: 'M777A2 (±400 mils)', type: 'limited', halfMils: 400 },
};

export function checkMechanicalTraverse(leftLimit, rightLimit, azimuthOfLay, weaponType) {
  const weapon = WEAPON_TRAVERSE[weaponType];
  if (!weapon || weapon.type === 'full') return { pass: true, type: 'full', weapon: weaponType };

  const aol = Number(azimuthOfLay) || 0;
  function angDiff(a) {
    let d = ((Number(a) - aol) % 6400 + 6400) % 6400;
    if (d > 3200) d -= 6400;
    return d;
  }
  const leftDiff  = angDiff(leftLimit);
  const rightDiff = angDiff(rightLimit);
  const mechLeft  = ((aol - weapon.halfMils) + 6400) % 6400;
  const mechRight = (aol + weapon.halfMils) % 6400;

  return {
    pass: Math.abs(leftDiff) <= weapon.halfMils && Math.abs(rightDiff) <= weapon.halfMils,
    type: 'limited',
    weapon: weaponType,
    halfMils: weapon.halfMils,
    aol,
    mechLeft,
    mechRight,
    leftExcess:  Math.max(0, Math.abs(leftDiff)  - weapon.halfMils),
    rightExcess: Math.max(0, Math.abs(rightDiff) - weapon.halfMils),
  };
}

// ── C1: Range to each corner ──────────────────────────────────────────────────
export function rangesToCorners(gunE, gunN, corners) {
  return corners.map(c => {
    const p = pol(gunE, gunN, c.easting, c.northing);
    return { label: c.label, range: p?.distanceMeters ?? null, azimuth: p?.directionMils ?? null };
  });
}

// ── D2: Danger Close ──────────────────────────────────────────────────────────
const DANGER_CLOSE_TABLE = {
  '155': { QUICK: 600, VT: 750, PROX: 750, DELAY: 800, ICM: 1000, _default: 600 },
  '105': { QUICK: 400, VT: 600, PROX: 600, DELAY: 600, ICM: 700,  _default: 400 },
};

export function dangerCloseThreshold(caliber, fuze) {
  const cal = String(caliber || '155').replace(/mm/i, '').trim();
  const table = DANGER_CLOSE_TABLE[cal] || DANGER_CLOSE_TABLE['155'];
  const key = String(fuze || 'QUICK').toUpperCase();
  return table[key] ?? table._default;
}

// ── Safety T Block DF computation ────────────────────────────────────────────
export function computeDF(aol, azimuth) {
  if (aol == null || azimuth == null) return null;
  return ((3200 + Number(aol) - Number(azimuth)) % 6400 + 6400) % 6400;
}

// ── Point-in-convex-polygon (safety zone compliance) ─────────────────────────
// Returns true = inside zone, false = outside, null = no zone defined
export function isTargetInZone(targetE, targetN, corners) {
  if (!corners || corners.length < 3 || targetE == null || targetN == null) return null;
  const ordered = sortCornersAroundCenter(
    corners.filter(c => c?.easting != null && c?.northing != null)
  );
  if (ordered.length < 3) return null;
  const te = Number(targetE), tn = Number(targetN);
  let sign = null;
  const epsilon = 1e-7;
  const n = ordered.length;
  for (let i = 0; i < n; i++) {
    const a = ordered[i];
    const b = ordered[(i + 1) % n];
    const cross = (Number(b.easting) - Number(a.easting)) * (tn - Number(a.northing))
                - (Number(b.northing) - Number(a.northing)) * (te - Number(a.easting));
    if (Math.abs(cross) <= epsilon) continue;
    const s = cross >= 0 ? 1 : -1;
    if (sign === null) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export function checkDangerClose(targetE, targetN, friendlies, caliber, fuze) {
  const threshold = dangerCloseThreshold(caliber, fuze);
  const results = (friendlies || [])
    .map(f => {
      const p = pol(targetE, targetN, f.easting, f.northing);
      if (!p) return null;
      return {
        name: f.callSign || f.name || f.shortName || 'Friendly',
        range: p.distanceMeters,
        isDangerClose: p.distanceMeters < threshold,
      };
    })
    .filter(Boolean);

  return { isDangerClose: results.some(r => r.isDangerClose), threshold, results };
}

// ── GTL Corridor: connected fan-box envelope inside safety zone ─────────────
function projectCornersToGtl(gunE, gunN, corners, gtlAzMils) {
  const azRad = gtlAzMils * (2 * Math.PI / 6400);
  const fwdE = Math.sin(azRad),  fwdN = Math.cos(azRad);
  const rgtE = Math.cos(azRad),  rgtN = -Math.sin(azRad);
  const gtlPts = corners.map(c => {
    const dE = Number(c.easting)  - Number(gunE);
    const dN = Number(c.northing) - Number(gunN);
    return { r: dE * fwdE + dN * fwdN, d: dE * rgtE + dN * rgtN };
  });
  return { gtlPts, fwdE, fwdN, rgtE, rgtN };
}

function scoreCorridorBands(bands) {
  const totalArea = bands.reduce((sum, band) => sum + band.area, 0);
  const span = bands.length ? bands[bands.length - 1].r1 - bands[0].r0 : 0;
  let minShared = bands.length <= 1 ? 0 : Infinity;
  for (let i = 0; i < bands.length - 1; i++) {
    const shared = sharedEdgeRange(bands[i], bands[i + 1]);
    minShared = Math.min(minShared, shared ? shared.d1 - shared.d0 : 0);
  }
  return {
    count: bands.length,
    totalArea,
    span,
    minShared: Number.isFinite(minShared) ? minShared : 0,
  };
}

export function computeSafetyCentroidPoint(corners) {
  const valid = (corners || []).filter(c => c?.easting != null && c?.northing != null);
  if (valid.length < 4) return null;

  const average = {
    easting: valid.reduce((s, c) => s + Number(c.easting), 0) / valid.length,
    northing: valid.reduce((s, c) => s + Number(c.northing), 0) / valid.length,
  };
  const ordered = sortCornersAroundCenter(valid);
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ordered.length; i += 1) {
    const a = ordered[i];
    const b = ordered[(i + 1) % ordered.length];
    const ax = Number(a.easting);
    const ay = Number(a.northing);
    const bx = Number(b.easting);
    const by = Number(b.northing);
    const cross = ax * by - bx * ay;
    area2 += cross;
    cx += (ax + bx) * cross;
    cy += (ay + by) * cross;
  }
  if (Math.abs(area2) <= 1e-7) return average;
  return {
    easting: cx / (3 * area2),
    northing: cy / (3 * area2),
  };
}

export function computeSafetyRoundedAol(gunE, gunN, corners) {
  if (gunE == null || gunN == null) return null;
  const centroid = computeSafetyCentroidPoint(corners);
  if (!centroid) return null;

  const p = pol(gunE, gunN, centroid.easting, centroid.northing);
  return p?.directionMils == null ? null : roundSafetyAolTo100(p.directionMils);
}

export function computeSafetyGtl(gunE, gunN, corners) {
  return computeSafetyRoundedAol(gunE, gunN, corners);
}

export function roundSafetyHalfToEven(value, step = 1) {
  if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || Number(step) === 0) return null;
  const scaled = Number(value) / Number(step);
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  const epsilon = 1e-10;

  if (Math.abs(frac - 0.5) < epsilon) {
    return (floor % 2 === 0 ? floor : floor + 1) * Number(step);
  }
  return Math.round(scaled) * Number(step);
}

export function normalizeSafetyMils(value) {
  if (!Number.isFinite(Number(value))) return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

export function roundSafetyAolTo100(value) {
  const rounded = roundSafetyHalfToEven(value, 100);
  return rounded == null ? null : normalizeSafetyMils(rounded);
}

export function parseManualSafetyAol(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return roundSafetyAolTo100(numeric);
}

export function computeSafetyGtlLine(gunE, gunN, corners, roundedAolOverride = null) {
  if (gunE == null || gunN == null) return null;
  const center = computeSafetyCentroidPoint(corners);
  if (!center) return null;
  const roundedAol = normalizeSafetyMils(roundedAolOverride) ?? computeSafetyRoundedAol(gunE, gunN, corners);
  const gtlAzMils = roundedAol;
  if (gtlAzMils == null) return null;

  const azRad = gtlAzMils * (2 * Math.PI / 6400);
  const fwdE = Math.sin(azRad);
  const fwdN = Math.cos(azRad);
  const dE = Number(center.easting) - Number(gunE);
  const dN = Number(center.northing) - Number(gunN);
  const projectedRange = dE * fwdE + dN * fwdN;
  if (!Number.isFinite(projectedRange) || projectedRange <= 1e-7) return null;

  return {
    from: { easting: Number(gunE), northing: Number(gunN) },
    to: {
      easting: Number(gunE) + projectedRange * fwdE,
      northing: Number(gunN) + projectedRange * fwdN,
    },
    center,
    gtlAzMils,
    projectedRange,
  };
}

export function computeSafetyCentroidAol(point, corners) {
  if (point?.easting == null || point?.northing == null) return null;
  return computeSafetyRoundedAol(point.easting, point.northing, corners);
}

export function resolveSafetyPointAol(point, corners, safetyConfig = {}) {
  const pointKey = point?.firingPointId || point?.id || '';
  const autoAol = computeSafetyCentroidAol(point, corners);
  const configuredMode = pointKey ? safetyConfig?.gtlModeByPoint?.[pointKey] : null;
  const mode = configuredMode === 'manual' ? 'manual' : 'auto';
  const manualAol = pointKey ? parseManualSafetyAol(safetyConfig?.manualGtlAolByPoint?.[pointKey]) : null;

  if (mode === 'manual') {
    return {
      mode,
      autoAol,
      manualAol,
      activeAol: manualAol,
      invalidReason: manualAol == null ? 'MANUAL AOL REQUIRED' : '',
    };
  }

  return {
    mode: 'auto',
    autoAol,
    manualAol,
    activeAol: autoAol,
    invalidReason: autoAol == null ? 'AUTO AOL UNAVAILABLE' : '',
  };
}

function sortCornersAroundCenter(corners) {
  const ctrE = corners.reduce((s, c) => s + Number(c.easting),  0) / corners.length;
  const ctrN = corners.reduce((s, c) => s + Number(c.northing), 0) / corners.length;
  return [...corners].sort((a, b) => (
    Math.atan2(Number(a.northing) - ctrN, Number(a.easting) - ctrE)
    - Math.atan2(Number(b.northing) - ctrN, Number(b.easting) - ctrE)
  ));
}

function uniqueSorted(values, epsilon = 1e-7) {
  const sorted = values
    .filter(value => Number.isFinite(value))
    .sort((a, b) => a - b);
  return sorted.filter((value, index) => index === 0 || Math.abs(value - sorted[index - 1]) > epsilon);
}

function crossSectionAt(r, gtlPts) {
  const ds = [];
  const n = gtlPts.length;
  for (let i = 0; i < n; i++) {
    const a = gtlPts[i], b = gtlPts[(i + 1) % n];
    const minR = Math.min(a.r, b.r);
    const maxR = Math.max(a.r, b.r);
    if (r < minR - 1e-7 || r > maxR + 1e-7) continue;
    if (Math.abs(a.r - b.r) <= 1e-7) {
      ds.push(a.d, b.d);
      continue;
    }
    const t = (r - a.r) / (b.r - a.r);
    if (t < -1e-7 || t > 1 + 1e-7) continue;
    ds.push(a.d + t * (b.d - a.d));
  }
  const uniq = uniqueSorted(ds);
  if (uniq.length < 2) return null;
  return { leftD: uniq[0], rightD: uniq[uniq.length - 1] };
}

function pointInConvexGtlPolygon(point, gtlPts) {
  let sign = null;
  const epsilon = 1e-7;
  for (let i = 0; i < gtlPts.length; i++) {
    const a = gtlPts[i];
    const b = gtlPts[(i + 1) % gtlPts.length];
    const cross = (b.r - a.r) * (point.d - a.d) - (b.d - a.d) * (point.r - a.r);
    if (Math.abs(cross) <= epsilon) continue;
    const s = cross >= 0 ? 1 : -1;
    if (sign === null) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function fanSectionsBetween(r0, r1, gtlPts, cornerRs) {
  const samples = uniqueSorted([
    r0,
    r1,
    ...cornerRs.filter(r => r > r0 + 1e-7 && r < r1 - 1e-7),
    ...Array.from({ length: 9 }, (_, i) => r0 + ((r1 - r0) * (i + 1)) / 10),
  ]);
  return samples
    .map(r => ({ r, section: crossSectionAt(r, gtlPts) }))
    .filter(item => item.r > 1e-7 && item.section);
}

function buildBandBetween(r0, r1, gtlPts, cornerRs) {
  if (r1 <= r0 + 1e-7) return null;
  const fanSections = fanSectionsBetween(r0, r1, gtlPts, cornerRs);
  if (fanSections.length < 2) return null;

  const leftK = Math.max(...fanSections.map(({ r, section }) => section.leftD / r));
  const rightK = Math.min(...fanSections.map(({ r, section }) => section.rightD / r));
  if (!Number.isFinite(leftK) || !Number.isFinite(rightK) || leftK >= rightK - 1e-7) return null;

  const nearLeftD = leftK * r0;
  const nearRightD = rightK * r0;
  const farLeftD = leftK * r1;
  const farRightD = rightK * r1;
  if (nearLeftD >= nearRightD - 1e-7 || farLeftD >= farRightD - 1e-7) return null;

  const points = [
    { r: r0, d: nearRightD },
    { r: r1, d: farRightD },
    { r: r1, d: farLeftD },
    { r: r0, d: nearLeftD },
  ];
  if (!points.every(point => pointInConvexGtlPolygon(point, gtlPts))) return null;
  const nearWidth = nearRightD - nearLeftD;
  const farWidth = farRightD - farLeftD;
  return {
    r0,
    r1,
    leftK,
    rightK,
    nearLeftD,
    nearRightD,
    farLeftD,
    farRightD,
    leftWall: (nearLeftD + farLeftD) / 2,
    rightWall: (nearRightD + farRightD) / 2,
    nearWidth,
    farWidth,
    area: (r1 - r0) * ((nearWidth + farWidth) / 2),
  };
}

function bandWidth(band) {
  const nearWidth = Number.isFinite(Number(band.nearWidth))
    ? Number(band.nearWidth)
    : Number(band.nearRightD) - Number(band.nearLeftD);
  const farWidth = Number.isFinite(Number(band.farWidth))
    ? Number(band.farWidth)
    : Number(band.farRightD) - Number(band.farLeftD);
  const minWidth = Math.min(nearWidth, farWidth);
  return Number.isFinite(minWidth) ? minWidth : band.rightWall - band.leftWall;
}

function sharedEdgeRange(a, b) {
  if (Math.abs(a.r1 - b.r0) > 1e-7) return null;
  const d0 = Math.max(a.farLeftD, b.nearLeftD);
  const d1 = Math.min(a.farRightD, b.nearRightD);
  return d1 > d0 + 1e-7 ? { r: a.r1, d0, d1 } : null;
}

function hasUsableSharedEdge(a, b, minRatio = 0.25) {
  const shared = sharedEdgeRange(a, b);
  if (!shared) return false;
  const overlap = shared.d1 - shared.d0;
  return overlap >= Math.min(bandWidth(a), bandWidth(b)) * minRatio - 1e-7;
}

function addGtlSegment(segments, from, to) {
  if (Math.abs(from.r - to.r) <= 1e-7 && Math.abs(from.d - to.d) <= 1e-7) return;
  segments.push({ from, to });
}

function addBoundarySegments(segments, r, leftD, rightD, shared) {
  if (!shared) {
    addGtlSegment(segments, { r, d: leftD }, { r, d: rightD });
    return;
  }
  if (shared.d0 > leftD + 1e-7) {
    addGtlSegment(segments, { r, d: leftD }, { r, d: shared.d0 });
  }
  if (rightD > shared.d1 + 1e-7) {
    addGtlSegment(segments, { r, d: shared.d1 }, { r, d: rightD });
  }
}

function buildCorridorGtlSegments(bands) {
  const ordered = [...bands].sort((a, b) => a.r0 - b.r0);
  const outline = [];
  const separators = [];

  ordered.forEach((band, index) => {
    const prevShared = index > 0 ? sharedEdgeRange(ordered[index - 1], band) : null;
    const nextShared = index < ordered.length - 1 ? sharedEdgeRange(band, ordered[index + 1]) : null;

    addGtlSegment(outline, { r: band.r0, d: band.nearLeftD }, { r: band.r1, d: band.farLeftD });
    addGtlSegment(outline, { r: band.r0, d: band.nearRightD }, { r: band.r1, d: band.farRightD });
    addBoundarySegments(outline, band.r0, band.nearLeftD, band.nearRightD, prevShared);
    addBoundarySegments(outline, band.r1, band.farLeftD, band.farRightD, nextShared);

    if (nextShared) {
      addGtlSegment(separators, { r: nextShared.r, d: nextShared.d0 }, { r: nextShared.r, d: nextShared.d1 });
    }
  });

  return { outline, separators };
}

function chooseConnectedCorridorBands(minR, maxR, gtlPts, maxBands) {
  const span = maxR - minR;
  const cornerRs = gtlPts.map(p => p.r);
  const sampleCount = Math.max(72, maxBands * 28);
  const cuts = uniqueSorted([
    minR,
    maxR,
    ...cornerRs.filter(r => r > minR && r < maxR),
    ...Array.from({ length: sampleCount + 1 }, (_, i) => minR + (span * i) / sampleCount),
  ]);
  if (cuts.length < 2) return [];

  const crossSections = cuts.map(r => crossSectionAt(r, gtlPts)).filter(Boolean);
  const maxWidth = Math.max(...crossSections.map(section => section.rightD - section.leftD));
  if (!Number.isFinite(maxWidth) || maxWidth <= 1e-7) return [];

  const minDepth = span * 0.12;
  const minWidth = maxWidth * 0.12;
  const bands = [];
  const byStart = new Map();

  for (let i = 0; i < cuts.length - 1; i++) {
    for (let j = i + 1; j < cuts.length; j++) {
      const band = buildBandBetween(cuts[i], cuts[j], gtlPts, cornerRs);
      if (!band) continue;
      const depth = band.r1 - band.r0;
      const width = bandWidth(band);
      if (depth < minDepth - 1e-7 || width < minWidth - 1e-7) continue;
      const indexed = { ...band, startIndex: i, endIndex: j, width };
      bands.push(indexed);
      if (!byStart.has(i)) byStart.set(i, []);
      byStart.get(i).push(indexed);
    }
  }

  if (!bands.length) return [];
  bands.sort((a, b) => b.area - a.area);
  byStart.forEach(list => list.sort((a, b) => b.area - a.area));

  const compareChains = (a, b) => {
    if (Math.abs(b.area - a.area) > 1e-7) return b.area - a.area;
    if (Math.abs(b.span - a.span) > 1e-7) return b.span - a.span;
    return b.minShared - a.minShared;
  };

  const chooseForCount = count => {
    if (count <= 1) return bands[0] ? [bands[0]] : [];

    let states = bands.map(band => ({
      bands: [band],
      area: band.area,
      span: band.r1 - band.r0,
      minShared: Infinity,
    }));
    const beamWidth = 1000;

    for (let step = 1; step < count; step++) {
      const nextStates = [];
      const seen = new Set();
      for (const state of states) {
        const last = state.bands[state.bands.length - 1];
        const nextBands = byStart.get(last.endIndex) || [];
        for (const candidate of nextBands) {
          const shared = sharedEdgeRange(last, candidate);
          if (!shared || !hasUsableSharedEdge(last, candidate, 0.25)) continue;
          const nextChain = [...state.bands, candidate];
          const key = nextChain.map(b => `${b.startIndex}:${b.endIndex}:${Math.round(b.leftK * 100000)}:${Math.round(b.rightK * 100000)}:${Math.round(b.nearLeftD * 100)}:${Math.round(b.nearRightD * 100)}:${Math.round(b.farLeftD * 100)}:${Math.round(b.farRightD * 100)}`).join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          nextStates.push({
            bands: nextChain,
            area: state.area + candidate.area,
            span: candidate.r1 - nextChain[0].r0,
            minShared: Math.min(state.minShared, shared.d1 - shared.d0),
          });
        }
      }
      if (!nextStates.length) return [];
      nextStates.sort(compareChains);
      states = nextStates.slice(0, beamWidth);
    }

    return states[0]?.bands || [];
  };

  for (let count = Math.min(3, Math.max(1, maxBands)); count >= 1; count--) {
    const chain = chooseForCount(count);
    if (chain.length === count) return chain;
  }

  return [];
}

export function computeSafetyDiagram(gunE, gunN, corners, nBands = 3, gtlAzOverride = null) {
  if (gunE == null || gunN == null) return null;
  const valid = (corners || []).filter(c => c?.easting != null && c?.northing != null);
  if (valid.length < 4) return null;

  const requestedBands = Math.max(1, Math.min(3, Math.trunc(Number(nBands) || 3)));
  const gtlLine = computeSafetyGtlLine(gunE, gunN, valid, gtlAzOverride);
  const gtlAzMils = gtlLine?.gtlAzMils ?? null;
  if (gtlAzMils == null) return null;

  const ordered = sortCornersAroundCenter(valid);
  const projection = projectCornersToGtl(gunE, gunN, ordered, gtlAzMils);
  const rawMinR = Math.max(0, Math.min(...projection.gtlPts.map(q => q.r)));
  const rawMaxR = Math.max(...projection.gtlPts.map(q => q.r));
  if (rawMaxR - rawMinR < 1) return null;
  const bands = chooseConnectedCorridorBands(rawMinR, rawMaxR, projection.gtlPts, requestedBands);
  if (!bands.length) return null;
  const { fwdE, fwdN, rgtE, rgtN } = projection;
  const minR = rawMinR;
  const maxR = rawMaxR;
  const score = scoreCorridorBands(bands);

  const wp = (r, d) => ({
    easting:  Number(gunE) + r * fwdE + d * rgtE,
    northing: Number(gunN) + r * fwdN + d * rgtN,
  });
  const toWorldSegment = segment => ({
    from: wp(segment.from.r, segment.from.d),
    to: wp(segment.to.r, segment.to.d),
  });

  const polygons = bands.map((b, index) => ({
    index: index + 1,
    rangeOrder: index + 1,
    rank: index + 1,
    label: `BOX ${index + 1}`,
    r0: b.r0,
    r1: b.r1,
    leftD: b.leftWall,
    rightD: b.rightWall,
    area: b.area,
    leftK: b.leftK,
    rightK: b.rightK,
    nearLeftD: b.nearLeftD,
    nearRightD: b.nearRightD,
    farLeftD: b.farLeftD,
    farRightD: b.farRightD,
    corners: [
      wp(b.r0, b.nearRightD),
      wp(b.r1, b.farRightD),
      wp(b.r1, b.farLeftD),
      wp(b.r0, b.nearLeftD),
    ],
  }));
  const gtlSegments = buildCorridorGtlSegments(bands);

  return {
    layout: 'gtl-fan-box-envelope-v2',
    polygons,
    outline: gtlSegments.outline.map(toWorldSegment),
    separators: gtlSegments.separators.map(toWorldSegment),
    outlineGtl: gtlSegments.outline,
    separatorGtl: gtlSegments.separators,
    gtlAzMils,
    minRange: minR,
    maxRange: maxR,
    fitScore: score,
    requestedBands,
    nBands: polygons.length,
  };
}
