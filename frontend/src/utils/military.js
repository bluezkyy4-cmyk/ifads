import { formatDtgStamp } from './dtg.js';

// Military grid and formatting utilities

export function formatGrid6(easting, northing) {
  const e = String(Math.round(easting)).padStart(6, '0');
  const n = String(Math.round(northing)).padStart(6, '0');
  // 6-digit: take 3 significant digits (hundreds of meters)
  return `${e.slice(0, 3)} ${n.slice(0, 3)}`;
}

export function formatGrid6Full(easting, northing) {
  return `${String(Math.round(easting)).padStart(6, '0')} ${String(Math.round(northing)).padStart(6, '0')}`;
}

export function parseMGRS6(str) {
  // Accept "345 678" or "345678" — returns { easting, northing } in meters (× 100)
  const cleaned = str.replace(/\s/g, '');
  if (cleaned.length !== 6) return null;
  return {
    easting: parseInt(cleaned.slice(0, 3), 10) * 100,
    northing: parseInt(cleaned.slice(3, 6), 10) * 100,
  };
}

export function getScenarioGridBase(value) {
  const digits = String(Math.abs(Math.trunc(Number(value) || 0)));
  if (digits.length >= 2) return Number(digits.slice(0, 2));
  return Number(digits || 0);
}

export function expandScenarioGridCoord(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/\s/g, '');
  if (!/^\d+$/.test(cleaned)) return Number(value);

  if (cleaned.length === 1) return Number(cleaned) * 1000;
  if (cleaned.length === 2) return Number(cleaned) * 100;
  if (cleaned.length === 3) return Number(cleaned) * 10;
  return Number(cleaned);
}

export function sanitizeScenarioGridInput(value) {
  if (value == null || value === '') return '';
  return String(value).replace(/\D/g, '').slice(0, 4);
}

export function normalizeScenarioGridInput(value) {
  const cleaned = sanitizeScenarioGridInput(value);
  if (!cleaned) return '';
  return cleaned.length < 4 ? cleaned.padEnd(4, '0') : cleaned;
}

export function shrinkScenarioGridInput(value) {
  const normalized = normalizeScenarioGridInput(value);
  if (!normalized) return '';
  const significantDigits = normalized.replace(/0+$/, '');
  const nextDigits = significantDigits.slice(0, -1);
  if (!nextDigits) return '';
  return normalizeScenarioGridInput(nextDigits);
}

export function parseScenarioGridCoord(input, llhcValue) {
  return expandScenarioGridCoord(input ?? llhcValue);
}

export function formatScenarioGridCoord(value, llhcValue) {
  if (value == null || value === '') return '';
  return String(Math.round(expandScenarioGridCoord(value))).padStart(4, '0');
}

export function expressRange10m(value) {
  if (!Number.isFinite(Number(value))) return null;
  return Math.round(Number(value) / 10) * 10;
}

export function pol(fromEasting, fromNorthing, toEasting, toNorthing) {
  if (
    fromEasting == null
    || fromNorthing == null
    || toEasting == null
    || toNorthing == null
  ) {
    return null;
  }

  const deltaE = Number(toEasting) - Number(fromEasting);
  const deltaN = Number(toNorthing) - Number(fromNorthing);
  let directionMils = Math.atan2(deltaE, deltaN) * (6400 / (2 * Math.PI));
  if (directionMils < 0) directionMils += 6400;

  return {
    directionMils: Math.round(directionMils),
    distanceMeters: expressRange10m(Math.sqrt((deltaE ** 2) + (deltaN ** 2)) * 10),
  };
}

export function rec(originEasting, originNorthing, directionMils, distanceMeters) {
  if (
    originEasting == null
    || originNorthing == null
    || directionMils == null
    || distanceMeters == null
  ) {
    return null;
  }

  const radians = Number(directionMils) * ((2 * Math.PI) / 6400);
  const gridDistance = Number(distanceMeters) / 10;
  const easting = Number(originEasting) + (gridDistance * Math.sin(radians));
  const northing = Number(originNorthing) + (gridDistance * Math.cos(radians));
  return {
    easting: Number(easting.toFixed(4)),
    northing: Number(northing.toFixed(4)),
  };
}

