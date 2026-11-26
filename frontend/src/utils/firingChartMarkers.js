export const OBSERVER_MARKER_COLOR = '#FFFFFF';
export const OBSERVER_MARKER_HALF_SIZE = 10;
export const OBSERVER_MARKER_DOT_RADIUS = 1;
export const OBSERVER_MARKER_SHAPE = 'OBSERVER_TRIANGLE';
export const DIMMED_FIRING_POINT_COLOR = 'rgba(148,163,184,0.38)';

export function getObserverTrianglePoints(x, y, halfSize = OBSERVER_MARKER_HALF_SIZE) {
  const centerX = Number(x);
  const centerY = Number(y);
  const requestedHalfSize = Number(halfSize);
  const safeHalfSize = Number.isFinite(requestedHalfSize) && requestedHalfSize > 0
    ? requestedHalfSize
    : OBSERVER_MARKER_HALF_SIZE;

  return [
    { x: centerX, y: centerY - safeHalfSize },
    { x: centerX - safeHalfSize, y: centerY + safeHalfSize },
    { x: centerX + safeHalfSize, y: centerY + safeHalfSize },
  ];
}

export function resolveDualFiringPointPlotColor({
  isActive,
  colorOverride,
  fallbackColor,
}) {
  if (!isActive) return DIMMED_FIRING_POINT_COLOR;
  return colorOverride || fallbackColor;
}
