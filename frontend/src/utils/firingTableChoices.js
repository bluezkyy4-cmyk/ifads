export function getFiringTableChoiceLabel(choice) {
  if (!choice) return '';
  return choice.weaponType ? `${choice.weaponType} / ${choice.charge}` : choice.charge;
}

function hasUsableTable(group, tableType) {
  const rowCount = group.rowCounts?.[tableType];
  if (rowCount == null) return group.tableTypes.includes(tableType);
  return Number(rowCount) > 0;
}

export function buildFiringTableChargeGroups(rows = [], options = {}) {
  const groups = new Map();

  for (const row of rows || []) {
    if (!row?.weaponType || !row?.charge) continue;
    const key = `${row.weaponType}__${row.charge}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        weaponType: row.weaponType,
        charge: row.charge,
        label: getFiringTableChoiceLabel(row),
        tableTypes: [],
        tableIds: {},
        rowCounts: {},
        rangeMetaByType: {},
      });
    }

    const group = groups.get(key);
    const tableType = String(row.tableType || '').toUpperCase();
    if (tableType && !group.tableTypes.includes(tableType)) {
      group.tableTypes.push(tableType);
    }
    if (tableType && row.id) {
      group.tableIds[tableType] = row.id;
    }
    if (tableType) {
      group.rowCounts[tableType] = Number.isFinite(Number(row.rowCount)) ? Number(row.rowCount) : null;
      if (row.rangeMeta) group.rangeMetaByType[tableType] = row.rangeMeta;
      if (tableType === 'F' && row.rangeMeta) Object.assign(group, row.rangeMeta);
    }
  }

  return Array.from(groups.values())
    .filter((group) => !options.primaryOnly || (hasUsableTable(group, 'F') && hasUsableTable(group, 'G')))
    .sort((a, b) => (
      a.weaponType.localeCompare(b.weaponType, undefined, { numeric: true })
      || a.charge.localeCompare(b.charge, undefined, { numeric: true })
    ))
    .map((group) => ({
      ...group,
      tableTypes: group.tableTypes.sort(),
    }));
}