export const MISSION_STATUS = {
  PENDING: { label: 'รอดำเนินการ', en: 'PENDING', css: 'badge-pending' },
  FIRE_ORDER_ISSUED: { label: 'ออกคำสั่งยิงแล้ว', en: 'FIRE ORDER ISSUED', css: 'badge-issued' },
  ADJUSTING: { label: 'กำลังปรับ', en: 'ADJUSTING', css: 'badge-adjusting' },
  FFE: { label: 'ยิงหมู่', en: 'FFE', css: 'badge-ffe' },
  END_OF_MISSION: { label: 'สิ้นสุดภารกิจ', en: 'EOM', css: 'badge-eom' },
  CANCELLED: { label: 'ยกเลิก', en: 'CANCELLED', css: 'badge-pending' },
};

export const WARNING_ORDERS = [
  'ADJUST FIRE',
  'FIRE FOR EFFECT',
  'SUPPRESSION',
  'IMMEDIATE SUPPRESSION',
  'IMMEDIATE SMOKE',
  'FINAL PROTECTIVE FIRES',
];

const WARNING_ORDER_ABBR = {
  'ADJUST FIRE': 'AF',
  'FIRE FOR EFFECT': 'FFE',
  SUPPRESSION: 'SUP',
  'IMMEDIATE SUPPRESSION': 'IS',
  'IMMEDIATE SMOKE': 'ISMK',
  'FINAL PROTECTIVE FIRES': 'FPF',
};

export function formatWarningOrderAbbr(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const normalized = text.toUpperCase();
  if (WARNING_ORDER_ABBR[normalized]) return WARNING_ORDER_ABBR[normalized];
  const known = Object.entries(WARNING_ORDER_ABBR).find(([key]) => normalized.includes(key));
  if (known) return known[1];
  return text
    .split(/\s+/)
    .map(part => part[0])
    .join('')
    .slice(0, 4)
    .toUpperCase() || text.toUpperCase().slice(0, 4);
}

export function formatFiringUnitName(unit, fallback = '') {
  return [
    unit?.unitName,
    unit?.shortName,
    unit?.callSign,
    fallback,
  ].find(value => value != null && String(value).trim() !== '') || '';
}

export const METHOD_OF_CONTROL = [
  'WHEN READY',
  'AT MY COMMAND',
  'BY PIECE AT MY COMMAND',
  'BY ROUND AT MY COMMAND',
  'TIME ON TARGET',
  'DO NOT LOAD',
];

