const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();
const CSV_DIR = path.resolve(__dirname, '../../Firing Table/M56_CSV');

function readCsv(filename) {
  const text = fs.readFileSync(path.join(CSV_DIR, filename), 'utf-8');
  return text.split('\n').map(l => l.trim()).filter(Boolean);
}

function parseA(lines) {
  // LineNo,QE_min(mil),QE_max(mil)
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 3) return null;
    const lineNo = parseInt(c[0], 10);
    const qeMin = parseFloat(c[1]);
    const qeMax = parseFloat(c[2]);
    if (!Number.isFinite(lineNo) || !Number.isFinite(qeMin) || !Number.isFinite(qeMax)) return null;
    return {
      LineNo: lineNo,
      'QE_min(mil)': qeMin,
      'QE_max(mil)': qeMax,
    };
  }).filter(Boolean);
}

function parseB(lines) {
  // MET_LINE,HEIGHT_TRAJECTORY_BASE_M
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 2) return null;
    const metLine = String(c[0] || '').trim();
    const heightTrajectoryBaseM = parseFloat(c[1]);
    if (!metLine || !Number.isFinite(heightTrajectoryBaseM)) return null;
    return {
      met_line: metLine,
      height_trajectory_base_m: heightTrajectoryBaseM,
    };
  }).filter(Boolean);
}

function parseK(lines) {
  // CHT RG,HEIGHT_TRAJECTORY_BASE_M,Curve
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 3) return null;
    const chtRg = parseFloat(c[0]);
    const heightTrajectoryBaseM = parseFloat(c[1]);
    const curve = parseInt(c[2], 10);
    if (!Number.isFinite(chtRg) || !Number.isFinite(heightTrajectoryBaseM) || !Number.isFinite(curve)) return null;
    return {
      cht_rg: chtRg,
      height_trajectory_base_m: heightTrajectoryBaseM,
      curve,
    };
  }).filter(Boolean);
}

function parseF(lines) {
  // Range,Elevation,FuzeSetting,DeltaFS_per10mHOB,DR,Fork,TOF,Drift,
  // CrossWind,MV_Dec,MV_Inc,HeadWind,TailWind,Temp_Dec,Temp_Inc,
  // Dens_Dec,Dens_Inc,Wt_Dec,Wt_Inc,Curve
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 20) return null;
    const range = parseFloat(c[0]);
    if (!range) return null; // skip range=0 metadata
    let deltaFsPer10mHob = parseFloat(c[3]);
    // Source typo guard:
    // 105mm_Charge4_TableF.csv | curve 0 | range 2300 stores `11` but the table sequence
    // around it is `0.11`, so keep the decimal-corrected value in DB.
    if (range === 2300 && parseInt(c[19], 10) === 0 && deltaFsPer10mHob === 11) {
      deltaFsPer10mHob = 0.11;
    }

    return {
      range,
      elevation_mils:          parseFloat(c[1]),
      fuze_setting_graze:      parseFloat(c[2]),
      delta_fs_per_10m_hob:    deltaFsPer10mHob,
      delta_range_per_mil:     parseFloat(c[4]),
      fork:                    parseFloat(c[5]),
      tof_sec:                 parseFloat(c[6]),
      drift_mils:              parseFloat(c[7]),
      col9_crosswind:          parseFloat(c[8]),
      col10_mv_decrease:       parseFloat(c[9]),
      col11_mv_increase:       parseFloat(c[10]),
      col12_headwind:          parseFloat(c[11]),
      col13_tailwind:          parseFloat(c[12]),
      col14_temp_decrease:     parseFloat(c[13]),
      col15_temp_increase:     parseFloat(c[14]),
      col16_density_decrease:  parseFloat(c[15]),
      col17_density_increase:  parseFloat(c[16]),
      col18_weight_decrease:   parseFloat(c[17]),
      col19_weight_increase:   parseFloat(c[18]),
      curve:                   parseInt(c[19], 10),
    };
  }).filter(Boolean);
}

