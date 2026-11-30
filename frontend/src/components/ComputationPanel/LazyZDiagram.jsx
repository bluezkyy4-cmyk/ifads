import { expressRange10m } from '../../utils/military';

function roundTo(value, step = 1) {
  if (!Number.isFinite(Number(value))) return null;
  const rounded = Math.round(Number(value) / step) * step;
  const stepString = String(step);
  const decimals = stepString.includes('.') ? stepString.split('.')[1].length : 0;
  return Number(rounded.toFixed(decimals));
}

function formatSigned(value, step = 1) {
  const rounded = roundTo(value, step);
  if (rounded == null) return null;
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `${rounded}`;
  return '0';
}

function formatFixed(value, decimals = 1) {
  if (!Number.isFinite(Number(value))) return null;
  return Number(value).toFixed(decimals);
}

function escapeSvgText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLazyZModel(data) {
  const chtRg = data?.dhd?.range ?? 'CHG RG';
  const rangeAtAdjEl = data?.lazyZ?.rangeAtAdjEl == null
    ? 'Range At adj Elev'
    : expressRange10m(data.lazyZ.rangeAtAdjEl);
  const adjEl = data?.dhd?.el == null ? 'adj Elev' : `${Math.round(Number(data.dhd.el))}`;
  const firstTi = data?.dhd?.ti == null ? 'First Ti' : `${formatFixed(data.dhd.ti, 1)}`;
  const tiAtAdjEl = data?.lazyZ?.tiAtAdjEl == null ? 'Ti At adj Elev' : `${formatFixed(data.lazyZ.tiAtAdjEl, 1)}`;
  const rangeDiff = data?.lazyZ?.totalRangeCorrection == null ? 'Range At adj Elev - CHG RG' : `ΔRG ${formatSigned(data.lazyZ.totalRangeCorrection, 1)}`;
  const tiDiff = data?.lazyZ?.totalFuzeCorrection == null ? 'First Ti - Ti At adj Elev' : `ΔTI ${formatSigned(roundTo(data.lazyZ.totalFuzeCorrection, 0.1), 0.1)}`;

  const left = 20;
  const top = 18;
  const cellWidth = 342;
  const cellHeight = 132;
  const x1 = left + cellWidth / 2;
  const x2 = left + cellWidth * 1.5;
  const x3 = left + cellWidth * 2.5;
  const y1 = top + cellHeight / 2;
  const y2 = top + cellHeight * 1.5;
  const y3 = top + cellHeight * 2.5;
  const diagonalStartOffsetX = 88;
  const diagonalStartOffsetY = 26;
  const diagonalEndOffsetX = 88;
  const diagonalEndOffsetY = 30;
  const topDiagonalX1 = x1 + diagonalStartOffsetX;
  const topDiagonalY1 = y2 - diagonalStartOffsetY;
  const topDiagonalX2 = x2 - diagonalEndOffsetX;
  const topDiagonalY2 = y1 + diagonalEndOffsetY;
  const bottomDiagonalX1 = x2 + diagonalStartOffsetX;
  const bottomDiagonalY1 = y3 - diagonalStartOffsetY;
  const bottomDiagonalX2 = x3 - diagonalEndOffsetX;
  const bottomDiagonalY2 = y2 + diagonalEndOffsetY;
  const topDiagonalAngle = -(Math.atan2(topDiagonalY1 - topDiagonalY2, topDiagonalX2 - topDiagonalX1) * 180) / Math.PI;
  const bottomDiagonalAngle = -(Math.atan2(bottomDiagonalY1 - bottomDiagonalY2, bottomDiagonalX2 - bottomDiagonalX1) * 180) / Math.PI;

  return {
    chtRg,
    rangeAtAdjEl,
    adjEl,
    firstTi,
    tiAtAdjEl,
    rangeDiff,
    tiDiff,
    x1,
    x2,
    x3,
    y1,
    y2,
    y3,
    topDiagonalX1,
    topDiagonalY1,
    topDiagonalX2,
    topDiagonalY2,
    bottomDiagonalX1,
    bottomDiagonalY1,
    bottomDiagonalX2,
    bottomDiagonalY2,
    topDiagonalAngle,
    bottomDiagonalAngle,
  };
}