export const SPECIAL_INSTRUCTION_OPTIONS = [
  {
    value: 'DO_NOT_LOAD',
    english: 'DO NOT LOAD',
    englishAbbr: 'DNL',
    thai: 'อย่าบรรจุ',
    thaiAbbr: 'อย่าบรรจุ',
    aliases: ['DO NOT LOAD', 'DNL', 'อย่า', 'อย่าบรรจุ'],
  },
  {
    value: 'AT_MY_COMMAND',
    english: 'AT MY COMMAND',
    englishAbbr: 'AMC',
    thai: 'ตามคำสั่งข้าพเจ้า',
    thaiAbbr: 'ตคจ',
    aliases: ['AT MY COMMAND', 'AMC', 'ตาม', 'ตามคำสั่งข้าพเจ้า', 'ตคจ'],
  },
  {
    value: 'HIGH_ANGLE',
    english: 'HIGH ANGLE',
    englishAbbr: 'HA',
    thai: 'มุมยิงใหญ่',
    thaiAbbr: 'ยญ.',
    aliases: ['HIGH ANGLE', 'HA', 'ใหญ่', 'มุมยิงใหญ่', 'ยญ.', 'มุมสูง'],
  },
  {
    value: 'USE_GUNNERS_QUADRANT',
    english: "USE GUNNER'S QUADRANT",
    englishAbbr: 'USE GQ',
    thai: 'ใช้เครื่องตั้งมุมยิงประณีต',
    thaiAbbr: 'คตณ.',
    aliases: ["USE GUNNER'S QUADRANT", 'USE GQ', 'GUNNER QUADRANT', 'ใช้', 'ใช้เครื่องตั้งมุมยิงประณีต', 'คตณ.'],
  },
  {
    value: 'DIRECTION',
    english: 'Direction',
    englishAbbr: 'DIR',
    thai: 'มุมภาค',
    thaiAbbr: 'ภ.',
    requiresMils: true,
    aliases: ['DIRECTION', 'DIR', 'ภาค', 'มุมภาค', 'ภ.'],
  },
  {
    value: 'SPECIAL_CORRECTION',
    english: 'SPECIAL CORRECTION',
    englishAbbr: 'SP CORR',
    thai: 'ตัวแก้พิเศษ',
    thaiAbbr: 'ตัวแก้พิเศษ',
    aliases: ['SPECIAL CORRECTION', 'SPECIAL CORRECTIONS', 'SP CORR', 'แก้', 'ตัวแก้พิเศษ'],
  },
  {
    value: 'SWEEP',
    english: 'SWEEP',
    englishAbbr: 'SWP',
    thai: 'ยิงกวาด',
    thaiAbbr: 'ยิงกวาด',
    requiresMils: true,
    exclusiveGroup: 'sweepZone',
    aliases: ['SWEEP', 'SWP', 'กวาด', 'ยิงกวาด'],
  },
  {
    value: 'ZONE',
    english: 'ZONE',
    englishAbbr: 'ZN',
    thai: 'ยิงเป็นเขต',
    thaiAbbr: 'ยิงเป็นเขต',
    requiresMils: true,
    exclusiveGroup: 'sweepZone',
    aliases: ['ZONE', 'ZN', 'เขต', 'ยิงเป็นเขต'],
  },
  {
    value: 'SWEEP_ZONE',
    english: 'SWEEP/ZONE',
    englishAbbr: 'SWP/ZN',
    thai: 'ยิงกวาดเป็นเขต',
    thaiAbbr: 'ยิงกวาดเป็นเขต',
    requiresMils: true,
    exclusiveGroup: 'sweepZone',
    aliases: ['SWEEP/ZONE', 'SWEEP / ZONE', 'SWP/ZN', 'SWP / ZN', 'SWEEP ZONE', 'ยิงกวาดเป็นเขต'],
  },
];

