function expressedRange(value) {
  return Number.isFinite(Number(value)) ? Math.round(Number(value) / 10) * 10 : null;
}

function rangeMetaForRows(rows = []) {
  const ranges = rows
    .map((row) => Number(row?.range))
    .filter(Number.isFinite);
  if (!ranges.length) return { minRange: null, maxRange: null, display: '—' };
  const minRange = Math.min(...ranges);
  const maxRange = Math.max(...ranges);
  return {
    minRange,
    maxRange,
    display: `${expressedRange(minRange)} - ${expressedRange(maxRange)}`,
  };
}

function buildFiringTableRangeMeta(rows = []) {
  const sourceRows = Array.isArray(rows) ? rows : [];
  const all = rangeMetaForRows(sourceRows);
  const low = rangeMetaForRows(sourceRows.filter((row) => String(row?.curve ?? '0').trim() === '0'));
  const high = rangeMetaForRows(sourceRows.filter((row) => String(row?.curve ?? '').trim() === '1'));
  return {
    minRange: all.minRange,
    maxRange: all.maxRange,
    rangeLabel: all.display,
    rangeByCurve: { low, high },
  };
}

module.exports = { buildFiringTableRangeMeta };