export function buildLazyZDiagramSvg(data) {
  const model = getLazyZModel(data);
  return `<svg viewBox="0 0 1070 452" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:100%;">
    <text x="${model.x2}" y="${model.y1}" text-anchor="middle" dominant-baseline="middle" fill="var(--fdc-yellow-accent)" font-size="44" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800">${escapeSvgText(model.rangeAtAdjEl)}</text>
    <text x="${model.x1}" y="${model.y2}" text-anchor="middle" dominant-baseline="middle" fill="var(--fdc-yellow-accent)" font-size="44" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800">${escapeSvgText(model.chtRg)}</text>
    <text x="${model.x2}" y="${model.y2}" text-anchor="middle" dominant-baseline="middle" fill="var(--fdc-yellow-accent)" font-size="44" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800">${escapeSvgText(model.adjEl)}</text>
    <text x="${model.x3}" y="${model.y2}" text-anchor="middle" dominant-baseline="middle" fill="var(--fdc-yellow-accent)" font-size="44" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800">${escapeSvgText(model.firstTi)}</text>
    <text x="${model.x2}" y="${model.y3}" text-anchor="middle" dominant-baseline="middle" fill="var(--fdc-yellow-accent)" font-size="44" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800">${escapeSvgText(model.tiAtAdjEl)}</text>
    <line x1="${model.topDiagonalX1}" y1="${model.topDiagonalY1}" x2="${model.topDiagonalX2}" y2="${model.topDiagonalY2}" stroke="#2b6f93" stroke-width="7" />
    <line x1="${model.x2}" y1="${model.y1 + 50}" x2="${model.x2}" y2="${model.y2 - 48}" stroke="#2b6f93" stroke-width="7" />
    <line x1="${model.x2}" y1="${model.y2 + 50}" x2="${model.x2}" y2="${model.y3 - 48}" stroke="#2b6f93" stroke-width="7" />
    <line x1="${model.bottomDiagonalX1}" y1="${model.bottomDiagonalY1}" x2="${model.bottomDiagonalX2}" y2="${model.bottomDiagonalY2}" stroke="#2b6f93" stroke-width="7" />
    <text x="${(model.topDiagonalX1 + model.topDiagonalX2) / 2 - 8}" y="${(model.topDiagonalY1 + model.topDiagonalY2) / 2 - 18}" fill="#e5e7eb" font-size="30" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800" text-anchor="middle" transform="rotate(${model.topDiagonalAngle} ${(model.topDiagonalX1 + model.topDiagonalX2) / 2 - 8} ${(model.topDiagonalY1 + model.topDiagonalY2) / 2 - 18})">${escapeSvgText(model.rangeDiff)}</text>
    <text x="${(model.bottomDiagonalX1 + model.bottomDiagonalX2) / 2 + 6}" y="${(model.bottomDiagonalY1 + model.bottomDiagonalY2) / 2 + 34}" fill="#e5e7eb" font-size="30" font-family="Chakra Petch, Noto Sans Thai, Tahoma, Arial, sans-serif" font-weight="800" text-anchor="middle" transform="rotate(${model.bottomDiagonalAngle} ${(model.bottomDiagonalX1 + model.bottomDiagonalX2) / 2 + 6} ${(model.bottomDiagonalY1 + model.bottomDiagonalY2) / 2 + 34})">${escapeSvgText(model.tiDiff)}</text>
  </svg>`;
}

export default function LazyZDiagram({ data }) {
  const model = getLazyZModel(data);

  return (
    <div className="lazy-z-diagram">
      <svg viewBox="0 0 1070 452" className="mx-auto h-[270px] w-full">
        <text x={model.x2} y={model.y1} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-yellow-accent)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.rangeAtAdjEl)}
        </text>
        <text x={model.x1} y={model.y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-yellow-accent)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.chtRg)}
        </text>
        <text x={model.x2} y={model.y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-yellow-accent)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.adjEl)}
        </text>
        <text x={model.x3} y={model.y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-yellow-accent)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.firstTi)}
        </text>
        <text x={model.x2} y={model.y3} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-yellow-accent)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.tiAtAdjEl)}
        </text>

        <line x1={model.topDiagonalX1} y1={model.topDiagonalY1} x2={model.topDiagonalX2} y2={model.topDiagonalY2} stroke="#2b6f93" strokeWidth="7" />
        <line x1={model.x2} y1={model.y1 + 50} x2={model.x2} y2={model.y2 - 48} stroke="#2b6f93" strokeWidth="7" />
        <line x1={model.x2} y1={model.y2 + 50} x2={model.x2} y2={model.y3 - 48} stroke="#2b6f93" strokeWidth="7" />
        <line x1={model.bottomDiagonalX1} y1={model.bottomDiagonalY1} x2={model.bottomDiagonalX2} y2={model.bottomDiagonalY2} stroke="#2b6f93" strokeWidth="7" />

        <text
          x={(model.topDiagonalX1 + model.topDiagonalX2) / 2 - 8}
          y={(model.topDiagonalY1 + model.topDiagonalY2) / 2 - 18}
          fill="#e5e7eb"
          fontSize="30" fontFamily="var(--font-family-numeric)"
          fontWeight="800"
          textAnchor="middle"
          transform={`rotate(${model.topDiagonalAngle} ${(model.topDiagonalX1 + model.topDiagonalX2) / 2 - 8} ${(model.topDiagonalY1 + model.topDiagonalY2) / 2 - 18})`}
        >
          {String(model.rangeDiff)}
        </text>
        <text
          x={(model.bottomDiagonalX1 + model.bottomDiagonalX2) / 2 + 6}
          y={(model.bottomDiagonalY1 + model.bottomDiagonalY2) / 2 + 34}
          fill="#e5e7eb"
          fontSize="30" fontFamily="var(--font-family-numeric)"
          fontWeight="800"
          textAnchor="middle"
          transform={`rotate(${model.bottomDiagonalAngle} ${(model.bottomDiagonalX1 + model.bottomDiagonalX2) / 2 + 6} ${(model.bottomDiagonalY1 + model.bottomDiagonalY2) / 2 + 34})`}
        >
          {String(model.tiDiff)}
        </text>
      </svg>
    </div>
  );
}
