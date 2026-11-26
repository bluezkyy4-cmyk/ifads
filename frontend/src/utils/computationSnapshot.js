function omitVolatileSnapshotFields(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot ?? null;
  const { capturedAt: _capturedAt, ...stable } = snapshot;
  return stable;
}

export function computationSnapshotFingerprint(snapshot) {
  return JSON.stringify(omitVolatileSnapshotFields(snapshot));
}

export function captureComputationSnapshot(snapshot, now = new Date()) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot ?? null;
  const captured = typeof now === 'function' ? now() : now;
  const date = captured instanceof Date ? captured : new Date(captured);
  return {
    ...snapshot,
    capturedAt: Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString(),
  };
}

export function massFireWorkspaceFingerprint({
  side,
  context,
  pairFireOrder,
  pairHasEom,
  computationSnapshot,
  primaryCharge,
} = {}) {
  return JSON.stringify({
    side: side || '',
    context: {
      unitId: context?.unitId || '',
      firingPointId: context?.firingPointId || '',
      missionId: context?.missionId || '',
      fireStationId: context?.fireStationId || '',
      workspaceMode: context?.workspaceMode || '',
    },
    pairFireOrder: pairFireOrder || null,
    pairHasEom: Boolean(pairHasEom),
    computationSnapshot: omitVolatileSnapshotFields(computationSnapshot),
    primaryCharge: primaryCharge || '',
  });
}

