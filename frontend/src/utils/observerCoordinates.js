function coordinateNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function getEffectiveObserverCoordinates(observer = {}) {
  const source = observer?.activePosition || observer || {};
  return {
    easting: coordinateNumber(source.easting),
    northing: coordinateNumber(source.northing),
    altitude: coordinateNumber(source.altitude),
  };
}

export function observerHasUsableCoordinates(observer = {}) {
  const coordinates = getEffectiveObserverCoordinates(observer);
  return coordinates.easting !== null && coordinates.northing !== null;
}

export function observerPositionModalTitle(observer = {}) {
  const identity = [observer.shortName, observer.callSign, observer.name]
    .find((value) => value !== null && value !== undefined && String(value).trim() !== '');
  if (!identity) return 'รายการพิกัดที่อยู่ของ ผตน.';
  const label = String(identity).trim();
  return `รายการพิกัดที่อยู่ของ ${/^ผตน\./i.test(label) ? label : `ผตน. ${label}`}`;
}
