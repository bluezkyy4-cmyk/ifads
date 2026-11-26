import { formatFuzeLabel, formatProjectileLabel } from './military.js';
import { parseGunlineRoundCount } from './gunlineShotProgress.js';

function normalizedShotNumber(value) {
  const shotNumber = Number(value);
  if (!Number.isFinite(shotNumber) || shotNumber < 1) return null;
  return Math.floor(shotNumber);
}

function recordRows(command) {
  const rows = command?.commandData?.recordRows;
  return Array.isArray(rows) ? rows : [];
}

function isGunlineEndOfMissionRecord(record) {
  const value = `${record?.recordFireType || ''} ${record?.fireType || ''}`.trim().toUpperCase();
  return value.includes('จบภารกิจ') || value.includes('จภ.') || value.includes('EOM');
}

function recordRowsWithEndOfMission(command) {
  const rows = [...recordRows(command)];
  if (command?.endOfMission !== true || rows.some(isGunlineEndOfMissionRecord)) return rows;
  const lastShotNumber = rows.reduce((latest, record) => {
    const end = normalizedShotNumber(record?.shotSpan?.end)
      || normalizedShotNumber(record?.shotNumber)
      || 0;
    return Math.max(latest, end);
  }, 0);
  return [...rows, {
    shotNumber: lastShotNumber + 1,
    count: null,
    shell: null,
    fuze: null,
    df: null,
    qe: null,
    fireType: 'จบภารกิจ',
    recordFireType: 'จบภารกิจ',
    syntheticEndOfMission: true,
  }];
}

function recordsByShot(command) {
  const records = new Map();
  recordRows(command).forEach((record) => {
    const shotNumber = normalizedShotNumber(record?.shotNumber);
    if (shotNumber == null) return;
    records.set(shotNumber, record);
  });
  return records;
}

