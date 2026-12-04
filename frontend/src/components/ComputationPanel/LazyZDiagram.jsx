import { buildLazyZDiagramSvg, getLazyZModel } from '../../utils/lazyZDiagram';

export { buildLazyZDiagramSvg };

export default function LazyZDiagram({ data }) {
  const model = getLazyZModel(data);
  const accessibleLabel = `Lazy Z: range ${model.chtRg}, adjusted range ${model.rangeAtAdjEl}, adjusted elevation ${model.adjEl}, time index ${model.firstTi}, adjusted time index ${model.tiAtAdjEl}`;

  return (
    <div className="lazy-z-diagram">
      <svg viewBox="0 0 1070 452" className="mx-auto h-[270px] w-full" role="img" aria-label={accessibleLabel}>
        <text x={model.x2} y={model.y1} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.rangeAtAdjEl)}
        </text>
        <text x={model.x1} y={model.y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.chtRg)}
        </text>
        <text x={model.x2} y={model.y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.adjEl)}
        </text>
        <text x={model.x3} y={model.y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.firstTi)}
        </text>
        <text x={model.x2} y={model.y3} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(model.tiAtAdjEl)}
        </text>

        <line x1={model.topDiagonalX1} y1={model.topDiagonalY1} x2={model.topDiagonalX2} y2={model.topDiagonalY2} stroke="var(--fdc-registration-diagram-line)" strokeWidth="7" />
        <line x1={model.x2} y1={model.y1 + 50} x2={model.x2} y2={model.y2 - 48} stroke="var(--fdc-registration-diagram-line)" strokeWidth="7" />
        <line x1={model.x2} y1={model.y2 + 50} x2={model.x2} y2={model.y3 - 48} stroke="var(--fdc-registration-diagram-line)" strokeWidth="7" />
        <line x1={model.bottomDiagonalX1} y1={model.bottomDiagonalY1} x2={model.bottomDiagonalX2} y2={model.bottomDiagonalY2} stroke="var(--fdc-registration-diagram-line)" strokeWidth="7" />

        <text
          x={(model.topDiagonalX1 + model.topDiagonalX2) / 2 - 8}
          y={(model.topDiagonalY1 + model.topDiagonalY2) / 2 - 18}
          fill="var(--fdc-registration-diagram-label)"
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
          fill="var(--fdc-registration-diagram-label)"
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
