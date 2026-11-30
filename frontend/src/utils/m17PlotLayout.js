const DEFAULT_OFFSETS = [
  [0, 0],
  [14, 0],
  [-14, 0],
  [0, -15],
  [0, 15],
  [22, -13],
  [-22, -13],
  [22, 13],
  [-22, 13],
  [32, 0],
  [-32, 0],
  [0, -28],
  [0, 28],
];

function estimateLabelWidth(text) {
  return Math.max(9, String(text ?? '').length * 5.8 + 4);
}

function boxesOverlap(left, right, gap = 3) {
  return Math.abs(left.x - right.x) < ((left.width + right.width) / 2) + gap
    && Math.abs(left.y - right.y) < ((left.height + right.height) / 2) + gap;
}

/**
 * Keeps plotted coordinates exact and only moves colliding SVG labels.
 * Input/output coordinates use the M17 SVG viewBox coordinate system.
 */
export function layoutM17Labels(labels = [], options = {}) {
  const min = Number.isFinite(Number(options.min)) ? Number(options.min) : 8;
  const max = Number.isFinite(Number(options.max)) ? Number(options.max) : 352;
  const height = Number.isFinite(Number(options.height)) ? Number(options.height) : 10;
  const offsets = Array.isArray(options.offsets) && options.offsets.length
    ? options.offsets
    : DEFAULT_OFFSETS;
  const placed = [];

  return [...labels]
    .sort((left, right) => (
      Number(left.anchorY) - Number(right.anchorY)
      || Number(left.anchorX) - Number(right.anchorX)
      || String(left.id).localeCompare(String(right.id))
    ))
    .map((label) => {
      const anchorX = Number(label.anchorX) || 0;
      const anchorY = Number(label.anchorY) || 0;
      const defaultX = Number.isFinite(Number(label.defaultX)) ? Number(label.defaultX) : anchorX;
      const defaultY = Number.isFinite(Number(label.defaultY)) ? Number(label.defaultY) : anchorY + 12;
      const width = Number.isFinite(Number(label.width)) ? Number(label.width) : estimateLabelWidth(label.text);
      const labelHeight = Number.isFinite(Number(label.height)) ? Number(label.height) : height;
      const candidates = offsets.map(([dx, dy]) => ({
        x: Math.max(min + width / 2, Math.min(max - width / 2, defaultX + dx)),
        y: Math.max(min + labelHeight / 2, Math.min(max - labelHeight / 2, defaultY + dy)),
        width,
        height: labelHeight,
      }));
      const chosen = candidates.find((candidate) => !placed.some((item) => boxesOverlap(candidate, item)))
        || candidates[candidates.length - 1];
      const result = {
        ...label,
        ...chosen,
        anchorX,
        anchorY,
        displaced: Math.hypot(chosen.x - defaultX, chosen.y - defaultY) > 3,
      };
      placed.push(result);
      return result;
    });
}

