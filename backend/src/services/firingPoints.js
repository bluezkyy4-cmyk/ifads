const {
  FIRING_POINT_ORDER_BY,
  nextFiringPointSortOrder,
} = require('./firingPointOrder');

function hydrateFiringUnitLocation(unit) {
  if (!unit) return unit;
  const activePoint = unit.activeFiringPoint || null;
  return {
    ...unit,
    easting: activePoint?.easting ?? null,
    northing: activePoint?.northing ?? null,
    altitude: activePoint?.altitude ?? null,
    azimuthOfLay: activePoint?.azimuthOfLay ?? unit.azimuthOfLay ?? null,
    deflection: activePoint?.deflection ?? unit.deflection ?? null,
  };
}

function hydrateScenarioFiringUnitLocations(scenario) {
  if (!scenario) return scenario;
  return {
    ...scenario,
    firingUnits: (scenario.firingUnits || []).map(hydrateFiringUnitLocation),
  };
}

async function ensureLegacyFiringPoints(prisma, scenarioId) {
  const units = await prisma.firingUnit.findMany({
    where: { scenarioId },
    include: {
      firingPoints: { orderBy: FIRING_POINT_ORDER_BY },
      activeFiringPoint: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  for (const unit of units) {
    if (unit.activeFiringPointId) continue;

    if (unit.firingPoints.length > 0) {
      const point = unit.firingPoints[0];
      await prisma.firingUnit.update({
        where: { id: unit.id },
        data: {
          activeFiringPointId: point.id,
          azimuthOfLay: point.azimuthOfLay ?? unit.azimuthOfLay,
          deflection: point.deflection ?? unit.deflection,
        },
      });
      continue;
    }

    if (unit.easting == null || unit.northing == null || unit.altitude == null) continue;

    const sortOrder = await nextFiringPointSortOrder(prisma, scenarioId);
    const point = await prisma.firingPoint.create({
      data: {
        scenarioId,
        firingUnitId: unit.id,
        sortOrder,
        name: `${unit.unitName || unit.shortName || unit.callSign || 'FU'} FP-1`,
        easting: unit.easting,
        northing: unit.northing,
        altitude: unit.altitude,
        azimuthOfLay: unit.azimuthOfLay,
        deflection: unit.deflection,
      },
    });

    await prisma.firingUnit.update({
      where: { id: unit.id },
      data: {
        activeFiringPointId: point.id,
        azimuthOfLay: point.azimuthOfLay,
        deflection: point.deflection,
      },
    });
  }
}

module.exports = {
  ensureLegacyFiringPoints,
  hydrateFiringUnitLocation,
  hydrateScenarioFiringUnitLocations,
};