function parseG(lines) {
  // Range,Elevation,PE_R,PE_D,PE_HB,PE_TB,PE_RB,
  // AngleOfFall,Cot_AngleOfFall,TerminalVelocity,MaxOrdinate,
  // CSF_plus,CSF_minus,Curve
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 14 || c[0] === '') return null;
    const range = parseFloat(c[0]);
    if (!range) return null;
    const elevation = parseFloat(c[1]);
    const sourceCurve = parseInt(c[13], 10);
    // Table G CSVs are not consistent about Curve; high-angle rows are the
    // elevated branch and stay at or above 800 mils.
    const inferredHighAngle = Number.isFinite(elevation) && elevation >= 800;
    return {
      range,
      elevation_mils:    elevation,
      pe_r:              parseFloat(c[2]),
      pe_d:              parseFloat(c[3]),
      pe_hb:             parseFloat(c[4]),
      pe_tb:             parseFloat(c[5]),
      pe_rb:             parseFloat(c[6]),
      angle_of_fall:     parseFloat(c[7]),
      cot_angle_of_fall: parseFloat(c[8]),
      terminal_velocity: parseFloat(c[9]),
      max_ordinate:      parseFloat(c[10]),
      csf_plus:          parseFloat(c[11]),
      // CSF- must remain negative in the stored table data.
      csf_minus:         -Math.abs(parseFloat(c[12])),
      curve:             Number.isFinite(sourceCurve) && sourceCurve === 1 ? 1 : (inferredHighAngle ? 1 : 0),
    };
  }).filter(Boolean);
}

function formatCsfFixed3(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toFixed(3) : value;
}

function preserveCharge7ReverseCsfPrecision(rows) {
  const reverseCsfRanges = new Set([6000, 6500, 7000, 7500, 8000, 8500, 9000, 9500]);
  return rows.map((row) => {
    if (!reverseCsfRanges.has(Number(row.range)) || Number(row.elevation_mils) >= 800) {
      return row;
    }
    return {
      ...row,
      csf_plus: formatCsfFixed3(row.csf_plus),
      csf_minus: formatCsfFixed3(row.csf_minus),
    };
  });
}

function parseIllumA(lines) {
  // ILLUM M314A3 Table A is a firing-data table in the M56 source:
  // Range, Elevation, FS, delta FS, DR, max ordinate, reserved, Curve.
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 8) return null;
    const range = parseFloat(c[0]);
    if (!range) return null;
    return {
      range,
      elevation_mils:          parseFloat(c[1]),
      fuze_setting_graze:      parseFloat(c[2]),
      delta_fs_per_10m_hob:    parseFloat(c[3]),
      delta_range_per_mil:     parseFloat(c[4]),
      max_ordinate:            parseFloat(c[5]),
      reserved:                parseFloat(c[6]),
      curve:                   parseInt(c[7], 10),
    };
  }).filter(Boolean);
}

function parseE(lines) {
  // Supports both:
  // TEMP_C,TEMP_F,DELTA_V_MS,Curve
  // Temp_F,DeltaMV_ms,Curve
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 3) return null;
    const hasTempC = c.length >= 4;
    return {
      temp_f:       parseFloat(hasTempC ? c[1] : c[0]),
      delta_mv_ms:  parseFloat(hasTempC ? c[2] : c[1]),
      curve:        parseInt(hasTempC ? c[3] : c[2], 10),
    };
  }).filter(r => r && !isNaN(r.temp_f));
}

function parseH(lines) {
  // Range,Azimuth,RangeCorr,Curve
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 4) return null;
    return {
      range:      parseFloat(c[0]),
      azimuth:    parseFloat(c[1]),
      range_corr: parseFloat(c[2]),
      curve:      parseInt(c[3], 10),
    };
  }).filter(r => r && !isNaN(r.range));
}

function parseI(lines) {
  // Latitude_deg,Range,Azimuth,DeflCorr,Curve
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 5) return null;
    return {
      latitude_deg: parseFloat(c[0]),
      range:        parseFloat(c[1]),
      azimuth:      parseFloat(c[2]),
      defl_corr:    parseFloat(c[3]),
      curve:        parseInt(c[4], 10),
    };
  }).filter(r => r && !isNaN(r.latitude_deg));
}

function parseJ(lines) {
  // FuzeSetting,FS_MV_Dec,FS_MV_Inc,FS_HeadWind,FS_TailWind,
  // FS_AirDens_Dec,FS_AirDens_Inc,FS_AirTemp_Dec,FS_AirTemp_Inc,
  // FS_ProjWt_Dec,FS_ProjWt_Inc[,Curve]
  // Header order matches source values; do not swap data columns.
  return lines.slice(1).map(l => {
    const c = l.split(',');
    if (c.length < 11) return null;
    return {
      fuze_setting:    parseFloat(c[0]),
      fs_mv_dec:       parseFloat(c[1]),
      fs_mv_inc:       parseFloat(c[2]),
      fs_headwind:     parseFloat(c[3]),
      fs_tailwind:     parseFloat(c[4]),
      fs_dens_dec:     parseFloat(c[5]),
      fs_dens_inc:     parseFloat(c[6]),
      fs_temp_dec:     parseFloat(c[7]),
      fs_temp_inc:     parseFloat(c[8]),
      fs_wt_dec:       parseFloat(c[9]),
      fs_wt_inc:       parseFloat(c[10]),
      curve:           Number.isFinite(parseInt(c[11], 10)) ? parseInt(c[11], 10) : 0,
    };
  }).filter(r => r && !isNaN(r.fuze_setting));
}

