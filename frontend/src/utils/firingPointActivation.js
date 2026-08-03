import api from './api';
import { computeSafetyDiagram, resolveSafetyPointAol } from '../components/Safety/safetyMath';
import { executeSafetyBlockSnapshot, getSafetyTRuntime } from '../components/Safety/SafetyPanel';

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
  updateSafetyConfig,
  primaryCharge = '',
  primaryRangeKContext = null,
}) {
  if (!scenario?.id || !point?.id || !point?.firingUnitId) {
    throw new Error('Firing Point ไม่ครบ');
  }

  const corners = Array.isArray(scenario?.safetyConfig?.corners)
    ? scenario.safetyConfig.corners.slice(0, 4)
    : [];
  const hasSafetyArea = corners.length === 4;
  const aolResolution = resolveSafetyPointAol(point, corners, scenario?.safetyConfig);
  const selectedAol = aolResolution.activeAol;
  if (hasSafetyArea && selectedAol == null) {
    throw new Error(aolResolution.invalidReason || 'INVALID GTL');
  }
  const activePointPatch = {
    deflection: 4400,
    ...(selectedAol != null ? { azimuthOfLay: selectedAol } : {}),
  };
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

  await api.put(`/firing-units/${point.firingUnitId}/active-firing-point`, activePayload);

  let nextSafetyConfig = stripSafetyTransient(scenario?.safetyConfig);
  let diagram = null;
  if (hasSafetyArea && selectedAol != null && point.easting != null && point.northing != null && updateSafetyConfig) {
    diagram = computeSafetyDiagram(point.easting, point.northing, corners, 3, selectedAol);
    if (diagram) {
      const savedConfig = await updateSafetyConfig({
        ...nextSafetyConfig,
        corners,
        gunId: point.firingUnitId,
        firingPointId: point.id,
        diagram,
      }, { silent: true });
      nextSafetyConfig = savedConfig || {
        ...nextSafetyConfig,
        corners,
        gunId: point.firingUnitId,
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
      String(item.id) === String(point.firingUnitId)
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
      selectedGunId: point.firingUnitId,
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
          selectedGunId: point.firingUnitId,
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
