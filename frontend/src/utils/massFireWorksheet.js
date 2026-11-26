const COMPUTED_VALUE_KEYS = [
  'newOtlDir',
  'newChartRange',
  'newAdjRange',
  'newTableFRange',
  'newChtDf',
  'newDrift',
  'newEl',
  'newQe',
  'newDf',
  'newFsCorr',
  'newFsToFire',
  'hobCorr',
  'totalSite',
  'adjSite',
  'adjQe',
  'isTimeRound',
];

export function buildMassFireDisplayRows(rows = [], minimumRows = 13) {
  const source = Array.isArray(rows) ? rows : [];
  const minimum = Number.isInteger(minimumRows) && minimumRows > 0 ? minimumRows : 13;
  if (source.length >= minimum) return source;
  return [
    ...source,
    ...Array.from({ length: minimum - source.length }, (_, index) => ({
      key: `empty:${source.length + index}`,
      kind: 'EMPTY',
      roundId: null,
      cells: {},
      empty: true,
    })),
  ];
}

export function buildMassFireComputedValues(entry = {}) {
  if (entry?.newDf == null || entry?.newQe == null) return null;
  return Object.fromEntries(COMPUTED_VALUE_KEYS.map((key) => [
    key,
    key === 'isTimeRound'
      ? entry?.[key] === true
      : entry?.[key] == null || entry?.[key] === ''
        ? null
        : Number(entry[key]),
  ]));
}

export function isMassFireMemberOrder(fireOrder = {}) {
  return Boolean(fireOrder?.massFire?.groupId)
    && String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER';
}
