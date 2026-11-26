import React from 'react';
import { gunAssignmentKey } from '../../utils/gunUserAssignments';

function userLabel(user) {
  const identity = [user.displayName, user.username ? `@${user.username}` : ''].filter(Boolean).join(' · ');
  if (!user.mapping) return identity;
  const unitName = user.mapping.firingUnit?.shortName
    || user.mapping.firingUnit?.unitName
    || user.mapping.firingUnit?.callSign
    || 'UNIT';
  const scenarioName = user.mapping.scenario?.name;
  return `${identity} — ${scenarioName ? `${scenarioName} / ` : ''}${unitName} / GUN #${user.mapping.gunNumber}`;
}

export default function GunUserAssignmentSelect({
  firingUnitId,
  gunNumber,
  unitLabel,
  users = [],
  assignment = null,
  canAssign = false,
  disabled = false,
  busy = false,
  onAssign,
  compact = false,
}) {
  const selectedUserId = assignment?.user?.id || '';
  const selectedUserAvailable = users.some((user) => String(user.id) === String(selectedUserId));
  const controlLabel = `Gun User ${unitLabel || 'Firing Unit'} GUN #${gunNumber}`;

  if (!canAssign) {
    return (
      <div className={`gun-user-assignment-readonly ${compact ? 'is-compact' : ''}`} title={controlLabel}>
        <span className="gun-user-assignment-label">GUN USER</span>
        <span>{assignment?.user?.displayName || assignment?.user?.username || 'ไม่กำหนด'}</span>
      </div>
    );
  }

  return (
    <div className={`gun-user-assignment-control ${compact ? 'is-compact' : ''}`}>
      <span className="gun-user-assignment-label" aria-hidden="true">GUN USER</span>
      <label className="sr-only" htmlFor={`gun-user-${gunAssignmentKey(firingUnitId, gunNumber)}`}>{controlLabel}</label>
      <select
        id={`gun-user-${gunAssignmentKey(firingUnitId, gunNumber)}`}
        className="input-field gun-user-assignment-select"
        value={selectedUserId}
        disabled={disabled || busy}
        aria-busy={busy}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          event.stopPropagation();
          onAssign?.(event.target.value);
        }}
      >
        <option value="">{disabled && !firingUnitId ? 'บันทึกหน่วยก่อน' : 'ไม่กำหนด Gun User'}</option>
        {selectedUserId && !selectedUserAvailable ? (
          <option value={selectedUserId}>{assignment?.user?.displayName || assignment?.user?.username || 'Gun User ปัจจุบัน'}</option>
        ) : null}
        {users.map((user) => <option key={user.id} value={user.id}>{userLabel(user)}</option>)}
      </select>
      {busy ? <span className="gun-user-assignment-status" role="status">กำลังบันทึก…</span> : null}
    </div>
  );
}