export const PROJECTILE_OPTIONS = [
  {
    value: 'HE',
    english: 'HE',
    thai: 'ระเบิด',
    thaiAbbr: 'รบ.',
    aliases: ['ระเบิด', 'รบ.'],
  },
  {
    value: 'WP',
    english: 'WP',
    thai: 'ควันขาว',
    thaiAbbr: 'คข.',
    aliases: ['ควันขาว', 'คข.'],
  },
  {
    value: 'ICM',
    english: 'ICM',
    thai: 'ระเบิดปรับปรุง',
    thaiAbbr: 'ICM',
    aliases: ['ระเบิดปรับปรุง'],
  },
  {
    value: 'ILLUM',
    english: 'ILLUM',
    thai: 'กระสุนส่องแสง',
    thaiAbbr: 'สส.',
    aliases: ['ILLUMINATION', 'กระสุนส่องแสง', 'สส.'],
  },
  {
    value: 'SMOKE',
    english: 'SMOKE',
    thai: 'ควัน',
    thaiAbbr: 'ค.',
    aliases: ['ควัน', 'ค.'],
  },
  {
    value: 'RAP',
    english: 'RAP',
    thai: 'ต่อระยะ',
    thaiAbbr: 'ต่อระยะ',
    aliases: ['ต่อระยะ'],
  },
];
export const PROJECTILES = PROJECTILE_OPTIONS.map(option => option.value);
export const FUZE_TYPES = ['QUICK', 'DELAY', 'TIME', 'VT', 'PROX', 'MTSQ', 'PD'];
export const FIRE_ORDER_EFFECT_FUZE_TYPES = ['QUICK', 'TIME', 'VT'];
export const SHEAF_OPTIONS = [
  { value: 'PARALLEL', label: 'กรวยปกติ', aliases: ['NORMAL', 'NORMAL SHEAF', 'PARALLEL SHEAF', 'กรวยปกติ'] },
  { value: 'CONVERGED', label: 'กรวยปิด', aliases: ['CONVERGE', 'CONVERGED SHEAF', 'CLOSED', 'CLOSED SHEAF', 'กรวยปิด'] },
  { value: 'OPEN', label: 'กรวยเปิด', aliases: ['OPEN SHEAF', 'กรวยเปิด'] },
  { value: 'SPECIAL', label: 'กรวยพิเศษ', aliases: ['SPECIAL SHEAF', 'กรวยพิเศษ'] },
];
export const SHEAF_TYPES = SHEAF_OPTIONS.map(option => option.value);
export const UNIT_TO_FIRE_OPTIONS = [
  {
    value: 'BATTERY',
    label: 'ร้อย.472',
    gunCount: 4,
    aliases: ['BTRY', 'กองร้อย', 'ร้อย', 'ร้อย.472', 'ร้อย.ป.472'],
  },
  {
    value: '1ST_PLT',
    label: 'มว.1',
    gunCount: 2,
    aliases: ['PLATOON', '1ST PLT', '1ST_PLT', '1 PLT', 'PLT 1', 'มว.1'],
  },
  {
    value: '2ND_PLT',
    label: 'มว.2',
    gunCount: 2,
    aliases: ['2ND PLT', '2ND_PLT', '2 PLT', 'PLT 2', 'มว.2'],
  },
  {
    value: 'LEFT',
    label: 'คู่ซ้าย',
    gunCount: 2,
    aliases: ['คู่ซ้าย'],
  },
  {
    value: 'CENTER',
    label: 'คู่กลาง',
    gunCount: 2,
    aliases: ['CENTRE', 'คู่กลาง'],
  },
  {
    value: 'RIGHT',
    label: 'คู่ขวา',
    gunCount: 2,
    aliases: ['คู่ขวา'],
  },
  { value: '#1', label: '#1', gunCount: 1 },
  { value: '#2', label: '#2', gunCount: 1 },
  { value: '#3', label: '#3', gunCount: 1 },
  { value: '#4', label: '#4', gunCount: 1 },
];
export const UNITS_TO_FIRE = UNIT_TO_FIRE_OPTIONS.map(option => option.value);
export const CHARGES = ['CHG 1', 'CHG 2', 'CHG 3', 'CHG 4', 'CHG 4S', 'CHG 5', 'CHG 5S', 'CHG 6', 'CHG 6S', 'CHG 7'];
export const LOT_OPTIONS = ['งวดงาน ก', 'งวดงาน ข', 'งวดงาน ค'];
export const DEFAULT_FIRE_ORDER_LOT = LOT_OPTIONS[0];
export const DEFAULT_FIRE_ORDER_CHARGE = 'บจ. 4';
export const ADJ_PIECES = ['#1', '#2', '#3', '#4', '#5', '#6'];
export const BASIS_FOR_CORRECTIONS = ['GFT', 'TFT', 'Digital System', 'Met + VE'];

export function extractChargeValue(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const chgMatch = text.match(/\bCHG\s*([0-9]+(?:S|P|\+)?)(?![A-Z0-9])/i);
  const thaiMatch = text.match(/บจ\.?\s*([0-9]+(?:S|P|\+)?)(?![A-Z0-9])/i);
  const bareMatch = text.match(/^([0-9]+(?:S|P|\+)?)$/i);
  const charge = chgMatch?.[1] || thaiMatch?.[1] || bareMatch?.[1] || '';
  return charge.toUpperCase().replace(/\+$/, 'P');
}

