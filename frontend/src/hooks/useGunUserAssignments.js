import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { useScenario } from '../context/ScenarioContext';
import { buildGunAssignmentConfirmation, gunAssignmentKey } from '../utils/gunUserAssignments';

export { buildGunAssignmentConfirmation, gunAssignmentKey } from '../utils/gunUserAssignments';

export default function useGunUserAssignments({ scenarioId, firingUnitId = '', enabled = true } = {}) {
  const scenarioContext = useScenario();
  const socket = scenarioContext?.socket;
  const [users, setUsers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [canAssign, setCanAssign] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!enabled || !scenarioId) return null;
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get('/gunline/assignments', {
        params: {
          scenarioId,
          ...(firingUnitId ? { firingUnitId } : {}),
        },
      });
      setUsers(Array.isArray(data?.users) ? data.users : []);
      setAssignments(Array.isArray(data?.assignments) ? data.assignments : []);
      setCanAssign(Boolean(data?.canAssign));
      return data;
    } catch (error) {
      if (!silent) toast.error(error.response?.data?.error || 'โหลด Gun User ไม่สำเร็จ');
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, [enabled, firingUnitId, scenarioId]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!socket || !enabled || !scenarioId) return undefined;
    const handleUpdate = (payload = {}) => {
      const relevantScenarioIds = [payload.scenarioId, payload.targetScenarioId].filter(Boolean).map(String);
      if (relevantScenarioIds.length && !relevantScenarioIds.includes(String(scenarioId))) return;
      load({ silent: true }).catch(() => {});
    };
    socket.on('gunline:assignment:updated', handleUpdate);
    return () => socket.off('gunline:assignment:updated', handleUpdate);
  }, [enabled, load, scenarioId, socket]);

  const assignmentsByGun = useMemo(() => new Map(assignments.map((assignment) => [
    gunAssignmentKey(assignment.firingUnitId, assignment.gunNumber),
    assignment,
  ])), [assignments]);

  const assign = useCallback(async ({ targetFiringUnitId, gunNumber, userId, unitLabel }) => {
    if (!canAssign || !scenarioId || !targetFiringUnitId) return false;
    const key = gunAssignmentKey(targetFiringUnitId, gunNumber);
    const targetAssignment = assignmentsByGun.get(key) || null;
    const selectedUser = userId ? users.find((user) => String(user.id) === String(userId)) || null : null;
    if (String(targetAssignment?.user?.id || '') === String(userId || '')) return true;
    const confirmation = buildGunAssignmentConfirmation({ targetAssignment, selectedUser, unitLabel, gunNumber });
    if (confirmation && !window.confirm(confirmation)) return false;

    setBusyKey(key);
    try {
      await api.put('/gunline/assignments', {
        scenarioId,
        firingUnitId: targetFiringUnitId,
        gunNumber,
        userId: userId || null,
      });
      toast.success(userId ? `กำหนด Gun User ให้ GUN #${gunNumber} แล้ว` : `ปลด Gun User จาก GUN #${gunNumber} แล้ว`);
      await load({ silent: true });
      return true;
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก Gun User ไม่สำเร็จ');
      return false;
    } finally {
      setBusyKey('');
    }
  }, [assignmentsByGun, canAssign, load, scenarioId, users]);

  return {
    users,
    assignments,
    assignmentsByGun,
    canAssign,
    loading,
    busyKey,
    assign,
    reload: load,
  };
}