async function upsertTable(id, name, weaponType, charge, tableType, data) {
  await prisma.firingTable.upsert({
    where: { weaponType_charge_tableType: { weaponType, charge, tableType } },
    update: { name, data },
    create: { id, name, weaponType, charge, tableType, data },
  });
  console.log(`  ${tableType}: ${data.length} rows`);
}

const TABLE_PARSERS = {
  A: parseA,
  B: parseB,
  E: parseE,
  F: parseF,
  G: parseG,
  H: parseH,
  I: parseI,
  J: parseJ,
  K: parseK,
};

function chargeDisplay(chargeToken) {
  return `CHG ${String(chargeToken).replace(/^Charge/i, '')}`;
}

function chargeSlug(charge) {
  return String(charge).toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
}

function m1TableName(charge, tableType) {
  return `105mm M1 ${charge} — Table ${tableType}`;
}

function parseM1CsvFilename(filename) {
  const match = filename.match(/^105mm_(Charge\dP?)_Table([ABEFGHIJK])\.csv$/);
  if (!match) return null;
  return {
    filename,
    charge: chargeDisplay(match[1]),
    tableType: match[2],
  };
}

function parseIllumCsvFilename(filename) {
  const match = filename.match(/^105mm_ILLUM_M314A3_Charge(\d)_TableA\.csv$/);
  if (!match) return null;
  return {
    filename,
    charge: `CHG ${match[1]}`,
    tableType: 'A',
  };
}

function parseM1Table(filename, tableType, charge) {
  const parser = TABLE_PARSERS[tableType];
  if (!parser) return null;
  const rows = parser(readCsv(filename));
  return tableType === 'G' && charge === 'CHG 7'
    ? preserveCharge7ReverseCsfPrecision(rows)
    : rows;
}

async function seedM1Tables() {
  const weaponType = '105mm';
  const files = fs.readdirSync(CSV_DIR)
    .map(parseM1CsvFilename)
    .filter(Boolean)
    .sort((a, b) => (
      a.charge.localeCompare(b.charge, undefined, { numeric: true })
      || a.tableType.localeCompare(b.tableType)
    ));

  console.log('Seeding 105mm M1 firing tables:');
  for (const entry of files) {
    const data = parseM1Table(entry.filename, entry.tableType, entry.charge);
    if (!data) continue;
    const id = `m56-105mm-${chargeSlug(entry.charge)}-${entry.tableType}`;
    await upsertTable(id, m1TableName(entry.charge, entry.tableType), weaponType, entry.charge, entry.tableType, data);
  }
}

async function seedIllumTables() {
  const weaponType = '105mm ILLUM M314A3';
  const files = fs.readdirSync(CSV_DIR)
    .map(parseIllumCsvFilename)
    .filter(Boolean)
    .sort((a, b) => a.charge.localeCompare(b.charge, undefined, { numeric: true }));

  console.log('Seeding 105mm ILLUM M314A3 tables:');
  for (const entry of files) {
    const data = parseIllumA(readCsv(entry.filename));
    const id = `m56-105mm-illum-m314a3-${chargeSlug(entry.charge)}-${entry.tableType}`;
    await upsertTable(id, `105mm ILLUM M314A3 ${entry.charge} — Table ${entry.tableType}`, weaponType, entry.charge, entry.tableType, data);
  }
}

async function main() {
  // ─── Users ───────────────────────────────────────────────────────────────
  const users = [
    { username: 'admin',    password: 'admin1234',    role: 'ADMIN',    displayName: 'ผู้ดูแลระบบ' },
    { username: 'fdo',      password: 'fdo1234',      role: 'FDO',      displayName: 'นายทหารอำนวยการยิง (FDO)' },
    { username: 'computer', password: 'computer1234', role: 'COMPUTER', displayName: 'เสมียนคำนวณ (Computer)' },
    { username: 'hco',      password: 'hco1234',      role: 'HCO',      displayName: 'เสมียนแผนที่ (HCO)' },
  ];
  for (const u of users) {
    const hash = await bcrypt.hash(u.password, 10);
    await prisma.user.upsert({
      where: { username: u.username },
      update: { passwordHash: hash, role: u.role, displayName: u.displayName },
      create: { username: u.username, passwordHash: hash, role: u.role, displayName: u.displayName },
    });
  }
  console.log('Users seeded');

  await seedM1Tables();
  await seedIllumTables();

  console.log('Seed complete');
}

main().catch(console.error).finally(() => prisma.$disconnect());
