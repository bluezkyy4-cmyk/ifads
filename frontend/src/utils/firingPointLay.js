function presentLayValue(value) {
  return value === '' || value == null ? null : value;
}

export function resolveFiringPointLayValue(point, firingUnit, field) {
  return presentLayValue(point?.[field]) ?? presentLayValue(firingUnit?.[field]);
}

export function buildFiringPointActivationLayPatch({ point, firingUnit, selectedAol }) {
  const azimuthOfLay = presentLayValue(selectedAol)
    ?? resolveFiringPointLayValue(point, firingUnit, 'azimuthOfLay');
  return {
    deflection: 4400,
    ...(azimuthOfLay != null ? { azimuthOfLay } : {}),
  };
}
