const GROUP_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

function compact(value) {
  return String(value ?? '').replace(/\s+/g, '').toUpperCase();
}

function digits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function fixed(value, length, pad = ' ', align = 'right') {
  const raw = compact(value);
  const clipped = raw.slice(0, length);
  if (align === 'left') return clipped.padEnd(length, pad);
  return clipped.padStart(length, pad);
}

function getZone(metData, lineNumber) {
  const zones = Array.isArray(metData?.zones) ? metData.zones : [];
  return zones.find(z => String(z.lineNumber).padStart(2, '0') === lineNumber) || {};
}

export function normalizeMetGroup(value) {
  return compact(value).slice(0, 6).padEnd(6, ' ');
}

export function normalizeMetGroups(groups = {}) {
  return GROUP_KEYS.reduce((acc, key) => {
    acc[key] = normalizeMetGroup(groups[key]);
    return acc;
  }, {});
}

export function buildMetGroups(metData = {}, lineNumber = null) {
  const stored = metData.metGroups || metData._metGroups;
  if (stored && GROUP_KEYS.every(key => stored[key] != null)) {
    return normalizeMetGroups(stored);
  }

  const metLine = fixed(lineNumber || metData._metLineNumber || '03', 2, '0');
  const zone = getZone(metData, metLine);
  const type = fixed(metData.identification || 'METB3', 5, ' ', 'left');
  const octant = fixed(metData.octant, 1, '0');
  const lat = fixed(metData.locationLat, 3, '0');
  const lon = fixed(metData.locationLon, 3, '0');
  const date = fixed(metData.date, 2, '0');
  const time = fixed(metData.time, 3, '0');
  const duration = fixed(metData.duration, 1, '0');
  const altitude = fixed(metData.stationHeight, 3, '0');
  const pressure = fixed(metData.mdpPressure, 3, '0');
  const windDir = fixed(zone.windDir, 2, ' ');
  const windSpeed = fixed(zone.windSpeed, 2, ' ');
  const airTemp = fixed(zone.temperature, 3, ' ');
  const airDensity = fixed(zone.pressure, 3, ' ');

  return normalizeMetGroups({
    A: `${type}${octant}`,
    B: `${lat}${lon}`,
    C: `${date}${time}${duration}`,
    D: `${altitude}${pressure}`,
    E: `${metLine}${windDir}${windSpeed}`,
    F: `${airTemp}${airDensity}`,
  });
}

export function parseMetGroups(groups = {}) {
  const normalized = normalizeMetGroups(groups);
  const A = normalized.A;
  const B = normalized.B;
  const C = normalized.C;
  const D = normalized.D;
  const E = normalized.E;
  const F = normalized.F;
  const lineDigits = digits(E.slice(0, 2));
  const lineNumber = lineDigits ? lineDigits.padStart(2, '0') : '03';

  return {
    groups: normalized,
    lineNumber,
    identification: compact(A.slice(0, 5)) || 'METB3',
    octant: digits(A.slice(5, 6)),
    locationLat: digits(B.slice(0, 3)),
    locationLon: digits(B.slice(3, 6)),
    areaUnit: `${B.slice(0, 3).trim()} / ${B.slice(3, 6).trim()}`,
    date: digits(C.slice(0, 2)),
    time: digits(C.slice(2, 5)),
    duration: digits(C.slice(5, 6)),
    stationHeight: digits(D.slice(0, 3)),
    mdpPressure: digits(D.slice(3, 6)),
    windDir: digits(E.slice(2, 4)),
    windSpeed: digits(E.slice(4, 6)),
    airTemp: digits(F.slice(0, 3)),
    airDensity: digits(F.slice(3, 6)),
  };
}

export function mergeMetGroupsIntoData(baseMetData = {}, groups = {}, zones = null) {
  const parsed = parseMetGroups(groups);
  const sourceZones = Array.isArray(zones)
    ? zones
    : Array.isArray(baseMetData.zones)
      ? baseMetData.zones
      : [];
  const nextZones = sourceZones.map(zone => {
    const zoneLine = String(zone.lineNumber ?? '').padStart(2, '0');
    if (zoneLine !== parsed.lineNumber) return zone;
    return {
      ...zone,
      lineNumber: parsed.lineNumber,
      windDir: parsed.windDir,
      windSpeed: parsed.windSpeed,
      temperature: parsed.airTemp,
      pressure: parsed.airDensity,
    };
  });

  if (!nextZones.some(zone => String(zone.lineNumber).padStart(2, '0') === parsed.lineNumber)) {
    nextZones.push({
      lineNumber: parsed.lineNumber,
      zoneHeight: '',
      windDir: parsed.windDir,
      windSpeed: parsed.windSpeed,
      temperature: parsed.airTemp,
      pressure: parsed.airDensity,
    });
  }

  return {
    ...baseMetData,
    dtg: `${parsed.date}${parsed.time}Z`,
    identification: parsed.identification,
    quality: baseMetData.quality ?? '',
    octant: parsed.octant,
    locationLat: parsed.locationLat,
    locationLon: parsed.locationLon,
    date: parsed.date,
    time: parsed.time,
    duration: parsed.duration,
    stationHeight: parsed.stationHeight,
    mdpPressure: parsed.mdpPressure,
    zones: nextZones,
    metGroups: parsed.groups,
    _metGroups: parsed.groups,
    _metLineNumber: parsed.lineNumber,
  };
}

export const MET_GROUP_DEFINITIONS = [
  { key: 'A', label: 'TYPE/OCT', parts: 'A1-A5 Type Message, A6 Octant' },
  { key: 'B', label: 'LAT/LONG', parts: 'B1-B3 Latitude, B4-B6 Long' },
  { key: 'C', label: 'DATE/TIME/DUR', parts: 'C1-C2 Date, C3-C5 Time, C6 Duration' },
  { key: 'D', label: 'ALT/PRES', parts: 'D1-D3 ALT MDP, D4-D6 Pressure' },
  { key: 'E', label: 'LINE/WIND', parts: 'E1-E2 Line No, E3-E4 Wind Dir, E5-E6 Wind Speed' },
  { key: 'F', label: 'TEMP/DEN', parts: 'F1-F3 Air Temp, F4-F6 Air Density' },
];
