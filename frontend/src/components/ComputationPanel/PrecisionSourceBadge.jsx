function formatElevation(value) {
  if (!Number.isFinite(Number(value))) return '—';
  return Number.isInteger(Number(value)) ? String(Number(value)) : Number(value).toFixed(1);
}

export function getPrecisionSourceBadgeMeta(source) {
  if (source == null) return null;

  if (typeof source === 'object' && source.type === 'TABLE_F') {
    const elevation = formatElevation(source.elevation);
    const elevationCell = Number.isInteger(Number(source.elevationCell))
      ? Number(source.elevationCell)
      : null;
    return {
      label: `TABLE F · EL ${elevation}`,
      title: elevationCell == null
        ? `คำนวณจาก Table F ที่ DHD Elevation ${elevation}`
        : `คำนวณจาก Table F ที่ DHD Elevation ${elevation} (อ้างอิง Elevation จาก Firing Sheet Cell ${elevationCell})`,
    };
  }

  const numericCell = Number(source);
  if (Number.isInteger(numericCell)) {
    return {
      label: `CELL ${numericCell}`,
      title: `อ้างอิง Firing Sheet Cell ${numericCell}`,
    };
  }

  const label = String(source).trim();
  return label ? { label, title: label } : null;
}

export default function PrecisionSourceBadge({ source = null, cell = null }) {
  const meta = getPrecisionSourceBadgeMeta(source ?? cell);
  if (!meta) return null;
  return (
    <span
      className="precision-registration-source-cell inline-flex max-w-full shrink-0 truncate whitespace-nowrap rounded-sm border border-fdc-grid/80 bg-fdc-black/70 px-1 py-0.5 font-numeric text-[10px] font-bold leading-none tracking-normal text-fdc-muted"
      title={meta.title}
    >
      {meta.label}
    </span>
  );
}
