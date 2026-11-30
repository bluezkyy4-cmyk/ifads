function contextId(value) {
  return value == null ? '' : String(value).trim();
}

function findById(records, id) {
  if (!id) return null;
  return (Array.isArray(records) ? records : []).find((record) => (
    contextId(record?.id) === id
  )) || null;
}

/**
 * Resolve Special Correction geometry from the Unit + FP selected by the
 * current HUB/DUAL workspace. CFF ownership is intentionally not accepted as
 * an input because a new CFF no longer owns a firing unit.
 */
export function resolveSelectedSpecialCorrectionContext({
  scenario = null,
  firingUnitId = '',
  firingPointId = '',
} = {}) {
  const selectedFiringUnitId = contextId(firingUnitId);
  const selectedFiringPointId = contextId(firingPointId);
  const unit = findById(scenario?.firingUnits, selectedFiringUnitId);
  const point = findById(scenario?.firingPoints, selectedFiringPointId)
    || findById(unit?.firingPoints, selectedFiringPointId)
    || (contextId(unit?.activeFiringPoint?.id) === selectedFiringPointId
      ? unit.activeFiringPoint
      : null);

  if (!selectedFiringUnitId || !selectedFiringPointId || !unit || !point) {
    return {
      firingUnitId: selectedFiringUnitId,
      firingPointId: selectedFiringPointId,
      firingUnit: null,
      firingPoint: point || null,
      ready: false,
    };
  }

  return {
    firingUnitId: selectedFiringUnitId,
    firingPointId: selectedFiringPointId,
    firingPoint: point,
    ready: true,
    firingUnit: {
      ...unit,
      easting: point.easting ?? unit.easting,
      northing: point.northing ?? unit.northing,
      altitude: point.altitude ?? unit.altitude,
      azimuthOfLay: point.azimuthOfLay ?? unit.azimuthOfLay,
      deflection: point.deflection ?? unit.deflection,
      activeFiringPointId: point.id,
      activeFiringPoint: point,
    },
  };
}

export function buildSpecialCorrectionContextQuery(context = {}) {
  const firingUnitId = contextId(context.firingUnitId);
  const firingPointId = contextId(context.firingPointId);
  if (!firingUnitId || !firingPointId) return '';
  const params = new URLSearchParams();
  params.set('firingUnitId', firingUnitId);
  params.set('firingPointId', firingPointId);
  return params.toString();
}
