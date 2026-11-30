function finiteMils(value) {
  return Number.isFinite(Number(value));
}

function roundedMeters(value) {
  const rounded = Math.round(Number(value) || 0);
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function resolvePlotToTarget(localValue, override = null) {
  return override == null ? Boolean(localValue) : Boolean(override);
}

export function convertFrameOffset(offset = {}, fromMils, toMils) {
  if (!finiteMils(fromMils) || !finiteMils(toMils)) {
    return {
      range: roundedMeters(offset?.range),
      lateral: roundedMeters(offset?.lateral),
    };
  }

  const range = Number(offset?.range) || 0;
  const lateral = Number(offset?.lateral) || 0;
  const fromRad = Number(fromMils) * (2 * Math.PI / 6400);
  const toRad = Number(toMils) * (2 * Math.PI / 6400);
  const dE = range * Math.sin(fromRad) - lateral * Math.cos(fromRad);
  const dN = range * Math.cos(fromRad) + lateral * Math.sin(fromRad);

  return {
    range: roundedMeters(dE * Math.sin(toRad) + dN * Math.cos(toRad)),
    lateral: roundedMeters(-dE * Math.cos(toRad) + dN * Math.sin(toRad)),
  };
}
