import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api, { subscribeMutationRefresh } from '../utils/api';
import { useSocket } from '../hooks/useSocket';
import { useAuth } from './AuthContext';
import { createRefreshQueue } from '../utils/refreshQueue';
import { ownObserverMissions, isObserverAccessError } from '../utils/observerAccess';
import {
  normalizeScenarioRefreshMeta,
  resolveScenarioRefreshPlan,
} from '../utils/scenarioRefreshPolicy';

const ScenarioContext = createContext(null);
const SCENARIO_SOCKET_EVENTS = [
  'observer:refresh',
  'entity:changed',
  'sync:required',
  'chart:update',
  'cff:received',
  'fireorder:issued',
  'computation:done',
  'round:added',
  'round:updated',
  'round:deleted',
  'mission:status',
  'mission:deleted',
  'targets:cleared',
  'met:updated',
  'met:record:saved',
  'met:record:updated',
  'met:record:deleted',
  'gunline:commands:updated',
  'gunline:assignment:updated',
  'mission:fire-confirmed',
  'special-correction:batch:saved',
  'special-correction:applied',
  'fdc-hierarchy:updated',
];

function jsonEqual(left, right) {
  if (left === right) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

function sanitizeSafetyConfigPayload(config) {
  const {
    traverseLimits,
    safetyBlockExecutionsByPointCharge,
    safetyBlockExecutions,
    ...rest
  } = config || {};
  return rest;
}

export function ScenarioProvider({ scenarioId, children, observerMapping = null, onObserverAccessDenied }) {
  const { token } = useAuth();
  const { socket, connectionState } = useSocket(token);

  const [scenario, setScenario] = useState(null);
  const [missions, setMissions] = useState([]);
  const [activeMissionId, setActiveMissionId] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [serverRevision, setServerRevision] = useState(0);
  const [lastServerEvent, setLastServerEvent] = useState(null);
  const scenarioRef = useRef(null);
  const observerAccessRef = useRef({ mapping: observerMapping, onDenied: onObserverAccessDenied });
  observerAccessRef.current = { mapping: observerMapping, onDenied: onObserverAccessDenied };
  const missionsRef = useRef([]);
  const scenarioIdRef = useRef(scenarioId);
  const loadGenerationRef = useRef(0);
  const refreshQueueRef = useRef(null);
  const refreshSourcesRef = useRef(new Map());
  const scenarioEtagRef = useRef('');
  const missionsEtagRef = useRef('');
  const normalizedScenarioId = String(scenarioId || '');
  if (scenarioIdRef.current !== normalizedScenarioId) {
    scenarioIdRef.current = normalizedScenarioId;
    loadGenerationRef.current += 1;
  }

  const performScenarioLoad = useCallback(async (refreshBatch = []) => {
    const requestedScenarioId = String(scenarioId || '');
    const generation = loadGenerationRef.current;
    if (!requestedScenarioId) return null;
    const normalizedBatch = refreshBatch.map(normalizeScenarioRefreshMeta);
    const refreshMeta = [...normalizedBatch].reverse().find((meta) => meta?.entityType)
      || normalizedBatch[normalizedBatch.length - 1]
      || {};
    normalizedBatch.forEach((meta) => refreshSourcesRef.current.forEach((source) => {
      if (!source.matches(meta)) return;
      source.queue.request(meta, { immediate: true }).catch(() => {});
    }));
    const refreshPlan = resolveScenarioRefreshPlan(normalizedBatch);
    if (!refreshPlan.scenario && !refreshPlan.missions) {
      if (refreshMeta.eventId) setLastServerEvent(refreshMeta);
      return { scenario: scenarioRef.current, missions: missionsRef.current };
    }
    const requestConfig = (etag, params) => ({
      params,
      headers: etag ? { 'If-None-Match': etag } : undefined,
      validateStatus: (status) => status === 304 || (status >= 200 && status < 300),
    });
    try {
      setLoadError('');
      const [sRes, mRes] = await Promise.all([
        refreshPlan.scenario
          ? api.get(`/scenarios/${requestedScenarioId}`, requestConfig(scenarioEtagRef.current, { includeMissions: 'false' }))
          : Promise.resolve(null),
        refreshPlan.missions
          ? api.get(`/missions/scenario/${requestedScenarioId}`, requestConfig(missionsEtagRef.current))
          : Promise.resolve(null),
      ]);
      if (scenarioIdRef.current !== requestedScenarioId || loadGenerationRef.current !== generation) return null;
      const nextScenario = !sRes || sRes.status === 304 ? scenarioRef.current : sRes.data;
      const rawMissions = !mRes || mRes.status === 304 ? missionsRef.current : mRes.data;
      const nextMissions = observerAccessRef.current.mapping
        ? ownObserverMissions(rawMissions, observerAccessRef.current.mapping)
        : (Array.isArray(rawMissions) ? rawMissions : []);
      const nextScenarioEtag = sRes?.headers?.etag || '';
      const nextMissionsEtag = mRes?.headers?.etag || '';
      const scenarioChanged = Boolean(sRes && sRes.status !== 304)
        && (nextScenarioEtag ? nextScenarioEtag !== scenarioEtagRef.current : !jsonEqual(scenarioRef.current, nextScenario));
      const missionsChanged = Boolean(mRes && mRes.status !== 304)
        && (nextMissionsEtag ? nextMissionsEtag !== missionsEtagRef.current : !jsonEqual(missionsRef.current, nextMissions));
      if (sRes?.status !== 304 && nextScenarioEtag) scenarioEtagRef.current = nextScenarioEtag;
      if (mRes?.status !== 304 && nextMissionsEtag) missionsEtagRef.current = nextMissionsEtag;
      if (scenarioChanged) {
        scenarioRef.current = nextScenario;
        setScenario(nextScenario);
      }
      if (missionsChanged) {
        missionsRef.current = nextMissions;
        setMissions(nextMissions);
      }
      if (scenarioChanged || missionsChanged) {
        const detail = {
          scenarioId: requestedScenarioId,
          scenarioChanged,
          missionsChanged,
          ...refreshMeta,
        };
        setServerRevision((value) => value + 1);
        window.dispatchEvent(new CustomEvent('fdc:server-state-applied', { detail }));
      }
      if (refreshMeta.eventId) setLastServerEvent(refreshMeta);
      return { scenario: nextScenario, missions: nextMissions };
    } catch (error) {
      if (scenarioIdRef.current !== requestedScenarioId || loadGenerationRef.current !== generation) return null;
      if (observerAccessRef.current.mapping && isObserverAccessError(error)) {
        scenarioRef.current = null;
        missionsRef.current = [];
        setScenario(null);
        setMissions([]);
        setActiveMissionId(null);
        observerAccessRef.current.onDenied?.();
      }
      setLoadError(error.response?.data?.error || 'โหลด scenario ไม่ได้');
      throw error;
    }
  }, [scenarioId]);

  const loadScenario = useCallback((meta = {}, options = {}) => {
    if (!refreshQueueRef.current) return performScenarioLoad([meta]);
    return refreshQueueRef.current.request(meta, options);
  }, [performScenarioLoad]);

  const registerRefreshSource = useCallback((key, loader, matches = () => true) => {
    const sourceKey = String(key || '');
    if (!sourceKey || typeof loader !== 'function') return { request: () => Promise.resolve(null), dispose: () => {} };
    refreshSourcesRef.current.get(sourceKey)?.queue.dispose();
    const source = {
      matches: typeof matches === 'function' ? matches : () => true,
      queue: createRefreshQueue(loader, { batchMs: 120 }),
    };
    refreshSourcesRef.current.set(sourceKey, source);
    return {
      request: (meta = {}, options = {}) => source.queue.request(meta, options),
      dispose: () => {
        if (refreshSourcesRef.current.get(sourceKey) !== source) return;
        source.queue.dispose();
        refreshSourcesRef.current.delete(sourceKey);
      },
    };
  }, []);

  useEffect(() => () => {
    refreshSourcesRef.current.forEach((source) => source.queue.dispose());
    refreshSourcesRef.current.clear();
  }, []);

  useEffect(() => {
    scenarioIdRef.current = String(scenarioId || '');
    loadGenerationRef.current += 1;
    refreshQueueRef.current?.dispose();
    refreshQueueRef.current = scenarioId
      ? createRefreshQueue(performScenarioLoad, { batchMs: 120 })
      : null;
    scenarioRef.current = null;
    missionsRef.current = [];
    scenarioEtagRef.current = '';
    missionsEtagRef.current = '';
    setScenario(null);
    setMissions([]);
    setActiveMissionId(null);
    setOnlineUsers([]);
    setLoadError('');
    setLastServerEvent(null);
    if (refreshQueueRef.current) {
      refreshQueueRef.current.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    }
    return () => {
      loadGenerationRef.current += 1;
      refreshQueueRef.current?.dispose();
      refreshQueueRef.current = null;
    };
  }, [performScenarioLoad, scenarioId]);

  useEffect(() => subscribeMutationRefresh((detail) => {
    if (!scenarioId) return;
    loadScenario(detail).catch(() => {});
  }), [loadScenario, scenarioId]);

  useEffect(() => {
    if (!socket || !scenarioId) return;
    const requestRefresh = (eventName) => (payload = {}) => {
      if (payload?.scenarioId && String(payload.scenarioId) !== String(scenarioId)) return;
      loadScenario({ source: 'socket', eventName, ...payload }).catch(() => {});
    };
    const handlers = new Map(SCENARIO_SOCKET_EVENTS.map((eventName) => [eventName, requestRefresh(eventName)]));
    const joinScenario = () => socket.emit('join:scenario', scenarioId, (result) => {
      if (result?.ok) loadScenario({ source: 'join-ack' }, { immediate: true }).catch(() => {});
      else if (result?.error) setLoadError(result.error === 'ACCESS_DENIED' ? 'ไม่มีสิทธิ์เข้าถึง scenario' : 'เชื่อมต่อ scenario ไม่สำเร็จ');
    });
    const handlePresence = ({ users }) => setOnlineUsers(Array.isArray(users) ? users : []);
    const handleJoined = (u) => setOnlineUsers(prev => [...prev.filter(x => x.username !== u.username), u]);
    const handleLeft = ({ username }) => setOnlineUsers(prev => prev.filter(x => x.username !== username));
    joinScenario();
    handlers.forEach((handler, eventName) => socket.on(eventName, handler));
    socket.on('presence:list', handlePresence);
    socket.on('presence:updated', handlePresence);
    socket.on('user:joined', handleJoined);
    socket.on('user:left', handleLeft);
    socket.on('connect', joinScenario);

    return () => {
      socket.emit('leave:scenario', scenarioId);
      handlers.forEach((handler, eventName) => socket.off(eventName, handler));
      socket.off('presence:list', handlePresence);
      socket.off('presence:updated', handlePresence);
      socket.off('user:joined', handleJoined);
      socket.off('user:left', handleLeft);
      socket.off('connect', joinScenario);
    };
  }, [socket, scenarioId, loadScenario]);

  useEffect(() => {
    if (!scenarioId) return undefined;
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        loadScenario({ source: 'visibility' }, { immediate: true }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    let timer = null;
    if (connectionState !== 'online') {
      timer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          loadScenario({ source: 'offline-poll' }, { immediate: true }).catch(() => {});
        }
      }, 5000);
    }
    return () => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      if (timer) window.clearInterval(timer);
    };
  }, [connectionState, loadScenario, scenarioId]);

  useEffect(() => {
    if (activeMissionId && !missions.some((mission) => mission.id === activeMissionId)) {
      setActiveMissionId(null);
    }
  }, [activeMissionId, missions]);

  const activeMission = missions.find(m => m.id === activeMissionId) || null;

  const updateMissionCffLocal = useCallback((missionId, updater) => {
    const key = String(missionId || '');
    if (!key) return;
    setMissions(prev => prev.map((mission) => {
      if (String(mission?.id || '') !== key) return mission;
      const currentCff = mission.cff || {};
      const nextCff = typeof updater === 'function'
        ? updater(currentCff, mission)
        : { ...currentCff, ...(updater || {}) };
      return {
        ...mission,
        cff: nextCff || {},
      };
    }));
  }, []);

  const updateSafetyConfig = useCallback(async (config, options = {}) => {
    if (!scenarioId) return;
    try {
      const safeConfig = sanitizeSafetyConfigPayload(config);
      const res = await api.put(`/scenarios/${scenarioId}`, { safetyConfig: safeConfig });
      setScenario(prev => prev ? { ...prev, safetyConfig: res.data.safetyConfig } : prev);
      return res.data.safetyConfig;
    } catch (error) {
      if (options?.silent === false) throw error;
      // silent — safety config save failure is non-critical
      return null;
    }
  }, [scenarioId]);

  return (
    <ScenarioContext.Provider value={{
	      scenario, missions, activeMission, activeMissionId,
	      setActiveMissionId, onlineUsers, loadScenario, socket, loadError,
	      connectionState, updateSafetyConfig, updateMissionCffLocal, serverRevision, lastServerEvent,
	      registerRefreshSource,
	    }}>
      {children}
    </ScenarioContext.Provider>
  );
}

export const useScenario = () => useContext(ScenarioContext);
