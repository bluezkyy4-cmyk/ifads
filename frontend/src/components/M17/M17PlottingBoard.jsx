import React, { useMemo, useState } from 'react';
import { layoutM17Labels } from '../../utils/m17PlotLayout';
import { FDC_YELLOW_CSS } from '../../styles/yellowPalette';

// Position box near (hpCx, hpCy), avoiding guide segments and plotted points.
// lines = [[x1,y1,x2,y2], ...], pointBlockers = [{ cx, cy, r }, ...]
function pickBoxNear(hpCx, hpCy, boxW, boxH, lines, pointBlockers = []) {
  const pad = 12;
  const pointPad = 10;
  const inBounds = (x, y) => x >= 4 && y >= 16 && x + boxW <= SZ - 4 && y + boxH <= SZ - 4;
  const hitsLine = (x, y) => lines.some(([lx1, ly1, lx2, ly2]) => {
    const lx0 = Math.min(lx1, lx2) - pad; const lx3 = Math.max(lx1, lx2) + pad;
    const ly0 = Math.min(ly1, ly2) - pad; const ly3 = Math.max(ly1, ly2) + pad;
    return x < lx3 && x + boxW > lx0 && y < ly3 && y + boxH > ly0;
  });
  const hitsPoint = (x, y) => pointBlockers.some((point) => {
    const r = Number(point.r) || pointPad;
    return x < point.cx + r && x + boxW > point.cx - r && y < point.cy + r && y + boxH > point.cy - r;
  });
  const candidates = [
    { x: hpCx + 14,          y: hpCy - boxH / 2 },
    { x: hpCx - boxW - 14,   y: hpCy - boxH / 2 },
    { x: hpCx - boxW / 2,    y: hpCy - boxH - 14 },
    { x: hpCx - boxW / 2,    y: hpCy + 14 },
    { x: hpCx + 14,          y: hpCy - boxH - 6 },
    { x: hpCx + 14,          y: hpCy + 6 },
    { x: hpCx - boxW - 14,   y: hpCy - boxH - 6 },
    { x: hpCx - boxW - 14,   y: hpCy + 6 },
    { x: hpCx + 28,          y: hpCy - boxH - 24 },
    { x: hpCx + 28,          y: hpCy + 24 },
    { x: hpCx - boxW - 28,   y: hpCy - boxH - 24 },
    { x: hpCx - boxW - 28,   y: hpCy + 24 },
    { x: hpCx - boxW / 2,    y: hpCy - boxH - 34 },
    { x: hpCx - boxW / 2,    y: hpCy + 34 },
    { x: 8,                  y: 20 },
    { x: SZ - boxW - 8,      y: 20 },
    { x: 8,                  y: SZ - boxH - 8 },
    { x: SZ - boxW - 8,      y: SZ - boxH - 8 },
    { x: (SZ - boxW) / 2,    y: 20 },
    { x: (SZ - boxW) / 2,    y: SZ - boxH - 8 },
  ].map(c => ({ x: Math.max(4, Math.min(SZ - boxW - 4, c.x)), y: Math.max(16, Math.min(SZ - boxH - 4, c.y)) }));
  return candidates.find(c => inBounds(c.x, c.y) && !hitsLine(c.x, c.y) && !hitsPoint(c.x, c.y))
    ?? candidates.find(c => inBounds(c.x, c.y) && !hitsPoint(c.x, c.y))
    ?? candidates.find(c => inBounds(c.x, c.y) && !hitsLine(c.x, c.y))
    ?? candidates[0];
}

const SZ = 360;
const CX = SZ / 2;
const CY = SZ / 2;
const DISK_R = 158;

const C = {
  bg: '#07100a',
  disk: '#0b1710',
  ring: '#0f2016',
  grid: '#132a1a',
  gridMajor: '#1e3e28',
  indexLine: '#1e4228',
  targetLine: '#1a3020',
  gun: '#69ff7a',
  gunPrimary: '#c8ff5a',
  gunHot: '#ff2d2d',
  gunHotPrimary: FDC_YELLOW_CSS.accentHover,
  gunFill: 'rgba(105,255,122,0.18)',
  gunPrimaryFill: 'rgba(200,255,90,0.2)',
  gunHotFill: 'rgba(255,45,45,0.18)',
  gunHotPrimaryFill: 'rgb(var(--fdc-yellow-accent-rgb) / 0.20)',
  target: FDC_YELLOW_CSS.accent,
  targetFill: 'rgb(var(--fdc-yellow-accent-rgb) / 0.15)',
  aimpoint: FDC_YELLOW_CSS.value,
  aimpointFill: 'rgb(var(--fdc-yellow-value-rgb) / 0.16)',
  aimpointLine: FDC_YELLOW_CSS.border,
  targetAttitude: '#ff2d2d',
  adjustHover: '#ffffff',
  tooltipBg: '#08120c',
  tooltipHeader: '#132318',
  tooltipBorder: '#8aaa70',
  tooltipMuted: '#8aaa70',
  tooltipLateral: '#67e8f9',
  tooltipRange: FDC_YELLOW_CSS.value,
  text: '#5a8060',
  textBright: '#8aaa70',
  border: '#1e3e28',
  scalebar: '#4a7050',
};

const FRAME_STYLE = {
  otl: {
    rail: '#BEF264',
    railGlow: 'rgba(190,242,100,0.56)',
    point: '#D9FF75',
    pointStroke: '#F3FFB7',
    pointFill: 'rgba(190,242,100,0.13)',
    pointFillStrong: 'rgba(190,242,100,0.22)',
    label: '#E9FF9F',
  },
  gtl: {
    rail: '#F87171',
    railGlow: 'rgba(248,113,113,0.54)',
    point: '#FF8F8F',
    pointStroke: '#FFD7D7',
    pointFill: 'rgba(248,113,113,0.13)',
    pointFillStrong: 'rgba(248,113,113,0.22)',
    label: '#FFD7D7',
  },
};

function getFrameStyle(mode) {
  const key = String(mode || '').toLowerCase();
  return FRAME_STYLE[key] || null;
}

function normalizeDeltaMils(value) {
  if (!Number.isFinite(Number(value))) return 0;
  return ((((Number(value) + 3200) % 6400) + 6400) % 6400) - 3200;
}