function fuzePhase(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (!normalized) return '';
  if (normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ' || normalized === 'ช.เวลา') return 'time';
  if (normalized === 'Q' || normalized === 'QUICK' || normalized === 'ช.ไว') return 'quick';
  return 'other';
}

export function getGunlineRecordAmmo(record) {
  const parts = String(record?.ammoType || '').split('/').map((part) => part.trim()).filter(Boolean);
  return {
    count: record?.count,
    shell: record?.shell || parts[0] || '',
    fuze: record?.fuze || (parts.length > 1 ? parts.slice(1).join('/') : ''),
    fuzeSetting: record?.fuzeSetting,
  };
}

export function isGunlineTimeFuze(command, record = null) {
  if (record) {
    const recordPhase = fuzePhase(getGunlineRecordAmmo(record).fuze);
    if (recordPhase) return recordPhase === 'time';
  }
  const data = command?.commandData || {};
  const displayedFuze = data.worksheetDetails?.fuze || data.fuze;
  return fuzePhase(displayedFuze) === 'time';
}

export function getGunlineRecordTimeSetting(command, record) {
  if (!record || !isGunlineTimeFuze(command, record)) return null;
  const setting = getGunlineRecordAmmo(record).fuzeSetting;
  return setting === undefined || setting === null || setting === '' ? '-' : String(setting);
}

function recordShotNumbers(record) {
  const start = normalizedShotNumber(record?.shotSpan?.start)
    || normalizedShotNumber(record?.shotNumber)
    || 1;
  const count = normalizedShotNumber(record?.shotSpan?.count)
    || parseGunlineRoundCount(record?.count, 1);
  const end = normalizedShotNumber(record?.shotSpan?.end)
    || start + count - 1;
  return Array.from({ length: Math.max(1, end - start + 1) }, (_, index) => start + index);
}

function gunlineAmmoIdentity(record) {
  const ammo = getGunlineRecordAmmo(record);
  const hasIdentity = String(ammo.shell || '').trim() !== '' && String(ammo.fuze || '').trim() !== '';
  const shell = String(formatProjectileLabel(ammo.shell) || '-').trim();
  const fuze = String(formatFuzeLabel(ammo.fuze) || '-').trim();
  return {
    shell,
    fuze,
    key: `${shell}\u0000${fuze}`,
    hasIdentity,
  };
}

export function buildGunlineAmmoExpenditure(command) {
  const statuses = command?.commandData?.shotStatuses;
  const shotStatuses = statuses && typeof statuses === 'object' && !Array.isArray(statuses)
    ? statuses
    : {};
  const cumulativeByAmmo = new Map();
  const totalsByAmmo = new Map();
  const assignedShotNumbers = new Set();
  let incompleteFireHistory = false;

  const rows = recordRowsWithEndOfMission(command)
    .sort((left, right) => Number(left?.shotNumber || 0) - Number(right?.shotNumber || 0))
    .map((record, index) => {
      const identity = gunlineAmmoIdentity(record);
      const shotNumbers = recordShotNumbers(record);
      const explicitZeroCount = Number(record?.count) === 0 || String(record?.count || '').trim() === '0';
      const ammoBearing = identity.hasIdentity && !explicitZeroCount;
      const knownEntries = shotNumbers.map((shotNumber) => shotStatuses[String(shotNumber)] || null);
      const fireHistoryComplete = !ammoBearing || knownEntries.every(
        (entry) => entry && String(entry.status || '').trim() !== '',
      );
      const firedCount = ammoBearing ? knownEntries.filter(
        (entry) => String(entry?.status || '').trim().toUpperCase() === 'FIRED',
      ).length : 0;
      if (!fireHistoryComplete) incompleteFireHistory = true;

      let cumulativeExpended = null;
      if (ammoBearing) {
        shotNumbers.forEach((shotNumber) => assignedShotNumbers.add(shotNumber));
        cumulativeExpended = (cumulativeByAmmo.get(identity.key) || 0) + firedCount;
        cumulativeByAmmo.set(identity.key, cumulativeExpended);
        totalsByAmmo.set(identity.key, {
          key: identity.key,
          shell: identity.shell,
          fuze: identity.fuze,
          expended: cumulativeExpended,
        });
      }

      return {
        record,
        lineNumber: index + 1,
        shell: identity.shell,
        fuze: identity.fuze,
        ammoKey: identity.key,
        ammoBearing,
        shotNumbers,
        firedCount,
        cumulativeExpended,
        fireHistoryComplete,
      };
    });

  const unassignedFiredShotNumbers = Object.entries(shotStatuses)
    .filter(([shotNumber, entry]) => (
      String(entry?.status || '').trim().toUpperCase() === 'FIRED'
      && !assignedShotNumbers.has(normalizedShotNumber(shotNumber))
    ))
    .map(([shotNumber]) => normalizedShotNumber(shotNumber))
    .filter(Boolean)
    .sort((left, right) => left - right);

  return {
    rows,
    totals: [...totalsByAmmo.values()],
    incompleteFireHistory,
    unassignedFiredShotNumbers,
    unassignedFiredCount: unassignedFiredShotNumbers.length,
  };
}

export function latestGunlineRecord(command) {
  const records = recordsByShot(command);
  const shotNumbers = [...records.keys()].sort((left, right) => right - left);
  return shotNumbers.length ? records.get(shotNumbers[0]) : null;
}

export function findNewGunlineEvidence(previousCommands = [], nextCommands = []) {
  const previousById = new Map(
    (Array.isArray(previousCommands) ? previousCommands : [])
      .filter((command) => command?.id)
      .map((command) => [String(command.id), command]),
  );

  return (Array.isArray(nextCommands) ? nextCommands : []).flatMap((command) => {
    if (!command?.id) return [];
    const commandId = String(command.id);
    const previousCommand = previousById.get(commandId);
    const nextRecords = recordsByShot(command);

    if (!previousCommand) {
      const latestRecord = latestGunlineRecord(command);
      return [{
        commandId,
        missionId: command.missionId || null,
        shotNumber: normalizedShotNumber(latestRecord?.shotNumber) || 1,
        record: latestRecord,
        isNewCommand: true,
      }];
    }

    const previousRecords = recordsByShot(previousCommand);
    const previousShots = new Set(previousRecords.keys());
    const newShotNumbers = [...nextRecords.keys()]
      .filter((shotNumber) => !previousShots.has(shotNumber))
      .sort((left, right) => right - left);
    const updatedShotNumbers = [...nextRecords.keys()]
      .filter((shotNumber) => {
        const previous = previousRecords.get(shotNumber);
        const next = nextRecords.get(shotNumber);
        if (!previous || !next) return false;
        return String(next.dispatchSignature || '') !== String(previous.dispatchSignature || '')
          || Number(next.dispatchVersion || 0) !== Number(previous.dispatchVersion || 0);
      })
      .sort((left, right) => right - left);
    if (!newShotNumbers.length && !updatedShotNumbers.length) return [];

    const shotNumber = newShotNumbers[0] || updatedShotNumbers[0];
    return [{
      commandId,
      missionId: command.missionId || null,
      shotNumber,
      record: nextRecords.get(shotNumber),
      isNewCommand: false,
      isUpdated: !newShotNumbers.length,
    }];
  });
}

export function reconcileGunlineUnreadEvidence(
  previousUnread = {},
  evidenceUpdates = [],
  commands = [],
  activeCommandId = null,
) {
  const commandById = new Map(
    (Array.isArray(commands) ? commands : [])
      .filter((command) => command?.id)
      .map((command) => [String(command.id), command]),
  );
  const activeKey = activeCommandId == null ? '' : String(activeCommandId);
  const nextUnread = {};

  Object.entries(previousUnread || {}).forEach(([commandId, unread]) => {
    if (!commandById.has(commandId)) return;
    nextUnread[commandId] = unread;
  });

  (Array.isArray(evidenceUpdates) ? evidenceUpdates : []).forEach((update) => {
    const commandId = String(update?.commandId || '');
    const command = commandById.get(commandId);
    if (!commandId || commandId === activeKey || !command) return;
    nextUnread[commandId] = {
      commandId,
      missionId: update.missionId || command.missionId || null,
      firingPointId: command.firingPointId || command.commandData?.firingPointId || null,
      shotNumber: normalizedShotNumber(update.shotNumber) || 1,
      isUpdated: Boolean(update.isUpdated),
    };
  });

  return nextUnread;
}

export function clearGunlineUnreadEvidence(previousUnread = {}, commandId = null) {
  const commandKey = commandId == null ? '' : String(commandId);
  if (!commandKey || !previousUnread?.[commandKey]) return previousUnread;
  const nextUnread = { ...previousUnread };
  delete nextUnread[commandKey];
  return nextUnread;
}
