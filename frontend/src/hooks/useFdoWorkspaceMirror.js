import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../utils/api';
import { normalizeFdcWorkspacePayload, shouldApplyFdcWorkspaceUpdate } from '../utils/fdoWorkspace';

function workspaceMap(rows = []) {
  return Object.fromEntries((Array.isArray(rows) ? rows : [])
    .filter((row) => row?.userId)
    .map((row) => [String(row.userId), row]));
}

export default function useFdoWorkspaceMirror({ scenarioId, user, socket }) {
  const [workspacesByUserId, setWorkspacesByUserId] = useState({});
  const [loading, setLoading] = useState(false);
  const pendingRef = useRef(null);
  const timerRef = useRef(null);
  const inFlightRef = useRef(false);
  const lastSignatureRef = useRef('');
  const scenarioIdRef = useRef(scenarioId);
  const sendPendingRef = useRef(null);
  scenarioIdRef.current = scenarioId;

  const loadWorkspaces = useCallback(async () => {
    if (!scenarioId || user?.role === 'OBSERVER' || user?.role === 'GUN' || user?.role === 'XO') {
      setWorkspacesByUserId({});
      setLoading(false);
      return;
    }
    setLoading(true);
    const requestedScenarioId = scenarioId;
    try {
      const { data } = await api.get(`/scenarios/${scenarioId}/fdc-workspaces`, { skipSilentRefresh: true });
      if (String(scenarioIdRef.current || '') === String(requestedScenarioId || '')) {
        setWorkspacesByUserId(workspaceMap(data?.workspaces));
      }
    } catch {
      // Mirror degrades to the last confirmed snapshot during a transient outage.
    } finally {
      if (String(scenarioIdRef.current || '') === String(requestedScenarioId || '')) {
        setLoading(false);
      }
    }
  }, [scenarioId, user?.role]);

  useEffect(() => {
    setWorkspacesByUserId({});
    pendingRef.current = null;
    lastSignatureRef.current = '';
    loadWorkspaces();
  }, [loadWorkspaces]);

  useEffect(() => {
    if (!socket || !scenarioId) return undefined;
    const handleWorkspace = (workspace = {}) => {
      if (String(workspace.scenarioId || '') !== String(scenarioId)) return;
      setWorkspacesByUserId((current) => {
        const key = String(workspace.userId || '');
        if (!key) return current;
        const previous = current[key];
        if (!shouldApplyFdcWorkspaceUpdate(previous, workspace)) return current;
        return { ...current, [key]: workspace };
      });
    };
    const handleConnect = () => loadWorkspaces();
    const handleTargetsCleared = (payload = {}) => {
      if (String(payload.scenarioId || '') !== String(scenarioId)) return;
      loadWorkspaces();
    };
    socket.on('fdc-workspace:updated', handleWorkspace);
    socket.on('targets:cleared', handleTargetsCleared);
    socket.on('connect', handleConnect);
    return () => {
      socket.off('fdc-workspace:updated', handleWorkspace);
      socket.off('targets:cleared', handleTargetsCleared);
      socket.off('connect', handleConnect);
    };
  }, [loadWorkspaces, scenarioId, socket]);

  const sendPending = useCallback(async () => {
    if (inFlightRef.current || !pendingRef.current || !scenarioId || !['FDO', 'COMPUTER'].includes(user?.role)) return;
    const next = pendingRef.current;
    const requestedScenarioId = scenarioId;
    pendingRef.current = null;
    inFlightRef.current = true;
    try {
      const { data } = await api.put(`/scenarios/${scenarioId}/fdc-workspace`, next, { skipSilentRefresh: true });
      const workspace = data?.workspace;
      if (workspace?.userId && String(scenarioIdRef.current || '') === String(requestedScenarioId || '')) {
        setWorkspacesByUserId((current) => ({ ...current, [String(workspace.userId)]: workspace }));
      }
    } catch {
      // Permit the same canonical snapshot to be retried after a transient failure.
      lastSignatureRef.current = '';
    } finally {
      inFlightRef.current = false;
      if (pendingRef.current) sendPendingRef.current?.();
    }
  }, [scenarioId, user?.role]);
  sendPendingRef.current = sendPending;

  const publishWorkspace = useCallback((payload) => {
    if (!scenarioId || !['FDO', 'COMPUTER'].includes(user?.role) || !payload) return;
    const normalized = normalizeFdcWorkspacePayload(payload);
    const signature = JSON.stringify(normalized);
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    pendingRef.current = normalized;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      sendPending();
    }, 180);
  }, [scenarioId, sendPending, user?.role]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  return { workspacesByUserId, loading, loadWorkspaces, publishWorkspace };
}
