const express = require('express');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { buildFiringTableRangeMeta } = require('../services/firingTableCatalog');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.use(authenticate);

const TABLE_J_SOURCE_ORDER = [
  'fuze_setting',
  'fs_mv_dec',
  'fs_mv_inc',
  'fs_headwind',
  'fs_tailwind',
  'fs_dens_dec',
  'fs_dens_inc',
  'fs_temp_dec',
  'fs_temp_inc',
  'fs_wt_dec',
  'fs_wt_inc',
  'curve',
];

function orderTableJRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const ordered = {};
  for (const key of TABLE_J_SOURCE_ORDER) {
    if (Object.prototype.hasOwnProperty.call(row, key)) ordered[key] = row[key];
  }
  for (const key of Object.keys(row)) {
    if (!Object.prototype.hasOwnProperty.call(ordered, key)) ordered[key] = row[key];
  }
  return ordered;
}

function serializeFiringTable(table) {
  if (!table || table.tableType !== 'J' || !Array.isArray(table.data)) return table;
  return {
    ...table,
    data: table.data.map(orderTableJRow),
  };
}

router.get('/', async (req, res) => {
  const where = {
    ...(req.query.charge ? { charge: String(req.query.charge) } : {}),
    ...(req.query.weaponType ? { weaponType: String(req.query.weaponType) } : {}),
    ...(req.query.tableType ? { tableType: String(req.query.tableType) } : {}),
  };
  const tables = await prisma.firingTable.findMany({
    where,
    select: { id: true, name: true, weaponType: true, charge: true, tableType: true, data: true },
    orderBy: [
      { weaponType: 'asc' },
      { charge: 'asc' },
      { tableType: 'asc' },
    ],
  });
  res.json(tables.map((table) => ({
    id: table.id,
    name: table.name,
    weaponType: table.weaponType,
    charge: table.charge,
    tableType: table.tableType,
    rowCount: Array.isArray(table.data) ? table.data.length : 0,
    rangeMeta: String(table.tableType || '').toUpperCase() === 'F'
      ? buildFiringTableRangeMeta(table.data)
      : null,
  })));
});

router.get('/:id', async (req, res) => {
  const table = await prisma.firingTable.findUnique({ where: { id: req.params.id } });
  if (!table) return res.status(404).json({ error: 'Not found' });
  res.json(serializeFiringTable(table));
});

router.post('/', requireRole('ADMIN'), async (req, res) => {
  const { name, weaponType, charge, data } = req.body;
  const table = await prisma.firingTable.create({ data: { name, weaponType, charge, data } });
  res.status(201).json(table);
});

router.post('/upload-csv', requireRole('ADMIN'), upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'CSV file required' });
  const { name, weaponType, charge } = req.body;

  try {
    const records = parse(req.file.buffer.toString(), {
      columns: true,
      skip_empty_lines: true,
      cast: (value, context) => {
        if (context.header) return value;
        const num = Number(value);
        return isNaN(num) ? value : num;
      },
    });
    const table = await prisma.firingTable.create({ data: { name, weaponType, charge, data: records } });
    res.status(201).json(table);
  } catch (err) {
    res.status(400).json({ error: 'CSV parse error: ' + err.message });
  }
});

router.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const { name, weaponType, charge, data } = req.body;
  const table = await prisma.firingTable.update({ where: { id: req.params.id }, data: { name, weaponType, charge, data } });
  res.json(table);
});

router.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  await prisma.firingTable.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

module.exports = router;
