export const FIRING_CHART_MIN_ZOOM = 0.5;
export const FIRING_CHART_MAX_ZOOM = 6;

export function clampFiringChartZoom(value) {
  const zoom = Number(value);
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(FIRING_CHART_MIN_ZOOM, Math.min(FIRING_CHART_MAX_ZOOM, zoom));
}

export function scaleFiringChartZoom(currentZoom, factor) {
  return clampFiringChartZoom(Number(currentZoom || 1) * Number(factor || 1));
}

export function pinchFiringChartZoom(startZoom, startDistance, currentDistance) {
  const origin = Number(startDistance);
  const distance = Number(currentDistance);
  if (!Number.isFinite(origin) || origin <= 0 || !Number.isFinite(distance) || distance <= 0) {
    return clampFiringChartZoom(startZoom);
  }
  return clampFiringChartZoom(Number(startZoom || 1) * (distance / origin));
}

export function panFiringChartViewport(basePan, deltaX, deltaY, cellSize) {
  const size = Number(cellSize);
  if (!Number.isFinite(size) || size <= 0) return { e: 0, n: 0 };
  return {
    e: Number(basePan?.e || 0) - Number(deltaX || 0) / size,
    n: Number(basePan?.n || 0) + Number(deltaY || 0) / size,
  };
}
