import api from './api';
import { computeSafetyDiagram, resolveSafetyPointAol } from '../components/Safety/safetyMath';
import { executeSafetyBlockSnapshot, getSafetyTRuntime } from '../components/Safety/SafetyPanel';
import { buildFiringPointActivationLayPatch } from './firingPointLay';

export function stripSafetyTransient(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
  const {
    traverseLimits,
    safetyBlockExecutionsByPointCharge,
    safetyBlockExecutions,
    aolModeByPoint,
    manualAolByPoint,
    ...rest
  } = config;
  return rest;
}

export async function activateFiringPointWithSafety({
  scenario,
  point,
  firingUnitId = '',
  updateSafetyConfig,
  primaryCharge = '',
  primaryRangeKContext = null,
}) {
  const activeFiringUnitId = String(firingUnitId || point?.firingUnitId || '');
  if (!scenario?.id || !point?.id || !activeFiringUnitId) {
    throw new Error('Firing Point ไม่ครบ');
  }

  const corners = Array.isArray(scenario?.safetyConfig?.corners)
    ? scenario.safetyConfig.corners.slice(0, 4)
    : [];
  const hasSafetyArea = corners.length === 4;
  const aolResolution = resolveSafetyPointAol(point, corners, scenario?.safetyConfig);
  const selectedAol = aolResolution.activeAol;
  const selectedUnit = (scenario?.firingUnits || []).find((unit) => String(unit.id) === activeFiringUnitId) || null;
  if (hasSafetyArea && selectedAol == null) {
    throw new Error(aolResolution.invalidReason || 'INVALID GTL');
  }
  const activePointPatch = buildFiringPointActivationLayPatch({ point, firingUnit: selectedUnit, selectedAol });
  const activePayload = {
    firingPointId: point.id,
    ...activePointPatch,
  };
  const patchedPoint = {
    ...point,
    ...activePointPatch,
  };
  const activeUnitSnapshot = {
    activeFiringPointId: point.id,
    azimuthOfLay: patchedPoint.azimuthOfLay ?? null,
    deflection: patchedPoint.deflection ?? null,
  };

  await api.put(`/firing-units/${activeFiringUnitId}/active-firing-point`, activePayload);

  let nextSafetyConfig = stripSafetyTransient(scenario?.safetyConfig);
  let diagram = null;
  if (hasSafetyArea && selectedAol != null && point.easting != null && point.northing != null && updateSafetyConfig) {
    diagram = computeSafetyDiagram(point.easting, point.northing, corners, 3, selectedAol);
    if (diagram) {
      const savedConfig = await updateSafetyConfig({
        ...nextSafetyConfig,
        corners,
        gunId: activeFiringUnitId,
        firingPointId: point.id,
        diagram,
      }, { silent: true });
      nextSafetyConfig = savedConfig || {
        ...nextSafetyConfig,
        corners,
        gunId: activeFiringUnitId,
        firingPointId: point.id,
        diagram,
      };
    }
  }

  const existingPoints = scenario?.firingPoints || [];
  const pointExists = existingPoints.some((item) => String(item.id) === String(point.id));
  const patchedScenario = {
    ...scenario,
    firingUnits: (scenario?.firingUnits || []).map((item) => (
      String(item.id) === activeFiringUnitId
        ? { ...item, ...activeUnitSnapshot }
        : item
    )),
    firingPoints: pointExists
      ? existingPoints.map((item) => (String(item.id) === String(point.id) ? patchedPoint : item))
      : [...existingPoints, patchedPoint],
    safetyConfig: nextSafetyConfig,
  };

  let safetyExecuted = false;
  let safetyExecuteError = null;
  if (diagram && primaryCharge && updateSafetyConfig) {
    const runtime = getSafetyTRuntime({
      scenario: patchedScenario,
      selectedGunId: activeFiringUnitId,
      selectedFiringPointId: point.id,
      primaryCharge,
      primaryRangeKContext,
      fallbackToFirst: true,
    });
    if (runtime.canExecuteBlock) {
      try {
        await executeSafetyBlockSnapshot({
          scenario: patchedScenario,
          updateSafetyConfig,
          selectedGunId: activeFiringUnitId,
          selectedFiringPointId: point.id,
          primaryCharge,
          primaryRangeKContext,
          fallbackToFirst: true,
        });
        safetyExecuted = true;
      } catch (error) {
        safetyExecuteError = error;
      }
    }
  }

  return {
    patchedPoint,
    patchedScenario,
    centeredAol: aolResolution.autoAol,
    activeAol: selectedAol,
    aolMode: aolResolution.mode,
    diagram,
    safetyExecuted,
    safetyExecuteError,
  };
}