export function formatChargeThaiLabel(value, fallback = '') {
  const charge = extractChargeValue(value);
  return charge ? `บจ. ${charge.replace(/P$/, '+')}` : fallback;
}

export function formatChargeCanonicalLabel(value, fallback = null) {
  const charge = extractChargeValue(value);
  return charge ? `CHG ${charge}` : fallback;
}

export function normalizeFireOrderEffectFuze(value, fallback = 'QUICK') {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'Q' || normalized === 'QUICK') return 'QUICK';
  if (normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ') return 'TIME';
  if (normalized === 'VT' || normalized === 'PROX') return 'VT';
  return FIRE_ORDER_EFFECT_FUZE_TYPES.includes(normalized) ? normalized : fallback;
}

export function normalizeFireOrderLot(value, fallback = DEFAULT_FIRE_ORDER_LOT) {
  const text = String(value || '').trim();
  if (!text) return fallback;
  if (LOT_OPTIONS.includes(text)) return text;
  const thaiMatch = text.match(/งวดงาน\s*([กขค])|^([กขค])$/);
  if (thaiMatch) return `งวดงาน ${thaiMatch[1] || thaiMatch[2]}`;
  const upper = text.toUpperCase();
  if (/\bLOT\s*A\b|LOT\s*A\//.test(upper)) return 'งวดงาน ก';
  if (/\bLOT\s*B\b|LOT\s*B\//.test(upper)) return 'งวดงาน ข';
  if (/\bLOT\s*C\b|LOT\s*C\//.test(upper)) return 'งวดงาน ค';
  return fallback;
}

export function combineFireOrderLotCharge(lot, charge, fallback = `${DEFAULT_FIRE_ORDER_LOT} ${DEFAULT_FIRE_ORDER_CHARGE}`) {
  const lotLabel = normalizeFireOrderLot(lot, '');
  const chargeLabel = formatChargeThaiLabel(charge);
  return [lotLabel, chargeLabel].filter(Boolean).join(' ') || fallback;
}

export function parseFireOrderLotCharge(value, {
  fallbackLot = DEFAULT_FIRE_ORDER_LOT,
  fallbackCharge = DEFAULT_FIRE_ORDER_CHARGE,
} = {}) {
  return {
    lot: normalizeFireOrderLot(value, fallbackLot),
    charge: formatChargeThaiLabel(value) || formatChargeThaiLabel(fallbackCharge) || fallbackCharge,
  };
}

export function normalizeFireOrderLotCharge(value, fallback = `${DEFAULT_FIRE_ORDER_LOT} ${DEFAULT_FIRE_ORDER_CHARGE}`) {
  const parsed = parseFireOrderLotCharge(value);
  return combineFireOrderLotCharge(parsed.lot, parsed.charge, fallback);
}

function normalizeSpecialInstructionAlias(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
}

const SPECIAL_INSTRUCTION_ALIAS_MAP = SPECIAL_INSTRUCTION_OPTIONS.reduce((map, option) => {
  [option.value, option.english, option.englishAbbr, option.thai, option.thaiAbbr, ...(option.aliases || [])].forEach((alias) => {
    map.set(normalizeSpecialInstructionAlias(alias), option.value);
  });
  return map;
}, new Map([
  [normalizeSpecialInstructionAlias('WHEN READY'), ''],
  [normalizeSpecialInstructionAlias('WR'), ''],
]));

export function normalizeSpecialInstructionValue(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const normalized = SPECIAL_INSTRUCTION_ALIAS_MAP.get(normalizeSpecialInstructionAlias(raw));
  return normalized === undefined ? raw : normalized;
}

export function getSpecialInstructionOption(value) {
  const canonical = normalizeSpecialInstructionValue(value);
  return SPECIAL_INSTRUCTION_OPTIONS.find(option => option.value === canonical) || null;
}

export function normalizeSpecialInstructions(value, { preserveUnknown = true } = {}) {
  let rawValues = [];
  if (Array.isArray(value)) {
    rawValues = value;
  } else {
    const rawString = String(value || '').trim();
    const wholeValue = normalizeSpecialInstructionValue(rawString);
    rawValues = wholeValue && getSpecialInstructionOption(wholeValue)
      ? [rawString]
      : rawString
      .split(/\s+\/\s+|,\s*/)
      .map(item => item.trim())
      .filter(Boolean);
  }
  const normalized = rawValues
    .map(item => normalizeSpecialInstructionValue(item))
    .filter(Boolean)
    .filter(item => preserveUnknown || getSpecialInstructionOption(item));
  const selected = new Set(normalized);
  return [
    ...SPECIAL_INSTRUCTION_OPTIONS
      .map(option => option.value)
      .filter(valueKey => selected.has(valueKey)),
    ...normalized.filter(item => !getSpecialInstructionOption(item)),
  ];
}

export function getSpecialInstructionValueList(value) {
  return normalizeSpecialInstructions(value, { preserveUnknown: false });
}

export function normalizeSpecialInstructionDetails(details = {}, selectedInstructions = null) {
  const selected = selectedInstructions ? new Set(getSpecialInstructionValueList(selectedInstructions)) : null;
  return Object.entries(details || {}).reduce((result, [key, detail]) => {
    const option = getSpecialInstructionOption(key);
    if (!option?.requiresMils) return result;
    if (selected && !selected.has(option.value)) return result;
    const rawMils = typeof detail === 'object' && detail !== null ? detail.mils : detail;
    if (rawMils == null || rawMils === '') return result;
    const numericMils = Number(rawMils);
    result[option.value] = {
      mils: Number.isFinite(numericMils) && Number.isInteger(numericMils)
        ? Math.trunc(numericMils)
        : String(rawMils).trim(),
    };
    return result;
  }, {});
}

export function formatSpecialInstructions(value, { details = {}, field = 'thai', separator = ' / ' } = {}) {
  if (value == null || value === '') return '';
  const rawValues = normalizeSpecialInstructions(value);
  if (!rawValues.length) return '';
  const normalizedDetails = normalizeSpecialInstructionDetails(details, rawValues);
  return rawValues
    .map((item) => {
      const option = getSpecialInstructionOption(item);
      const label = option?.[field] || String(item || '').trim();
      const mils = option?.requiresMils ? normalizedDetails[option.value]?.mils : null;
      return mils == null || mils === '' ? label : `${label} ${mils} mils`;
    })
    .filter(Boolean)
    .join(separator);
}

function normalizeProjectileAlias(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
}

const PROJECTILE_ALIAS_MAP = PROJECTILE_OPTIONS.reduce((map, option) => {
  [option.value, option.english, option.thai, option.thaiAbbr, ...(option.aliases || [])].forEach((alias) => {
    map.set(normalizeProjectileAlias(alias), option.value);
  });
  return map;
}, new Map());

export function normalizeProjectile(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return PROJECTILE_ALIAS_MAP.get(normalizeProjectileAlias(raw)) || raw;
}

export function getProjectileOption(value) {
  const canonical = normalizeProjectile(value);
  return PROJECTILE_OPTIONS.find(option => option.value === canonical) || null;
}

export function formatProjectileLabel(value, { field = 'thaiAbbr', includeEnglish = false } = {}) {
  const option = getProjectileOption(value);
  if (!option) return value || '';
  const label = option[field] || option.thaiAbbr || option.value;
  return includeEnglish ? `${label} (${option.value})` : label;
}

export function formatRoundsLabel(value, fallback = '') {
  const match = String(value ?? '').match(/\d+(?:\.\d+)?/);
  if (!match) return fallback;
  const count = Number(match[0]);
  if (!Number.isFinite(count)) return fallback;
  return `${Number.isInteger(count) ? Math.trunc(count) : count} ROUND(S)`;
}

export function formatCircledNumber(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) return String(value ?? '');
  if (count <= 20) return String.fromCodePoint(0x245f + count);
  if (count <= 35) return String.fromCodePoint(0x3250 + (count - 20));
  if (count <= 50) return String.fromCodePoint(0x32b0 + (count - 35));
  return String(value);
}

function normalizeSheafAlias(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
}

const SHEAF_ALIAS_MAP = SHEAF_OPTIONS.reduce((map, option) => {
  [option.value, option.label, ...(option.aliases || [])].forEach((alias) => {
    map.set(normalizeSheafAlias(alias), option.value);
  });
  return map;
}, new Map());

export function normalizeSheafType(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return SHEAF_ALIAS_MAP.get(normalizeSheafAlias(raw)) || raw;
}

export function getSheafOption(value) {
  const canonical = normalizeSheafType(value);
  return SHEAF_OPTIONS.find(option => option.value === canonical) || null;
}

export function formatSheafLabel(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return getSheafOption(raw)?.label || raw;
}

function normalizeUnitToFireAlias(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
}

const UNIT_TO_FIRE_ALIAS_MAP = UNIT_TO_FIRE_OPTIONS.reduce((map, option) => {
  [option.value, option.label, ...(option.aliases || [])].forEach((alias) => {
    map.set(normalizeUnitToFireAlias(alias), option.value);
  });
  return map;
}, new Map());

export function normalizeUnitToFire(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return UNIT_TO_FIRE_ALIAS_MAP.get(normalizeUnitToFireAlias(raw)) || raw;
}

export function getUnitToFireOption(value) {
  const canonical = normalizeUnitToFire(value);
  return UNIT_TO_FIRE_OPTIONS.find(option => option.value === canonical) || null;
}

function formatBatteryUnitToFireLabel(firingUnit) {
  const raw = formatFiringUnitName(firingUnit);
  if (!raw) return '';
  return String(raw)
    .trim()
    .replace(/^ร้อย\.ป\./, 'ร้อย.')
    .replace(/^ร้อยป\./, 'ร้อย.')
    .replace(/^ร้อย\s*ป\./, 'ร้อย.');
}

export function formatUnitToFireLabel(value, options = {}) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (normalizeUnitToFire(raw) === 'BATTERY') {
    const firingUnitLabel = formatBatteryUnitToFireLabel(options?.firingUnit);
    if (firingUnitLabel) return firingUnitLabel;
  }
  return getUnitToFireOption(raw)?.label || raw;
}

export function isBatteryUnitToFire(value) {
  return normalizeUnitToFire(value) === 'BATTERY';
}

export function getUnitToFireGunCount(value, { batteryGunCount } = {}) {
  const canonical = normalizeUnitToFire(value);
  if (canonical === 'BATTERY') {
    const configured = Number(batteryGunCount);
    return Number.isFinite(configured) && configured > 0 ? configured : 4;
  }

  const option = UNIT_TO_FIRE_OPTIONS.find(item => item.value === canonical);
  if (option) return option.gunCount;
  if (/^#\d+$/.test(String(canonical))) return 1;
  return 1;
}

export function milsToCardinal(mils) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((mils % 6400) + 6400) % 6400 / 800) % 8;
  return dirs[idx];
}

export function dtgNow() {
  return formatDtgStamp(new Date());
}

export function formatFdcDtg(date = new Date()) {
  return formatDtgStamp(date);
}

export function formatFuzeLabel(value) {
  const raw = String(value || '').trim();
  const normalized = raw.toUpperCase();
  if (normalized === 'Q' || normalized === 'QUICK') return 'ช.ไว';
  if (normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ') return 'ช.เวลา';
  if (normalized === 'VT' || normalized === 'PROX') return 'ช.วีที';
  if (normalized === 'DELAY' || normalized === 'DLY') return 'ช.ถ่วง';
  if (normalized === 'PD' || normalized === 'POINT DETONATING') return 'ช.กระทบ';
  return raw;
}

export function missionDisplayName(mission) {
  if (!mission) return '—';
  if (mission.targetNumber) return mission.targetNumber;
  if (mission.cff?.targetNumber) return mission.cff.targetNumber;
  if (mission.cffNumber) return `CFF#${mission.cffNumber}`;
  return 'CFF#—';
}
