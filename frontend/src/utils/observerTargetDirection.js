function roundHalfToEven(value) {
  if (!Number.isFinite(Number(value))) return null;
  const numeric = Number(value);
  const floor = Math.floor(numeric);
  const fraction = numeric - floor;
  if (Math.abs(fraction - 0.5) < 1e-10) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(numeric);
}

export function normalizeDirectionMils(value) {
  if (value == null || value === '') return null;
  if (!Number.isFinite(Number(value))) return null;
  return ((Number(value) % 6400) + 6400) % 6400;
}

export function calculateObserverTargetDirection(observer, target) {
  if ([observer?.easting, observer?.northing, target?.easting, target?.northing]
    .some((value) => value == null || value === '')) return null;
  const observerEasting = Number(observer?.easting);
  const observerNorthing = Number(observer?.northing);
  const targetEasting = Number(target?.easting);
  const targetNorthing = Number(target?.northing);
  if (![observerEasting, observerNorthing, targetEasting, targetNorthing].every(Number.isFinite)) return null;

  const deltaEasting = targetEasting - observerEasting;
  const deltaNorthing = targetNorthing - observerNorthing;
  if (deltaEasting === 0 && deltaNorthing === 0) return 0;

  const rawDirection = Math.atan2(deltaEasting, deltaNorthing) * (6400 / (2 * Math.PI));
  return normalizeDirectionMils(roundHalfToEven(normalizeDirectionMils(rawDirection)));
}

export function formatObserverTargetDirection(value) {
  const normalized = normalizeDirectionMils(value);
  return normalized == null ? '' : String(normalized).padStart(4, '0');
}

export function formatGridWithObserverDirection(easting, northing, direction) {
  if (easting == null || easting === '' || northing == null || northing === '') return '';
  const grid = `${String(Math.round(Number(easting))).padStart(4, '0')} ${String(Math.round(Number(northing))).padStart(4, '0')}`;
  const formattedDirection = formatObserverTargetDirection(direction);
  return formattedDirection ? `${grid} (ภต ${formattedDirection})` : grid;
}
