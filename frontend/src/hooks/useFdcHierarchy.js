import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../utils/api';
import { useScenario } from '../context/ScenarioContext';
import { hierarchyParentMap } from '../utils/fdcHierarchy';
import { getFireStationOwnerIds } from '../utils/fdoWorkspace';

const EMPTY_PROJECTION = Object.freeze({ scenarioId: '', stations: [], users: [], edges: [] });

function normalizeProjection(data, scenarioId = '') {
  return {
    scenarioId: String(data?.scenarioId || scenarioId || ''),
    stations: Array.isArray(data?.stations) ? data.stations : [],
    users: Array.isArray(data?.users) ? data.users : [],
    edges: Array.isArray(data?.edges) ? data.edges : [],
  };
}

export default function useFdcHierarchy({ scenarioId, enabled = true } = {}) {
  const { socket } = useScenario();
  const normalizedScenarioId = String(scenarioId || '');
  const [projection, setProjection] = useState(EMPTY_PROJECTION);
  const projectionRef = useRef(EMPTY_PROJECTION);
  const scenarioRef = useRef(normalizedScenarioId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const commitProjection = useCallback((data) => {
    const next = normalizeProjection(data, normalizedScenarioId);
    projectionRef.current = next;
    setProjection(next);
    return next;
  }, [normalizedScenarioId]);

  const loadProjection = useCallback(async ({ quiet = false } = {}) => {
    if (!normalizedScenarioId) {
      commitProjection(EMPTY_PROJECTION);
      setError('');
      return EMPTY_PROJECTION;
    }
    if (!quiet) setLoading(true);
    try {
      const { data } = await api.get(
        `/scenarios/${normalizedScenarioId}/fdc-hierarchy`,
        { skipSilentRefresh: true }
      );
      const next = commitProjection(data);
      setError('');
      return next;
    } catch (requestError) {
      const message = requestError.response?.data?.error || 'โหลด FDC hierarchy ไม่ได้';
      setError(message);
      throw requestError;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [commitProjection, normalizedScenarioId]);

  useEffect(() => {
    if (scenarioRef.current !== normalizedScenarioId) {
      scenarioRef.current = normalizedScenarioId;
      projectionRef.current = EMPTY_PROJECTION;
      setProjection(EMPTY_PROJECTION);
      setError('');
      setBusyKey('');
    }
    if (!enabled || !normalizedScenarioId) return;
    loadProjection().catch(() => {});
  }, [enabled, loadProjection, normalizedScenarioId]);

  useEffect(() => {
    if (!enabled || !socket || !normalizedScenarioId) return undefined;
    const refresh = (payload = {}) => {
      if (String(payload.scenarioId || '') !== normalizedScenarioId) return;
      loadProjection({ quiet: true }).catch(() => {});
    };
    socket.on('fdc-hierarchy:updated', refresh);
    return () => socket.off('fdc-hierarchy:updated', refresh);
  }, [enabled, loadProjection, normalizedScenarioId, socket]);

  const setStationOwners = useCallback(async (stationId, nextUserIds) => {
    const station = projectionRef.current.stations
      .find((candidate) => String(candidate?.id || '') === String(stationId || ''));
    const currentUserIds = getFireStationOwnerIds(station);
    const userIds = [...new Set((Array.isArray(nextUserIds) ? nextUserIds : [])
      .map((id) => String(id || '').trim()).filter(Boolean))];
    if (!station) return null;
    if (JSON.stringify([...currentUserIds].sort()) === JSON.stringify([...userIds].sort())) return station;
    const key = `owners:${station.id}`;
    setBusyKey(key);
    try {
      const { data } = await api.put(`/stations/${station.id}/owners`, {
        userIds,
        expectedUserIds: currentUserIds,
      });
      const current = projectionRef.current;
      commitProjection({
        ...current,
        stations: current.stations.map((candidate) => (
          String(candidate.id) === String(station.id) ? data : candidate
        )),
      });
      setError('');
      return data;
    } catch (requestError) {
      if (requestError.response?.status === 409) {
        await loadProjection({ quiet: true }).catch(() => {});
      }
      throw requestError;
    } finally {
      setBusyKey('');
    }
  }, [commitProjection, loadProjection]);

  const matchStation = useCallback(
    (stationId, nextUserId) => setStationOwners(stationId, nextUserId ? [nextUserId] : []),
    [setStationOwners]
  );

  const setParent = useCallback(async (childFireStationId, nextParentFireStationId) => {
    const current = projectionRef.current;
    const currentParentId = hierarchyParentMap(current.edges).get(String(childFireStationId || '')) || null;
    const parentFireStationId = nextParentFireStationId ? String(nextParentFireStationId) : null;
    if (currentParentId === parentFireStationId) return current;
    const key = `parent:${String(childFireStationId || '')}`;
    setBusyKey(key);
    try {
      const { data } = await api.put(
        `/scenarios/${normalizedScenarioId}/fdc-hierarchy/stations/${childFireStationId}/parent`,
        {
          parentFireStationId,
          expectedParentFireStationId: currentParentId,
        }
      );
      setError('');
      return commitProjection(data);
    } catch (requestError) {
      if (requestError.response?.status === 409) {
        await loadProjection({ quiet: true }).catch(() => {});
      }
      throw requestError;
    } finally {
      setBusyKey('');
    }
  }, [commitProjection, loadProjection, normalizedScenarioId]);

  return {
    projection,
    loading,
    error,
    busyKey,
    reload: loadProjection,
    matchStation,
    setStationOwners,
    setParent,
  };
}
