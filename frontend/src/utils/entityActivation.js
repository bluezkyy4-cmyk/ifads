import {
  getFireOrderFiringUnitId,
  getIssuedFireOrderForFiringPoint,
  getMissionSetupForFiringPoint,
} from './fireOrderContext.js';

function stringId(value) {
  return value === undefined || value === null ? '' : String(value);
}

export function resolveEntityActivationContext({
  scenario = {},
  missions = [],
  scenarioSetups = [],
  request = {},
} = {}) {
  const missionId = stringId(request.missionId);
  const firingUnitId = stringId(request.firingUnitId);
  const firingPointId = stringId(request.firingPointId);
  const mission = (missions || []).find((item) => stringId(item?.id) === missionId) || null;
  const unit = (scenario?.firingUnits || []).find((item) => stringId(item?.id) === firingUnitId) || null;
  const point = (scenario?.firingPoints || []).find((item) => stringId(item?.id) === firingPointId) || null;

  if (!mission || !unit || !point) {
    throw new Error('ความสัมพันธ์ Unit / FP / TGT เปลี่ยนแปลงแล้ว กรุณาเลือกใหม่');
  }

  const setup = getMissionSetupForFiringPoint(mission, firingPointId, scenarioSetups);
  const fireOrder = getIssuedFireOrderForFiringPoint(mission, firingPointId, scenarioSetups);
  if (!fireOrder) {
    throw new Error('Fire Order ของความสัมพันธ์นี้ไม่อยู่แล้ว กรุณาเลือกใหม่');
  }

  const issuedUnitId = getFireOrderFiringUnitId({
    computationSnapshot: fireOrder?.computationSnapshot,
    setupDefaults: fireOrder?.computationSetup || fireOrder?.controls,
  });
  const legacyUnitId = getFireOrderFiringUnitId({ mission });
  const resolvedUnitId = stringId(issuedUnitId || setup?.firingUnitId || legacyUnitId);
  if (!resolvedUnitId || resolvedUnitId !== firingUnitId) {
    throw new Error('หน่วยยิงของ Fire Order เปลี่ยนแปลงแล้ว กรุณาเลือก History ใหม่');
  }

  return { mission, unit, point, setup, fireOrder };
}

export function applyDualEntityActivation(contexts, destination, request) {
  const side = destination === 'dual-left'
    ? 'left'
    : destination === 'dual-right'
      ? 'right'
      : '';
  if (!side) throw new Error('ไม่พบ DUAL panel ปลายทาง');

  return {
    ...contexts,
    [side]: {
      ...contexts?.[side],
      unitId: stringId(request?.firingUnitId),
      firingPointId: stringId(request?.firingPointId),
      missionId: stringId(request?.missionId),
      targetPositionId: '',
      listMode: 'target',
    },
  };
}
