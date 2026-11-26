export function gunAssignmentKey(firingUnitId, gunNumber) {
  return `${String(firingUnitId || '')}:${Number(gunNumber) || 0}`;
}

function mappingLocation(mapping) {
  if (!mapping) return '';
  const unitName = mapping.firingUnit?.shortName
    || mapping.firingUnit?.unitName
    || mapping.firingUnit?.callSign
    || 'หน่วยยิง';
  const scenarioName = mapping.scenario?.name;
  return `${scenarioName ? `${scenarioName} · ` : ''}${unitName} · GUN #${mapping.gunNumber}`;
}

function assignmentUserName(assignment) {
  return assignment?.user?.displayName || assignment?.user?.username || 'Gun User';
}

export function buildGunAssignmentConfirmation({ targetAssignment, selectedUser, unitLabel, gunNumber }) {
  const targetLabel = `${unitLabel || 'หน่วยยิง'} · GUN #${gunNumber}`;
  if (!selectedUser) {
    return targetAssignment
      ? `ปลด ${assignmentUserName(targetAssignment)} ออกจาก ${targetLabel} หรือไม่?`
      : '';
  }
  const notices = [];
  if (selectedUser.mapping && gunAssignmentKey(selectedUser.mapping.firingUnitId, selectedUser.mapping.gunNumber)
    !== gunAssignmentKey(targetAssignment?.firingUnitId, targetAssignment?.gunNumber)) {
    notices.push(`ย้าย ${selectedUser.displayName || selectedUser.username} จาก ${mappingLocation(selectedUser.mapping)} มาที่ ${targetLabel}`);
  }
  if (targetAssignment && String(targetAssignment.user?.id || '') !== String(selectedUser.id)) {
    notices.push(`${assignmentUserName(targetAssignment)} ซึ่งอยู่ที่ ${targetLabel} จะถูกปลด`);
  }
  return notices.length ? `${notices.join('\n')}\n\nยืนยันการเปลี่ยน Gun User หรือไม่?` : '';
}
