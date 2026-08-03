import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { setSilentRefreshHandler } from '../utils/api';
import { useSocket } from '../hooks/useSocket';
import { useAuth } from './AuthContext';

const ScenarioContext = createContext(null);

function sanitizeSafetyConfigPayload(config) {
  const {
    traverseLimits,
    safetyBlockExecutionsByPointCharge,
    safetyBlockExecutions,
    ...rest
  } = config || {};
  return rest;
}

export function ScenarioProvider({ scenarioId, children }) {
  const { token } = useAuth();
  const { socket, connectionState } = useSocket(token);

  const [scenario, setScenario] = useState(null);
  const [missions, setMissions] = useState([]);
  const [activeMissionId, setActiveMissionId] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [loadError, setLoadError] = useState('');

  const loadScenario = useCallback(async () => {
    try {
      setLoadError('');
      const [sRes, mRes] = await Promise.all([
        api.get(`/scenarios/${scenarioId}`),
        api.get(`/missions/scenario/${scenarioId}`),
      ]);
      setScenario(sRes.data);
      setMissions(mRes.data);
    } catch (error) {
      setScenario(null);
      setMissions([]);
      setLoadError(error.response?.data?.error || 'โหลด scenario ไม่ได้');
    }
  }, [scenarioId]);

  useEffect(() => {
    if (scenarioId) loadScenario();
  }, [scenarioId, loadScenario]);

  useEffect(() => {
    if (!scenarioId) {
      setSilentRefreshHandler(null);
      return undefined;
    }

    setSilentRefreshHandler(() => loadScenario());
    return () => setSilentRefreshHandler(null);
  }, [scenarioId, loadScenario]);

  useEffect(() => {
    setScenario(null);
    setMissions([]);
    setActiveMissionId(null);
    setOnlineUsers([]);
    setLoadError('');
  }, [scenarioId]);

  useEffect(() => {
    if (!socket || !scenarioId) return;
    const joinScenario = () => socket.emit('join:scenario', scenarioId);
    joinScenario();

    socket.on('cff:received', (mission) => {
      setMissions(prev => {
        const exists = prev.find(m => m.id === mission.id);
        return exists ? prev.map(m => m.id === mission.id ? mission : m) : [mission, ...prev];
      });
    });

    socket.on('fireorder:issued', (mission) => {
      setMissions(prev => prev.map(m => m.id === mission.id ? mission : m));
    });

    socket.on('computation:done', ({ missionId, computedData, status }) => {
      setMissions(prev => prev.map(m => m.id === missionId ? { ...m, computedData, status: status || m.status } : m));
    });

    socket.on('round:added', ({ missionId, round }) => {
      setMissions(prev => prev.map(m => m.id === missionId
        ? { ...m, rounds: [...(m.rounds || []), round] }
        : m));
    });

    socket.on('round:updated', ({ missionId, round }) => {
      setMissions(prev => prev.map(m => m.id === missionId
        ? { ...m, rounds: (m.rounds || []).map(r => r.id === round.id ? round : r) }
        : m));
    });

    socket.on('round:deleted', ({ missionId, roundId }) => {
      setMissions(prev => prev.map(m => m.id === missionId
        ? { ...m, rounds: (m.rounds || []).filter(r => r.id !== roundId) }
        : m));
    });

    socket.on('mission:status', ({ missionId, status, mission }) => {
      setMissions(prev => prev.map(m => m.id === missionId ? (mission || { ...m, status }) : m));
    });

    socket.on('mission:deleted', ({ missionId }) => {
      setMissions(prev => prev.filter(m => m.id !== missionId));
      setActiveMissionId(prev => (prev === missionId ? null : prev));
    });

    const handleReload = () => loadScenario();
    socket.on('chart:update', handleReload);
    socket.on('entity:changed', handleReload);
    socket.on('sync:required', handleReload);
    socket.on('presence:list', ({ users }) => setOnlineUsers(Array.isArray(users) ? users : []));
    socket.on('presence:updated', ({ users }) => setOnlineUsers(Array.isArray(users) ? users : []));
    socket.on('user:joined', (u) => setOnlineUsers(prev => [...prev.filter(x => x.username !== u.username), u]));
    socket.on('user:left', ({ username }) => setOnlineUsers(prev => prev.filter(x => x.username !== username)));
    socket.on('connect', joinScenario);

    return () => {
      socket.emit('leave:scenario', scenarioId);
      socket.off('cff:received');
      socket.off('fireorder:issued');
      socket.off('computation:done');
      socket.off('round:added');
      socket.off('round:updated');
      socket.off('round:deleted');
      socket.off('mission:status');
      socket.off('mission:deleted');
      socket.off('chart:update', handleReload);
      socket.off('entity:changed', handleReload);
      socket.off('sync:required', handleReload);
      socket.off('presence:list');
      socket.off('presence:updated');
      socket.off('user:joined');
      socket.off('user:left');
      socket.off('connect', joinScenario);
    };
  }, [socket, scenarioId, loadScenario]);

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
	      connectionState, updateSafetyConfig, updateMissionCffLocal,
	    }}>
      {children}
    </ScenarioContext.Provider>
  );
}

export const useScenario = () => useContext(ScenarioContext);