function formatMils4(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return String(((Math.round(Number(value)) % 6400) + 6400) % 6400).padStart(4, '0');
}

function formatSignedMeters(value) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  const n = Math.round(Number(value));
  return n > 0 ? `+${n}` : String(n);
}

function formatCenterCheck(check) {
  if (!check) return '—';
  const distance = Number.isFinite(Number(check.distanceMeters)) ? Math.round(Number(check.distanceMeters)) : null;
  const right = formatSignedMeters(check.rightMeters);
  const along = formatSignedMeters(check.alongMeters);
  return distance == null ? '—' : `${distance}m R ${right} A ${along}`;
}

function formatTransitionSide(value) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  const n = Math.round(Number(value));
  if (n === 0) return 'ไม่แก้ 0';
  return `${n < 0 ? 'ซ้าย' : 'ขวา'} ${Math.abs(n)}`;
}

function formatTransitionRange(value) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  const n = Math.round(Number(value));
  if (n === 0) return 'ระยะ 0';
  const side = n > 0 ? 'เพิ่ม' : 'ลด';
  return `${side} ${Math.abs(n)}`;
}

export default function M17Board({
  guns = [],
  targetAlong,
  targetRight,
  indexMils,
  indexLabel = 'AOL',
  hotPlot = false,
  aimpoints = [],
  impactLine = null,
  targetAttitudeMils = null,
  showAdjustLinks = false,
  bursts = [],
  editableBurstMode = false,
  onBurstChange = null,
  snapMeters = 5,
  gridMeters = 5,
  zoomLevel = 1,
  frameLabel = 'OTL',
  showGridSpacingLabel = true,
  plotColorMode = null,
  showFrameRail = false,
  frameRailMeters = 100,
  frameRails = null,
  onZoomChange = null,
  minZoom = 0.6,
  maxZoom = 3,
  showIndexMarker = true,
  showIndexLabel = true,
  showFrameRailLabels = true,
  showActiveRailAngleLabel = false,
  gunLabelBadge = false,
  deconflictLabels = false,
  adjustLinkColor = null,
  adjustLinkGlow = false,
  inactivePairOpacity = 0.15,
}) {
  const uid = useMemo(() => Math.random().toString(36).slice(2), []);
  const [hoverAdjustIndex, setHoverAdjustIndex] = useState(null);
  const [hoverGunIndex, setHoverGunIndex] = useState(null);
  const [hoverBurstIndex, setHoverBurstIndex] = useState(null);
  const [hoverPairKey, setHoverPairKey] = useState(null);
  const [focusedRailKey, setFocusedRailKey] = useState(null);
  const [dragBurst, setDragBurst] = useState(null);
  const activeFrameStyle = getFrameStyle(plotColorMode);
  const plottedPointColor = activeFrameStyle?.point || C.targetAttitude;
  const plottedPointStroke = activeFrameStyle?.pointStroke || '#ffd6d6';
  const plottedPointFill = activeFrameStyle?.pointFill || 'rgba(255,45,45,0.10)';
  const plottedPointFillStrong = activeFrameStyle?.pointFillStrong || 'rgba(255,45,45,0.16)';
  const frameRailColor = activeFrameStyle?.rail || C.gunHot;
  const railMeters = Math.max(1, Number(frameRailMeters) || 100);
  const visibleFrameRails = useMemo(() => {
    const rails = Array.isArray(frameRails) && frameRails.length > 0
      ? frameRails
      : (showFrameRail && activeFrameStyle ? [{ mode: plotColorMode, deltaMils: 0, meters: railMeters }] : []);
    return rails
      .map((rail, index) => {
        const mode = String(rail?.mode || '').toLowerCase();
        const style = getFrameStyle(mode);
        if (!style) return null;
        return {
          key: rail?.id || `${mode}-${index}`,
          mode,
          label: rail?.label || mode.toUpperCase(),
          angleMils: Number.isFinite(Number(rail?.angleMils)) ? normalizeDeltaMils(rail.angleMils) : null,
          deltaMils: normalizeDeltaMils(rail?.deltaMils),
          meters: Math.max(1, Number(rail?.meters) || railMeters),
          style: {
            ...style,
            ...(rail?.color ? { rail: rail.color, point: rail.color, label: rail.color } : {}),
            ...(rail?.glowColor ? { railGlow: rail.glowColor } : {}),
          },
          active: Boolean(rail?.active),
          onActivate: typeof rail?.onActivate === 'function' ? rail.onActivate : null,
        };
      })
      .filter(Boolean);
  }, [activeFrameStyle, frameRails, plotColorMode, railMeters, showFrameRail]);
  const maxFrameRailMeters = visibleFrameRails.reduce((max, rail) => Math.max(max, rail.meters), 0);
  const activeFrameRail = visibleFrameRails.find((rail) => rail.active) || null;

  // All points in board frame: bx = right-of-index, by = along-index (front)
  const gunPts = useMemo(() => (guns || []).map(g => ({
    ...g,
    bx: -(g.lateralOffset || 0),
    by: g.rangeOffset || 0,
    pairKey: String(g.pairKey ?? g.plotKey ?? g.dragId ?? g.gun),
  })), [guns]);

  const aimPts = useMemo(() => (aimpoints || []).map((p, index) => ({
    ...p,
    bx: Number(p.right ?? p.bx ?? 0),
    by: Number(p.along ?? p.by ?? 0),
    label: p.label ?? p.gun ?? index + 1,
    radius: Number(p.radius) || 0,
    visible: p.visible !== false,
    pairKey: String(p.pairKey ?? p.dragId ?? p.gun ?? index + 1),
  })), [aimpoints]);
  const burstPts = useMemo(() => (bursts || []).map((p, index) => ({
    ...p,
    bx: Number(p.right ?? p.bx ?? 0),
    by: Number(p.along ?? p.by ?? 0),
    label: p.label ?? p.gun ?? index + 1,
    radius: Number(p.radius) || 0,
    visible: p.visible !== false,
    pairKey: String(p.pairKey ?? p.dragId ?? p.gun ?? index + 1),
  })), [bursts]);

  const aimPointByPairKey = useMemo(() => new Map(
    aimPts.map((point) => [point.pairKey, point])
  ), [aimPts]);

  const hasTarget = targetAlong != null && targetRight != null;

  const fmtLateral = (v) => {
    const n = Math.round(Number(v) || 0);
    if (n === 0) return '0m';
    return `${n > 0 ? 'ซ้าย' : 'ขวา'} ${Math.abs(n)}m`;
  };
  const fmtRange = (v) => {
    const n = Math.round(Number(v) || 0);
    if (n === 0) return '0m';
    return `${n > 0 ? 'เพิ่ม' : 'ลด'} ${Math.abs(n)}m`;
  };
  const fmtGunRange = (v) => {
    const n = Math.round(Number(v) || 0);
    if (n === 0) return '0m';
    return `${n > 0 ? 'หน้า' : 'หลัง'} ${Math.abs(n)}m`;
  };

  // Fit the plotting board around the gun offset area. The target can be far
  // beyond the board; keeping it out of the scale preserves readable 5m cells.
  const { scale, viewR } = useMemo(() => {
    const allPts = [
      ...gunPts.map(p => Math.hypot(p.bx, p.by)),
      ...aimPts.map(p => Math.hypot(p.bx, p.by) + (p.radius || 0)),
      ...burstPts.map(p => Math.hypot(p.bx, p.by) + (p.radius || 0)),
    ];
    if (impactLine?.start) allPts.push(Math.hypot(impactLine.start.right || 0, impactLine.start.along || 0));
    if (impactLine?.end) allPts.push(Math.hypot(impactLine.end.right || 0, impactLine.end.along || 0));
    if (maxFrameRailMeters > 0) allPts.push(maxFrameRailMeters);
    const maxR = Math.ceil((Math.max(60, ...allPts) * 1.25) / 25) * 25;
    const zoom = Math.min(3, Math.max(0.6, Number(zoomLevel) || 1));
    const viewR = maxR / zoom;
    const usable = DISK_R - 22;
    return { scale: usable / viewR, viewR };
  }, [aimPts, burstPts, gunPts, impactLine, maxFrameRailMeters, zoomLevel]);

  const grid = Math.max(1, Number(gridMeters) || 5);
  const majorGrid = grid * 5;

  // Canvas conversion: board (bx, by) → canvas (cx, cy)
  const tc = (bx, by) => ({ cx: CX + bx * scale, cy: CY - by * scale });
  const labelPlacements = useMemo(() => {
    const labels = [
      ...gunPts.map((point) => ({
        id: `gun:${point.pairKey}`,
        pairKey: point.pairKey,
        text: point.plotLabel ?? point.label ?? point.gun,
        anchorX: CX + point.bx * scale,
        anchorY: CY - point.by * scale,
        ...(gunLabelBadge ? { width: 16, height: 16 } : {}),
      })),
      ...aimPts.filter((point) => point.visible).map((point) => ({
        id: `aim:${point.pairKey}`,
        pairKey: point.pairKey,
        text: point.label,
        anchorX: CX + point.bx * scale,
        anchorY: CY - point.by * scale,
      })),
      ...burstPts.filter((point) => point.visible).map((point) => ({
        id: `burst:${point.pairKey}`,
        pairKey: point.pairKey,
        text: point.label,
        anchorX: CX + point.bx * scale,
        anchorY: CY - point.by * scale,
      })),
    ];
    const placed = deconflictLabels ? layoutM17Labels(labels) : labels.map((label) => ({
      ...label,
      x: label.anchorX,
      y: label.anchorY + 12,
      displaced: false,
    }));
    return new Map(placed.map((label) => [label.id, label]));
  }, [aimPts, burstPts, deconflictLabels, gunLabelBadge, gunPts, scale]);
  const pairOpacity = (pairKey) => (
    hoverPairKey == null || String(pairKey) === String(hoverPairKey)
      ? 1
      : inactivePairOpacity
  );
  const enterPair = (pairKey) => setHoverPairKey(String(pairKey));
  const leavePair = (pairKey) => setHoverPairKey((current) => (
    String(current) === String(pairKey) ? null : current
  ));
  const renderPointLabel = ({ id, pairKey, text, color, fontSize = 9, badge = false }) => {
    const placement = labelPlacements.get(id);
    if (!placement) return null;
    return (
      <g
        onMouseEnter={() => enterPair(pairKey)}
        onMouseLeave={() => leavePair(pairKey)}
      >
        {placement.displaced && (
          <line
            x1={placement.anchorX}
            y1={placement.anchorY}
            x2={placement.x}
            y2={placement.y - (badge ? 7.4 : 3)}
            stroke={color}
            strokeWidth={0.55}
            opacity={0.72}
            pointerEvents="none"
          />
        )}
        {badge && (
          <circle
            cx={placement.x}
            cy={placement.y}
            r={7.4}
            fill="rgba(1,5,2,0.94)"
            stroke={color}
            strokeWidth={1.15}
            pointerEvents="none"
          />
        )}
        <rect
          x={placement.x - Math.max(7, String(text ?? '').length * 3.2)}
          y={placement.y - 7}
          width={Math.max(14, String(text ?? '').length * 6.4)}
          height={13}
          fill="rgba(255,255,255,0.001)"
        />
        <text
          x={placement.x}
          y={placement.y}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={color}
          fontSize={fontSize}
          fontWeight="bold"
          fontFamily="var(--font-family-numeric)"
          pointerEvents="none"
        >{text}</text>
      </g>
    );
  };
  const snapFrame = (bx, by) => {
    const snap = Math.max(1, Number(snapMeters) || 5);
    return {
      bx: Math.round((Number(bx) || 0) / snap) * snap,
      by: Math.round((Number(by) || 0) / snap) * snap,
    };
  };
  const eventToFrame = (event) => {
    const svg = event.currentTarget.closest('svg');
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * SZ;
    const y = ((event.clientY - rect.top) / rect.height) * SZ;
    return snapFrame((x - CX) / scale, (CY - y) / scale);
  };
  const handleWheel = (event) => {
    if (typeof onZoomChange !== 'function') return;
    event.preventDefault();
    event.stopPropagation();
    const lower = Math.min(Number(minZoom) || 0.6, Number(maxZoom) || 3);
    const upper = Math.max(Number(minZoom) || 0.6, Number(maxZoom) || 3);
    const current = Math.min(upper, Math.max(lower, Number(zoomLevel) || 1));
    const factor = event.deltaY < 0 ? 1.12 : (1 / 1.12);
    const next = Math.min(upper, Math.max(lower, Number((current * factor).toFixed(3))));
    if (next !== current) onZoomChange(next);
  };
  const emitBurst = (gun, frame) => {
    if (!gun || !frame || typeof onBurstChange !== 'function') return;
    onBurstChange(gun, {
      range: Math.round(frame.by),
      lateral: Math.round(-frame.bx),
    });
  };
  const startBurstDrag = (event, point) => {
    const gun = point && typeof point === 'object' ? (point.dragId ?? point.gun) : point;
    if (!editableBurstMode || !gun || point?.interactive === false) return;
    if (event.button !== 2 && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const frame = eventToFrame(event);
    setDragBurst({ gun, frame });
    emitBurst(gun, frame);
  };
  const moveBurstDrag = (event) => {
    if (!dragBurst) return;
    event.preventDefault();
    const frame = eventToFrame(event);
    setDragBurst((current) => (current ? { ...current, frame } : current));
    emitBurst(dragBurst.gun, frame);
  };
  const endBurstDrag = (event) => {
    if (!dragBurst) return;
    event.preventDefault();
    const frame = eventToFrame(event) || dragBurst.frame;
    emitBurst(dragBurst.gun, frame);
    setDragBurst(null);
  };

  // Grid lines (clipped to disk)
  const gridLines = useMemo(() => {
    const n = Math.min(80, Math.ceil(DISK_R / (grid * scale)) + 1);
    const lines = [];
    for (let i = -n; i <= n; i++) {
      const d = i * grid * scale;
      lines.push({ type: 'h', d, i });
      lines.push({ type: 'v', d, i });
    }
    return lines;
  }, [grid, scale]);

  const rangeRings = useMemo(() => {
    const maxRing = Math.ceil(viewR / majorGrid) * majorGrid;
    const rings = [];
    for (let meters = majorGrid; meters <= maxRing; meters += majorGrid) {
      rings.push(meters);
    }
    return rings;
  }, [majorGrid, viewR]);

  const axisLabels = useMemo(() => {
    const maxLabel = Math.ceil(viewR / majorGrid) * majorGrid;
    const labels = [];
    for (let meters = -maxLabel; meters <= maxLabel; meters += majorGrid) {
      if (meters !== 0) labels.push(meters);
    }
    return labels;
  }, [majorGrid, viewR]);

  return (
    <svg
      viewBox={`0 0 ${SZ} ${SZ}`}
      className="h-full w-full select-none"
      aria-label="M17 plotting board"
      onWheel={handleWheel}
      onContextMenu={(event) => {
        if (editableBurstMode) event.preventDefault();
      }}
      onMouseMove={moveBurstDrag}
      onMouseUp={endBurstDrag}
      onMouseLeave={endBurstDrag}
    >
      <defs>
        <clipPath id={`disk-${uid}`}>
          <circle cx={CX} cy={CY} r={DISK_R} />
        </clipPath>
        <radialGradient id={`disk-grd-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0d1e13" />
          <stop offset="100%" stopColor="#08120c" />
        </radialGradient>
      </defs>

      {/* Outer ring */}
      <circle cx={CX} cy={CY} r={DISK_R + 10} fill="#101e14" stroke="#1a3020" strokeWidth={1} />
      {/* Mil graduation ring */}
      <circle cx={CX} cy={CY} r={DISK_R + 5} fill="none" stroke="#162c1e" strokeWidth={8} />
      {/* Mil tick marks */}
      {Array.from({ length: 64 }, (_, i) => {
        const milAngle = (i * 100 / 6400) * 2 * Math.PI;
        const major = i % 16 === 0;
        const r0 = DISK_R + 2;
        const r1 = DISK_R + (major ? 9 : 5);
        return (
          <line key={i}
            x1={CX + Math.sin(milAngle) * r0}
            y1={CY - Math.cos(milAngle) * r0}
            x2={CX + Math.sin(milAngle) * r1}
            y2={CY - Math.cos(milAngle) * r1}
            stroke={major ? '#2e5238' : '#1e3828'}
            strokeWidth={major ? 1.5 : 0.8}
          />
        );
      })}
      {/* Disk background */}
      <circle cx={CX} cy={CY} r={DISK_R} fill={`url(#disk-grd-${uid})`} />

      {/* Grid lines (clipped) */}
      <g clipPath={`url(#disk-${uid})`}>
        {gridLines.map((line, idx) => {
          const axis = line.i === 0;
          const major = axis || line.i % 5 === 0;
          if (line.type === 'h') {
            return (
              <line key={idx}
                x1={0} y1={CY - line.d}
                x2={SZ} y2={CY - line.d}
                stroke={major ? C.gridMajor : C.grid}
                strokeWidth={axis ? 1 : major ? 0.75 : 0.35}
              />
            );
          }
          return (
            <line key={idx}
              x1={CX + line.d} y1={0}
              x2={CX + line.d} y2={SZ}
              stroke={major ? C.gridMajor : C.grid}
              strokeWidth={axis ? 1 : major ? 0.75 : 0.35}
            />
          );
        })}

        {/* Circular range rings */}
        {rangeRings.map(meters => {
          const r = meters * scale;
          if (r > DISK_R + 5) return null;
          return (
            <circle key={meters} cx={CX} cy={CY} r={r}
              fill="none" stroke={C.ring} strokeWidth={0.5} strokeDasharray="2 4"
            />
          );
        })}

        {/* 25m grid labels along the AOL axis */}
        {axisLabels.map((meters) => {
          const y = CY - meters * scale;
          if (y < CY - DISK_R + 12 || y > CY + DISK_R - 6) return null;
          return (
            <text
              key={meters}
              x={CX + 5}
              y={y + 3}
              fill={C.text}
              fontSize="8"
              fontFamily="var(--font-family-numeric)"
              opacity={0.75}
            >{Math.abs(meters)}</text>
          );
        })}

        {/* Index line (AOL center line) */}
        <line x1={CX} y1={0} x2={CX} y2={SZ}
          stroke={C.indexLine} strokeWidth={1} strokeDasharray="6 3" />

        {visibleFrameRails.map((rail) => {
          const deltaRad = rail.deltaMils * (2 * Math.PI / 6400);
          const unitRight = Math.sin(deltaRad);
          const unitAlong = Math.cos(deltaRad);
          const edgeMeters = DISK_R / scale;
          const endMeters = Math.min(rail.meters, Math.max(1, edgeMeters - 1));
          const start = tc(unitRight * edgeMeters, unitAlong * edgeMeters);
          const end = tc(unitRight * endMeters, unitAlong * endMeters);
          const emphasized = rail.active || focusedRailKey === rail.key;
          const glowOpacity = emphasized ? 0.46 : 0.10;
          const railOpacity = emphasized ? 1 : 0.26;
          return (
            <g
              key={rail.key}
              role={rail.onActivate ? 'button' : undefined}
              tabIndex={rail.onActivate ? 0 : undefined}
              aria-pressed={rail.onActivate ? rail.active : undefined}
              aria-label={rail.onActivate ? `เลือกแกน ${rail.label}` : undefined}
              onClick={rail.onActivate || undefined}
              onFocus={rail.onActivate ? () => setFocusedRailKey(rail.key) : undefined}
              onBlur={rail.onActivate ? () => setFocusedRailKey((current) => (current === rail.key ? null : current)) : undefined}
              onKeyDown={rail.onActivate ? (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                rail.onActivate();
              } : undefined}
              style={rail.onActivate ? { cursor: 'pointer', outline: 'none' } : undefined}
            >
              {rail.onActivate && (
                <line
                  x1={start.cx}
                  y1={start.cy}
                  x2={end.cx}
                  y2={end.cy}
                  stroke="rgba(255,255,255,0.001)"
                  strokeWidth={14}
                  strokeLinecap="round"
                />
              )}
              <line
                x1={start.cx}
                y1={start.cy}
                x2={end.cx}
                y2={end.cy}
                stroke={rail.style.railGlow}
                strokeWidth={5}
                strokeLinecap="round"
                opacity={glowOpacity}
              />
              <line
                x1={start.cx}
                y1={start.cy}
                x2={end.cx}
                y2={end.cy}
                stroke={rail.style.rail}
                strokeWidth={emphasized ? 2 : 1.55}
                strokeLinecap="round"
                opacity={railOpacity}
              />
              {showFrameRailLabels && (
                <text
                  x={end.cx + unitRight * 10}
                  y={end.cy - unitAlong * 10}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={rail.style.label}
                  fontSize="8"
                  fontWeight="bold"
                  fontFamily="var(--font-family-numeric)"
                  opacity={emphasized ? 1 : 0.72}
                  pointerEvents="none"
                >{rail.label}</text>
              )}
            </g>
          );
        })}

      </g>

      {/* Linear target axis */}
      {impactLine?.start && impactLine?.end && (() => {
        const p1 = tc(impactLine.start.right || 0, impactLine.start.along || 0);
        const p2 = tc(impactLine.end.right || 0, impactLine.end.along || 0);
        const dx = p2.cx - p1.cx;
        const dy = p2.cy - p1.cy;
        const len = Math.hypot(dx, dy) || 1;
        const halfLine = DISK_R + 8;
        const midX = (p1.cx + p2.cx) / 2;
        const midY = (p1.cy + p2.cy) / 2;
        const x1 = midX - (dx / len) * halfLine;
        const y1 = midY - (dy / len) * halfLine;
        const x2 = midX + (dx / len) * halfLine;
        const y2 = midY + (dy / len) * halfLine;
        const normalX = -dy / len;
        const normalY = dx / len;
        const angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
        const readableAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;
        const labelAnchorX = x2;
        const labelAnchorY = y2;
        const labelX = labelAnchorX + normalX * 12 - (dx / len) * 42;
        const labelY = labelAnchorY + normalY * 12 - (dy / len) * 42;
        return (
          <g>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={C.targetAttitude}
              strokeWidth={0.9}
            />
            <text
              x={labelX + normalX * 8}
              y={labelY + normalY * 8}
              transform={`rotate(${readableAngle} ${labelX + normalX * 8} ${labelY + normalY * 8})`}
              textAnchor="middle"
              pointerEvents="none"
              fill={C.targetAttitude}
              fontSize="9"
              fontWeight="bold"
              fontFamily="var(--font-family-numeric)"
            >
              {`Target Attitude : ${targetAttitudeMils ?? '—'}`}
            </text>
          </g>
        );
      })()}

      <g clipPath={`url(#disk-${uid})`}>

        {/* Gun-to-target dashed lines */}
        {hasTarget && gunPts.map((g, i) => {
          const gp = tc(g.bx, g.by);
          const tp = tc(targetRight, targetAlong);
          return (
            <line key={i}
              x1={gp.cx} y1={gp.cy}
              x2={tp.cx} y2={tp.cy}
              stroke={C.targetLine}
              strokeWidth={0.8}
              strokeDasharray="3 4"
              opacity={pairOpacity(g.pairKey)}
            />
          );
        })}

        {/* Linear adjust vectors: current plotted burst (2) to desired aimpoint (3) */}
        {showAdjustLinks && gunPts.map((g, i) => {
          const ap = aimPointByPairKey.get(g.pairKey) || aimPts[i];
          if (!ap) return null;
          const gp = tc(g.bx, g.by);
          const tp = tc(ap.bx, ap.by);
          const linkColor = g.adjustLinkColor || ap.adjustLinkColor || adjustLinkColor || C.aimpoint;
          return (
            <g key={`adj-${g.pairKey || i}`} opacity={pairOpacity(g.pairKey)}>
              {adjustLinkGlow && (
                <line
                  x1={gp.cx}
                  y1={gp.cy}
                  x2={tp.cx}
                  y2={tp.cy}
                  stroke={linkColor}
                  strokeWidth={3.4}
                  opacity={0.22}
                />
              )}
              <line
                x1={gp.cx}
                y1={gp.cy}
                x2={tp.cx}
                y2={tp.cy}
                stroke={linkColor}
                strokeWidth={adjustLinkGlow ? 1.05 : 0.55}
                opacity={adjustLinkGlow ? 1 : 0.55}
              />
            </g>
          );
        })}

        {/* Linear aimpoints */}
        {aimPts.map((p, i) => {
          if (!p.visible) return null;
          const { cx, cy } = tc(p.bx, p.by);
          const r = 1.6;
          const pointColor = p.color || C.aimpoint;
          const pointStroke = p.strokeColor || pointColor;
          const radiusFill = p.radiusFill || C.aimpointFill;
          const radiusStroke = p.radiusStroke || pointColor;
          return (
            <g
              key={`ap-${p.pairKey || i}`}
              opacity={pairOpacity(p.pairKey)}
              onMouseEnter={() => enterPair(p.pairKey)}
              onMouseLeave={() => leavePair(p.pairKey)}
            >
              {p.radius > 0 && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={p.radius * scale}
                  fill={radiusFill}
                  stroke={radiusStroke}
                  strokeWidth={0.6}
                  strokeDasharray="2 3"
                  opacity={0.8}
                />
              )}
              <circle cx={cx} cy={cy} r={r} fill={pointColor} stroke={pointStroke} strokeWidth={0.8} />
              {renderPointLabel({
                id: `aim:${p.pairKey}`,
                pairKey: p.pairKey,
                text: p.label,
                color: p.labelColor || pointColor,
              })}
            </g>
          );
        })}

        {/* Editable Special Sheaf burst points */}
        {burstPts.map((p, i) => {
          if (!p.visible) return null;
          const { cx, cy } = tc(p.bx, p.by);
          const r = 2.2;
          const pointColor = p.color || plottedPointColor;
          const pointStroke = p.strokeColor || plottedPointStroke;
          const labelColor = p.labelColor || activeFrameStyle?.label || C.targetAttitude;
          const enter = () => {
            setHoverBurstIndex(i);
            enterPair(p.pairKey);
          };
          const leave = () => {
            setHoverBurstIndex((current) => (current === i ? null : current));
            leavePair(p.pairKey);
          };
          return (
            <g
              key={`burst-${p.pairKey || i}`}
              onMouseDown={(event) => startBurstDrag(event, p)}
              onMouseEnter={enter}
              onMouseLeave={leave}
              opacity={pairOpacity(p.pairKey)}
            >
              {p.radius > 0 && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={p.radius * scale}
                  fill={plottedPointFill}
                  stroke={pointColor}
                  strokeWidth={0.65}
                  strokeDasharray="2 3"
                />
              )}
              <circle cx={cx} cy={cy} r={r} fill={pointColor} stroke={pointStroke} strokeWidth={0.75} />
              <circle cx={cx} cy={cy} r={8} fill="rgba(255,255,255,0.001)" />
              {renderPointLabel({
                id: `burst:${p.pairKey}`,
                pairKey: p.pairKey,
                text: p.label,
                color: labelColor,
              })}
            </g>
          );
        })}

        {/* Guns */}
        {gunPts.map((g, i) => {
          const { cx, cy } = tc(g.bx, g.by);
          const isPri = g.isPrimaryGun;
          const r = isPri ? 1.5 : 1.2;
          const col = g.color || (isPri ? C.gunPrimary : C.gun);
          const label = g.plotLabel ?? g.label ?? g.gun;
          return (
            <g
              key={g.plotKey || i}
              onMouseDown={(event) => startBurstDrag(event, g)}
              onMouseEnter={() => enterPair(g.pairKey)}
              onMouseLeave={() => leavePair(g.pairKey)}
              opacity={pairOpacity(g.pairKey)}
            >
              <circle cx={cx} cy={cy} r={r} fill={col} stroke={col} strokeWidth={0.8} />
              {renderPointLabel({
                id: `gun:${g.pairKey}`,
                pairKey: g.pairKey,
                text: label,
                color: col,
                fontSize: gunLabelBadge ? 8.5 : 9,
                badge: gunLabelBadge,
              })}
            </g>
          );
        })}

      </g>

      {hoverBurstIndex != null && (() => {
        const p = burstPts[hoverBurstIndex];
        if (!p) return null;
        const { cx, cy } = tc(p.bx, p.by);
        const checks = p.centerChecks || {};
        const transition = p.transition || null;
        const hasTransition = Boolean(transition);
        const frameName = String(frameLabel || 'OTL').toUpperCase();
        const frameKey = frameName.toLowerCase();
        const previousBurst = transition?.fromId
          ? burstPts.find((point) => String(point.id) === String(transition.fromId))
          : null;
        const previousPoint = hasTransition
          ? (previousBurst || { bx: 0, by: 0, label: 'CENTER' })
          : null;
        const previousCanvas = previousPoint ? tc(previousPoint.bx, previousPoint.by) : null;
        const elbowCanvas = previousCanvas ? { cx, cy: previousCanvas.cy } : null;
        const transitionLine = hasTransition && previousPoint
          ? `${transition.display} | ${frameName}: ${formatTransitionSide(p.bx - previousPoint.bx)} | ${formatTransitionRange(p.by - previousPoint.by)}`
          : `${frameName}: ${formatCenterCheck(checks[frameKey] || p.centerCheck)}`;
        const anchorX = elbowCanvas ? (previousCanvas.cx + elbowCanvas.cx + cx) / 3 : cx;
        const anchorY = elbowCanvas ? (previousCanvas.cy + elbowCanvas.cy + cy) / 3 : cy;
        const boxW = hasTransition ? 224 : 164;
        const boxH = 28;
        const pointBlockers = [
          ...burstPts
            .filter((point) => point.visible)
            .map((point) => ({ ...tc(point.bx, point.by), r: 15 })),
          ...(previousCanvas ? [{ ...previousCanvas, r: 15 }] : []),
          ...(elbowCanvas ? [{ ...elbowCanvas, r: 12 }] : []),
        ];
        const guideLines = elbowCanvas ? [
          [previousCanvas.cx, previousCanvas.cy, elbowCanvas.cx, elbowCanvas.cy],
          [elbowCanvas.cx, elbowCanvas.cy, cx, cy],
        ] : [];
        const { x: boxX, y: boxY } = pickBoxNear(anchorX, anchorY, boxW, boxH, guideLines, pointBlockers);
        return (
          <g pointerEvents="none">
            {previousCanvas && elbowCanvas && (
              <>
                <polyline
                  points={`${previousCanvas.cx},${previousCanvas.cy} ${elbowCanvas.cx},${elbowCanvas.cy} ${cx},${cy}`}
                  fill="none"
                  stroke={frameRailColor}
                  strokeWidth={1}
                  strokeLinejoin="round"
                />
                <circle cx={previousCanvas.cx} cy={previousCanvas.cy} r={2.3} fill={plottedPointFill} stroke={frameRailColor} strokeWidth={0.7} />
                <circle cx={elbowCanvas.cx} cy={elbowCanvas.cy} r={1.4} fill={frameRailColor} />
                <circle cx={cx} cy={cy} r={3.1} fill={plottedPointFillStrong} stroke={plottedPointStroke} strokeWidth={0.75} />
              </>
            )}
            <rect x={boxX + 1.5} y={boxY + 2} width={boxW} height={boxH} rx={4} fill="#000000" opacity={0.28} />
            <rect x={boxX} y={boxY} width={boxW} height={boxH} rx={4} fill={C.tooltipBg} stroke={C.tooltipBorder} strokeWidth={0.65} opacity={0.97} />
            <text x={boxX + 8} y={boxY + 17} fill={hasTransition ? C.tooltipRange : C.tooltipMuted} fontSize="8.6" fontWeight="bold" fontFamily="var(--font-family-numeric)">
              {transitionLine}
            </text>
          </g>
        );
      })()}

      {showAdjustLinks && hoverAdjustIndex != null && (() => {
        const g = gunPts[hoverAdjustIndex];
        const ap = g ? (aimPointByPairKey.get(g.pairKey) || aimPts[hoverAdjustIndex]) : null;
        if (!g || !ap) return null;
        const gp = tc(g.bx, g.by);
        const tp = tc(ap.bx, ap.by);
        const corner = { cx: tp.cx, cy: gp.cy };
        const lateralAdjust = -(ap.bx - g.bx);
        const rangeAdjust = ap.by - g.by;
        const midX = (gp.cx + tp.cx) / 2;
        const midY = (gp.cy + tp.cy) / 2;
        const boxW = 122; const boxH = 56;
        const { x: boxX, y: boxY } = pickBoxNear(midX, midY, boxW, boxH, [
          [gp.cx, gp.cy, corner.cx, corner.cy],
          [corner.cx, corner.cy, tp.cx, tp.cy],
        ]);
        return (
          <g pointerEvents="none">
            <line x1={gp.cx} y1={gp.cy} x2={corner.cx} y2={corner.cy}
              stroke="rgba(255,255,255,0.82)" strokeWidth={0.5} />
            <line x1={corner.cx} y1={corner.cy} x2={tp.cx} y2={tp.cy}
              stroke="rgba(255,255,255,0.82)" strokeWidth={0.5} />
            <circle cx={corner.cx} cy={corner.cy} r={1.2} fill="rgba(255,255,255,0.9)" />
            <rect x={boxX + 1.5} y={boxY + 2} width={boxW} height={boxH} rx={4} fill="#000000" opacity={0.28} />
            <rect x={boxX} y={boxY} width={boxW} height={boxH} rx={4} fill={C.tooltipBg} stroke={C.tooltipBorder} strokeWidth={0.65} opacity={0.97} />
            <rect x={boxX} y={boxY} width={boxW} height={17} rx={4} fill={C.tooltipHeader} opacity={0.96} />
            <rect x={boxX + 5} y={boxY + 4} width={20} height={10} rx={2} fill="rgba(105,255,122,0.12)" stroke={C.tooltipBorder} strokeWidth={0.4} />
            <text x={boxX + 15} y={boxY + 12} textAnchor="middle" fill={C.tooltipBorder} fontSize="9" fontWeight="bold" fontFamily="var(--font-family-numeric)">{g.gun}</text>
            <text x={boxX + 30} y={boxY + 12} fill={C.tooltipMuted} fontSize="8.5" fontWeight="bold" fontFamily="var(--font-family-numeric)">ADJUST 2→3</text>
            <text x={boxX + 7} y={boxY + 31} fill={C.tooltipMuted} fontSize="8.5" fontWeight="bold" fontFamily="var(--font-family-numeric)">SIDE</text>
            <text x={boxX + boxW - 7} y={boxY + 31} textAnchor="end" fill={C.tooltipLateral} fontSize="10" fontWeight="bold" fontFamily="var(--font-family-numeric)">{fmtLateral(lateralAdjust)}</text>
            <line x1={boxX + 7} y1={boxY + 37} x2={boxX + boxW - 7} y2={boxY + 37} stroke={C.tooltipBorder} strokeWidth={0.35} opacity={0.28} />
            <text x={boxX + 7} y={boxY + 49} fill={C.tooltipMuted} fontSize="8.5" fontWeight="bold" fontFamily="var(--font-family-numeric)">RANGE</text>
            <text x={boxX + boxW - 7} y={boxY + 49} textAnchor="end" fill={C.tooltipRange} fontSize="10" fontWeight="bold" fontFamily="var(--font-family-numeric)">{fmtRange(rangeAdjust)}</text>
          </g>
        );
      })()}

      {showAdjustLinks && gunPts.map((g, i) => {
        const ap = aimPointByPairKey.get(g.pairKey) || aimPts[i];
        if (!ap) return null;
        const gp = tc(g.bx, g.by);
        const tp = tc(ap.bx, ap.by);
        const enter = () => {
          setHoverAdjustIndex(i);
          enterPair(g.pairKey);
        };
        const leave = () => {
          setHoverAdjustIndex((current) => (current === i ? null : current));
          leavePair(g.pairKey);
        };
        return (
          <g key={`adj-hit-${i}`}>
            <line
              x1={gp.cx}
              y1={gp.cy}
              x2={tp.cx}
              y2={tp.cy}
              stroke="rgba(255,255,255,0.001)"
              strokeWidth={14}
              pointerEvents="stroke"
              onMouseEnter={enter}
              onMouseLeave={leave}
            />
            <circle
              cx={gp.cx}
              cy={gp.cy}
              r={7}
              fill="rgba(255,255,255,0.001)"
              onMouseEnter={enter}
              onMouseLeave={leave}
              onMouseDown={(event) => startBurstDrag(event, g)}
            />
            <circle
              cx={tp.cx}
              cy={tp.cy}
              r={7}
              fill="rgba(255,255,255,0.001)"
              onMouseEnter={enter}
              onMouseLeave={leave}
              onMouseDown={(event) => startBurstDrag(event, ap.gun)}
            />
          </g>
        );
      })}

      {editableBurstMode && gunPts.map((g, i) => {
        const gp = tc(g.bx, g.by);
        return (
          <circle
            key={`burst-gun-drag-hit-${i}`}
            cx={gp.cx}
            cy={gp.cy}
            r={12}
            fill="rgba(255,255,255,0.001)"
            onMouseDown={(event) => startBurstDrag(event, g)}
          />
        );
      })}

      {!showAdjustLinks && hoverGunIndex != null && (() => {
        const g = gunPts[hoverGunIndex];
        if (!g) return null;
        const gp = tc(g.bx, g.by);
        const primary = tc(0, 0);
        const offsetCorner = { cx: primary.cx, cy: gp.cy };
        const boxW = 126; const boxH = 56;
        const { x: boxX, y: boxY } = pickBoxNear(gp.cx, gp.cy, boxW, boxH, [
          [primary.cx, primary.cy, offsetCorner.cx, offsetCorner.cy],
          [offsetCorner.cx, offsetCorner.cy, gp.cx, gp.cy],
        ]);
        return (
          <g pointerEvents="none">
            <line x1={primary.cx} y1={primary.cy} x2={offsetCorner.cx} y2={offsetCorner.cy}
              stroke="rgba(255,255,255,0.82)" strokeWidth={0.5} />
            <line x1={offsetCorner.cx} y1={offsetCorner.cy} x2={gp.cx} y2={gp.cy}
              stroke="rgba(255,255,255,0.82)" strokeWidth={0.5} />
            <circle cx={primary.cx} cy={primary.cy} r={1.2} fill="rgba(255,255,255,0.9)" />
            <circle cx={offsetCorner.cx} cy={offsetCorner.cy} r={1.2} fill="rgba(255,255,255,0.9)" />
            <rect x={boxX + 1.5} y={boxY + 2} width={boxW} height={boxH} rx={4} fill="#000000" opacity={0.28} />
            <rect x={boxX} y={boxY} width={boxW} height={boxH} rx={4} fill={C.tooltipBg} stroke={C.tooltipBorder} strokeWidth={0.65} opacity={0.97} />
            <rect x={boxX} y={boxY} width={boxW} height={17} rx={4} fill={C.tooltipHeader} opacity={0.96} />
            <rect x={boxX + 5} y={boxY + 4} width={20} height={10} rx={2} fill="rgba(105,255,122,0.12)" stroke={C.tooltipBorder} strokeWidth={0.4} />
            <text x={boxX + 15} y={boxY + 12} textAnchor="middle" fill={C.tooltipBorder} fontSize="9" fontWeight="bold" fontFamily="var(--font-family-numeric)">{g.gun}</text>
            <text x={boxX + 30} y={boxY + 12} fill={C.tooltipMuted} fontSize="8.5" fontWeight="bold" fontFamily="var(--font-family-numeric)">ระยะลดเหลื่อม</text>
            <text x={boxX + 7} y={boxY + 31} fill={C.tooltipMuted} fontSize="8.5" fontWeight="bold" fontFamily="var(--font-family-numeric)">SIDE</text>
            <text x={boxX + boxW - 7} y={boxY + 31} textAnchor="end" fill={C.tooltipLateral} fontSize="10" fontWeight="bold" fontFamily="var(--font-family-numeric)">{fmtLateral(g.lateralOffset)}</text>
            <line x1={boxX + 7} y1={boxY + 37} x2={boxX + boxW - 7} y2={boxY + 37} stroke={C.tooltipBorder} strokeWidth={0.35} opacity={0.28} />
            <text x={boxX + 7} y={boxY + 49} fill={C.tooltipMuted} fontSize="8.5" fontWeight="bold" fontFamily="var(--font-family-numeric)">RANGE</text>
            <text x={boxX + boxW - 7} y={boxY + 49} textAnchor="end" fill={C.tooltipRange} fontSize="10" fontWeight="bold" fontFamily="var(--font-family-numeric)">{fmtGunRange(g.rangeOffset)}</text>
          </g>
        );
      })()}

      {!showAdjustLinks && gunPts.map((g, i) => {
        const gp = tc(g.bx, g.by);
        const enter = () => {
          setHoverGunIndex(i);
          enterPair(g.pairKey);
        };
        const leave = () => {
          setHoverGunIndex((current) => (current === i ? null : current));
          leavePair(g.pairKey);
        };
        return (
          <circle
            key={`gun-hit-${i}`}
            cx={gp.cx}
            cy={gp.cy}
            r={8}
            fill="rgba(255,255,255,0.001)"
            onMouseEnter={enter}
            onMouseLeave={leave}
          />
        );
      })}

      {/* Disk border */}
      <circle cx={CX} cy={CY} r={DISK_R} fill="none" stroke={C.border} strokeWidth={1} />

      {showActiveRailAngleLabel && activeFrameRail?.angleMils != null && (
        <text
          x={CX}
          y={12}
          textAnchor="middle"
          fill={activeFrameRail.style.label}
          fontSize="11"
          fontWeight="bold"
          fontFamily="var(--font-family-numeric)"
          pointerEvents="none"
        >{formatMils4(activeFrameRail.angleMils)}</text>
      )}

      {/* Plotting index marker at top of disk */}
      {showIndexMarker && (
        <line
          x1={CX} y1={CY - DISK_R + 24}
          x2={CX} y2={CY - DISK_R + 6}
          stroke={activeFrameStyle ? frameRailColor : (hotPlot ? C.gunHot : '#4a9a5a')} strokeWidth={2}
        />
      )}

      {/* Plotting index mil value */}
      {showIndexLabel && (
        <text x={CX} y={12}
          textAnchor="middle"
          fill={C.textBright} fontSize="11" fontFamily="var(--font-family-numeric)">
          {`${indexLabel} ${formatMils4(indexMils)}`}
        </text>
      )}

      {showGridSpacingLabel && (
        <text x={CX} y={SZ - 10}
          textAnchor="middle"
          fill="#ffffff" fontSize="10" fontWeight="bold" fontFamily="var(--font-family-numeric)"
          opacity={0.95}
        >{`1 SQ = ${Math.round(grid)} M`}</text>
      )}
    </svg>
  );
}
