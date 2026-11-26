function text(value) {
  return value == null ? '' : String(value);
}

function numberOrNull(value) {
  if (value === '' || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function observerSnapshot(observer) {
  if (!observer) return null;
  const active = observer.activePosition || observer;
  return {
    id: observer.id,
    callSign: observer.callSign,
    name: observer.name,
    shortName: observer.shortName,
    positionId: active.id || observer.activePositionId || null,
    easting: active.easting,
    northing: active.northing,
    altitude: active.altitude,
  };
}

function buildEntityDraft(node) {
  const data = node?.data || {};
  if (!node || node.orphan) return {};
  if (node.type === 'UNIT') {
    return {
      callSign: text(data.callSign),
      unitName: text(data.unitName),
      shortName: text(data.shortName),
      gunCount: text(data.gunCount),
      azimuthOfLay: text(data.azimuthOfLay),
      deflection: text(data.deflection),
    };
  }
  if (node.type === 'FP') {
    return {
      firingUnitId: text(data.firingUnitId),
      name: text(data.name),
      easting: text(data.easting),
      northing: text(data.northing),
      altitude: text(data.altitude),
      azimuthOfLay: text(data.azimuthOfLay),
      deflection: text(data.deflection),
    };
  }
  if (node.type === 'OBSERVER') {
    const active = data.activePosition || data;
    return {
      callSign: text(data.callSign),
      name: text(data.name),
      shortName: text(data.shortName),
      easting: text(active.easting),
      northing: text(active.northing),
      altitude: text(active.altitude),
    };
  }
  if (node.type === 'TGT' && node.manual) {
    return {
      label: text(data.label),
      easting: text(data.easting),
      northing: text(data.northing),
      altitude: text(data.altitude),
    };
  }
  if (node.type === 'TGT') {
    const cff = data.cff || {};
    return {
      observerId: text(cff.observerId || cff.observer?.id),
      warningOrder: text(cff.warningOrder),
      easting: text(cff.targetEasting ?? cff.gridEasting),
      northing: text(cff.targetNorthing ?? cff.gridNorthing),
      altitude: text(cff.targetAltitude ?? cff.gridAltitude),
      targetDescription: text(cff.targetDescription),
      size: text(cff.size),
    };
  }
  return {};
}

function validateEntityDraft(node, draft) {
  const errors = {};
  const requiredText = (field, label) => {
    if (!String(draft[field] || '').trim()) errors[field] = `${label} จำเป็นต้องกรอก`;
  };
  const requiredNumber = (field, label) => {
    if (draft[field] === '' || !Number.isFinite(Number(draft[field]))) errors[field] = `${label} ต้องเป็นตัวเลข`;
  };
  const optionalNumber = (field, label) => {
    if (draft[field] !== '' && !Number.isFinite(Number(draft[field]))) errors[field] = `${label} ต้องเป็นตัวเลข`;
  };

  if (node?.type === 'UNIT') {
    requiredText('callSign', 'Call sign');
    requiredText('unitName', 'Unit name');
    if (!Number.isInteger(Number(draft.gunCount)) || Number(draft.gunCount) < 1) errors.gunCount = 'จำนวนปืนต้องเป็นจำนวนเต็มอย่างน้อย 1';
    optionalNumber('azimuthOfLay', 'AZ');
    optionalNumber('deflection', 'DF');
  } else if (node?.type === 'FP') {
    requiredText('firingUnitId', 'Firing Unit');
    requiredText('name', 'ชื่อ FP');
    requiredNumber('easting', 'Easting');
    requiredNumber('northing', 'Northing');
    requiredNumber('altitude', 'Altitude');
    optionalNumber('azimuthOfLay', 'AZ');
    optionalNumber('deflection', 'DF');
  } else if (node?.type === 'OBSERVER') {
    requiredText('callSign', 'Call sign');
    requiredText('name', 'ชื่อ Observer');
    requiredNumber('easting', 'Easting');
    requiredNumber('northing', 'Northing');
    optionalNumber('altitude', 'Altitude');
  } else if (node?.type === 'TGT') {
    if (node.manual) requiredText('label', 'Target label');
    if (!node.manual) requiredText('warningOrder', 'Warning order');
    requiredNumber('easting', 'Easting');
    requiredNumber('northing', 'Northing');
    requiredNumber('altitude', 'Altitude');
  }
  return errors;
}

function buildEntityMutation(node, draft, scenario = {}) {
  const data = node?.data || {};
  if (node.type === 'UNIT') {
    return {
      url: `/firing-units/${node.entityId}`,
      payload: {
        callSign: draft.callSign.trim(),
        unitName: draft.unitName.trim(),
        shortName: draft.shortName.trim() || null,
        gunCount: Number(draft.gunCount),
        azimuthOfLay: numberOrNull(draft.azimuthOfLay),
        deflection: numberOrNull(draft.deflection),
      },
    };
  }
  if (node.type === 'FP') {
    return {
      url: `/firing-points/${node.entityId}`,
      payload: {
        firingUnitId: draft.firingUnitId,
        name: draft.name.trim(),
        easting: Number(draft.easting),
        northing: Number(draft.northing),
        altitude: Number(draft.altitude),
        azimuthOfLay: numberOrNull(draft.azimuthOfLay),
        deflection: numberOrNull(draft.deflection),
      },
    };
  }
  if (node.type === 'OBSERVER') {
    return {
      url: `/observers/${node.entityId}`,
      payload: {
        callSign: draft.callSign.trim(),
        name: draft.name.trim(),
        shortName: draft.shortName.trim() || null,
        easting: Number(draft.easting),
        northing: Number(draft.northing),
        altitude: numberOrNull(draft.altitude),
      },
    };
  }
  if (node.type === 'TGT' && node.manual) {
    return {
      url: `/scenarios/${scenario.id}/positions/${node.entityId}`,
      payload: {
        ...data,
        type: data.type || 'TARGET',
        label: draft.label.trim(),
        easting: Number(draft.easting),
        northing: Number(draft.northing),
        altitude: Number(draft.altitude),
      },
    };
  }
  if (node.type === 'TGT') {
    const currentCff = data.cff || {};
    const observer = (scenario.observers || []).find((item) => String(item.id) === String(draft.observerId));
    const gridLocation = String(currentCff.locMethod || '').toLowerCase() === 'grid';
    const nextCff = {
      ...currentCff,
      observerId: observer?.id || null,
      observer: observerSnapshot(observer),
      warningOrder: draft.warningOrder,
      targetEasting: Number(draft.easting),
      targetNorthing: Number(draft.northing),
      targetAltitude: Number(draft.altitude),
      targetDescription: draft.targetDescription.trim(),
      size: draft.size.trim(),
    };
    if (gridLocation) {
      nextCff.gridEasting = Number(draft.easting);
      nextCff.gridNorthing = Number(draft.northing);
      nextCff.gridAltitude = Number(draft.altitude);
    }
    return { url: `/missions/${node.entityId}/cff`, payload: { cff: nextCff } };
  }
  throw new Error('Entity นี้ไม่รองรับการแก้ไข');
}

export {
  buildEntityDraft,
  buildEntityMutation,
  validateEntityDraft,
};
