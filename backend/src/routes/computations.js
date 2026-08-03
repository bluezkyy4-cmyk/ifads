const express = require('express');
const prisma = require('../db/prisma');
const { authenticate } = require('../middleware/auth');
const { computeConcurrentMet, computeChartData, computeAngleT, computeSubsequentCorrection, computeSubsequentMet } = require('../services/computationEngine');

const router = express.Router();

router.use(authenticate);

// Compute chart data (range + deflection) from grid coords
router.post('/chart-data', async (req, res) => {
  try {
    const { gpEasting, gpNorthing, tgtEasting, tgtNorthing, azimuthOfLay, baseDeflection } = req.body;
    const result = computeChartData({ gpEasting, gpNorthing, tgtEasting, tgtNorthing, azimuthOfLay, baseDeflection });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Main concurrent met computation
router.post('/concurrent-met', async (req, res) => {
  try {
    const { firingTableId, chartRange, chartDeflection, targetAltitude, gunAltitude, met, fuzeType } = req.body;
    const ft = await prisma.firingTable.findUnique({ where: { id: firingTableId } });
    if (!ft) return res.status(404).json({ error: 'Firing table not found' });

    const result = computeConcurrentMet({
      chartRange,
      chartDeflection,
      targetAltitude,
      gunAltitude,
      met,
      tableData: ft.data,
      fuzeType,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Angle T
router.post('/angle-t', (req, res) => {
  const { otAzimuthMils, gtAzimuthMils } = req.body;
  res.json({ angleT: computeAngleT(otAzimuthMils, gtAzimuthMils) });
});

// Subsequent Met (TC 3-09.81 Ch.11 Sec.IV) — new met message + position constants from concurrent
router.post('/subsequent-met', async (req, res) => {
  try {
    const { firingTableId, chartRange, chartDeflection, targetAltitude, gunAltitude, met, fuzeType, posConstants } = req.body;
    const ft = await prisma.firingTable.findUnique({ where: { id: firingTableId } });
    if (!ft) return res.status(404).json({ error: 'Firing table not found' });
    const result = computeSubsequentMet({ chartRange, chartDeflection, targetAltitude, gunAltitude, met, tableData: ft.data, fuzeType, posConstants });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Subsequent correction
router.post('/subsequent', async (req, res) => {
  try {
    const { firingTableId, prevDeflection, prevQE, prevFuzeSetting, corrections, chartRange, deltaFsPer10mHob } = req.body;
    let tableData = [];
    if (firingTableId) {
      const ft = await prisma.firingTable.findUnique({ where: { id: firingTableId } });
      if (ft) tableData = ft.data;
    }
    const result = computeSubsequentCorrection({ prevDeflection, prevQE, prevFuzeSetting, corrections, tableData, chartRange, deltaFsPer10mHob });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
