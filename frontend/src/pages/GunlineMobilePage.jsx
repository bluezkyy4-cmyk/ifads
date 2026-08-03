import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useScenario } from '../context/ScenarioContext';
import { useSocket } from '../hooks/useSocket';
import api from '../utils/api';
import HipShootFiringPointManager from '../components/CFF/HipShootFiringPointManager';
import M17AdjustFiringPanel from '../components/M17/M17AdjustFiringPanel';
import Modal from '../components/common/Modal';

function text(value, fallback = '-') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}

function commandStatus(command) {
  return String(command?.status || 'NOT_READY').toUpperCase();
}

function padMil(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '----';
  return String(Math.round(n)).padStart(4, '0');
}

function formatGridPart(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '----';
  return String(Math.round(n)).padStart(4, '0').slice(-4);
}

function formatFiringPointGrid(point) {
  if (!point) return '---- ----';
  return `${formatGridPart(point.easting)} ${formatGridPart(point.northing)}`;
}

function getCommandFiringPointId(command) {
  return command?.firingPointId || command?.commandData?.firingPointId || null;
}

function getCommandDf(command) {
  return command?.df ?? command?.commandData?.df;
}

function getCommandQe(command) {
  return command?.qe ?? command?.commandData?.qe;
}

function getDisplayDf(command, record) {
  return record?.df ?? getCommandDf(command);
}

function getDisplayQe(command, record) {
  return record?.qe ?? getCommandQe(command);
}

function cleanTargetNumber(command) {
  return text(command?.targetNumber || command?.commandData?.targetNumber, 'NO TARGET');
}

function cleanCffTargetNumber(mission) {
  if (!mission) return 'NO CFF';
  return text(
    mission.targetNumber
      || mission.cff?.targetNumber
      || (mission.cffNumber ? `CFF #${mission.cffNumber}` : ''),
    'CFF',
  );
}

function formatCffGrid(mission) {
  const cff = mission?.cff || {};
  const easting = cff.targetEasting ?? cff.gridEasting;
  const northing = cff.targetNorthing ?? cff.gridNorthing;
  if (!Number.isFinite(Number(easting)) || !Number.isFinite(Number(northing))) return 'GRID —';
  return `GRID ${formatGridPart(easting)} ${formatGridPart(northing)}`;
}

function recordAmmoLabel(record) {
  return text(record?.ammoType || record?.fireType, '-');
}

function normalizeChargeLabel(value) {
  const normalized = String(value ?? '').trim().toUpperCase();
  if (!normalized) return '';
  return normalized.startsWith('CHG ') ? normalized : `CHG ${normalized.replace(/^CHG/i, '').trim()}`;
}

function compareChargeLabels(a, b) {
  const aValue = normalizeChargeLabel(a).replace(/^CHG\s*/i, '');
  const bValue = normalizeChargeLabel(b).replace(/^CHG\s*/i, '');
  const aNumber = Number.parseInt(aValue, 10);
  const bNumber = Number.parseInt(bValue, 10);
  if (Number.isFinite(aNumber) && Number.isFinite(bNumber) && aNumber !== bNumber) return aNumber - bNumber;
  return aValue.localeCompare(bValue, 'en', { numeric: true });
}

function buildStandardDetails(command) {
  const data = command?.commandData || {};
  const details = data.worksheetDetails || {};
  const timeLabel = details.fuzeSetting ? 'ว.' : details.adjustEffect ? 'ใน ยผ.' : 'ว.';
  return [
    { label: 'หน่วยยิง', value: details.unitToFireLabel || data.unitToFire },
    { label: 'จำนวน', value: details.roundsToFireLabel },
    { label: 'กส.', value: details.projectile || data.projectile },
    { label: 'งวดงาน', value: details.lot },
    { label: 'บจ.', value: details.charge || data.charge },
    { label: 'ชนวน', value: details.fuze || data.fuze },
    { label: timeLabel, value: details.fuzeSetting || details.adjustEffect },
    { label: 'ว.แล่น', value: details.timeOfFlight },
  ];
}

function isFireForEffectRecord(record) {
  const normalized = String(record?.recordFireType || '').trim().toUpperCase();
  return normalized === 'ยิงหาผล'
    || normalized === 'ยผ.'
    || normalized === 'ยผ'
    || normalized === 'FIRE FOR EFFECT'
    || normalized === 'FFE';
}

function getShotStatus(command, shotNumber, fallbackStatus) {
  const key = String(shotNumber || 1);
  const statuses = command?.commandData?.shotStatuses;
  const hasShotStatuses = statuses && typeof statuses === 'object' && !Array.isArray(statuses) && Object.keys(statuses).length > 0;
  const shotStatus = statuses?.[key]?.status;
  if (hasShotStatuses) return String(shotStatus || 'NOT_READY').toUpperCase();
  return String(shotStatus || fallbackStatus || commandStatus(command)).toUpperCase();
}

function getGunResponsibilityTone(command, record) {
  if (!command) {
    return {
      cardClass: 'border-fdc-border bg-black/35',
      labelClass: 'text-fdc-muted',
      valueClass: 'text-fdc-muted',
    };
  }
  if (isFireForEffectRecord(record)) {
    return {
      cardClass: 'border-lime-300 bg-lime-400',
      labelClass: 'text-black/70',
      valueClass: 'text-black',
    };
  }
  if (command.commandData?.fireAllowedForGun === false) {
    return {
      cardClass: 'border-fdc-yellow bg-fdc-yellow',
      labelClass: 'text-black/70',
      valueClass: 'text-black',
    };
  }
  return {
    cardClass: 'border-lime-300 bg-lime-400',
    labelClass: 'text-black/70',
    valueClass: 'text-black',
  };
}

function ModalShell({ title, children, onClose, placement = 'bottom' }) {
  const overlayAlign = placement === 'center' ? 'items-center' : 'items-end sm:items-center';
  return (
    <div className={`fixed inset-0 z-50 flex ${overlayAlign} justify-center bg-black/80 p-3`}>
      <div className="w-full max-w-md border border-fdc-olive bg-fdc-dark shadow-2xl shadow-black/70">
        <div className="flex items-center justify-between border-b border-fdc-border px-4 py-3">
          <h2 className="text-h3 font-bold text-fdc-yellow">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-16 border border-fdc-border px-4 text-button font-bold text-fdc-text transition-colors active:bg-fdc-olive/30"
          >
            ปิด
          </button>
        </div>
        <div className="max-h-[70dvh] overflow-y-auto p-4">
          {children}
        </div>
      </div>
    </div>
  );
}

export default function GunlineMobilePage({ operator = 'gunline', initialMapping = null }) {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const { socket, connectionState } = useSocket(token);
  const scenarioContext = useScenario();
  const isXo = operator === 'xo';
  const apiBase = isXo ? '/xo' : '/gunline';

  const [mapping, setMapping] = useState(initialMapping);
  const [commands, setCommands] = useState([]);
  const [selectedGunNumber, setSelectedGunNumber] = useState(null);
  const [selectedFiringPointId, setSelectedFiringPointId] = useState(null);
  const [selectedCommandId, setSelectedCommandId] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showFiringPointModal, setShowFiringPointModal] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showTargetSidebar, setShowTargetSidebar] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showGunModal, setShowGunModal] = useState(false);
  const [showHipShootModal, setShowHipShootModal] = useState(false);
  const [showM17Modal, setShowM17Modal] = useState(false);
  const [showTargetChargeModal, setShowTargetChargeModal] = useState(false);
  const [firingTableChargeOptions, setFiringTableChargeOptions] = useState([]);
  const [selectedXoMissionId, setSelectedXoMissionId] = useState('');
  const [selectedXoCharge, setSelectedXoCharge] = useState('');
  const [draftXoMissionId, setDraftXoMissionId] = useState('');
  const [draftXoCharge, setDraftXoCharge] = useState('');
  const [m17Projection, setM17Projection] = useState(null);
  const [m17Loading, setM17Loading] = useState(false);
  const [m17Error, setM17Error] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState('');
  const receivedPostedRef = useRef(new Set());
  const lastCommandIdRef = useRef(null);

  const firingPoints = useMemo(() => mapping?.firingUnit?.firingPoints || [], [mapping]);
  const gunNumbers = useMemo(() => {
    if (!isXo) return [];
    const configuredCount = Math.max(0, Number(mapping?.firingUnit?.gunCount) || 0);
    const values = new Set(commands.map((command) => Number(command?.gunNumber)).filter((value) => Number.isInteger(value) && value > 0));
    for (let gun = 1; gun <= configuredCount; gun += 1) values.add(gun);
    return [...values].sort((a, b) => a - b);
  }, [commands, isXo, mapping?.firingUnit?.gunCount]);
  const selectedFiringPoint = useMemo(
    () => firingPoints.find((point) => point.id === selectedFiringPointId) || firingPoints[0] || null,
    [firingPoints, selectedFiringPointId],
  );

  const loadGunline = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [meRes, commandsRes] = await Promise.all([
        api.get(`${apiBase}/me`),
        api.get(`${apiBase}/commands`),
      ]);
      setMapping(commandsRes.data?.mapping || meRes.data?.mapping || null);
      setCommands(Array.isArray(commandsRes.data?.commands) ? commandsRes.data.commands : []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || `โหลดข้อมูล ${isXo ? 'XO' : 'Gunline'} ไม่สำเร็จ`);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [apiBase, isXo]);

  useEffect(() => {
    if (initialMapping) setMapping(initialMapping);
  }, [initialMapping]);

  useEffect(() => {
    loadGunline();
  }, [loadGunline]);

  useEffect(() => {
    if (!isXo) return undefined;
    let cancelled = false;
    api.get('/firing-tables')
      .then(({ data: tables }) => {
        if (cancelled) return;
        const charges = [...new Set(
          (Array.isArray(tables) ? tables : [])
            .map((table) => normalizeChargeLabel(table?.charge))
            .filter(Boolean),
        )].sort(compareChargeLabels);
        setFiringTableChargeOptions(charges);
      })
      .catch(() => {
        if (!cancelled) setFiringTableChargeOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isXo]);

  useEffect(() => {
    const timer = window.setInterval(() => loadGunline({ silent: true }), 5000);
    return () => window.clearInterval(timer);
  }, [loadGunline]);

  useEffect(() => {
    const scenarioId = mapping?.scenarioId;
    if (!socket || !scenarioId) return undefined;

    const refresh = () => loadGunline({ silent: true });
    const joinScenario = () => socket.emit('join:scenario', scenarioId);
    joinScenario();
    socket.on('connect', joinScenario);
    socket.on('gunline:commands:updated', refresh);
    socket.on('fireorder:issued', refresh);
    socket.on('entity:changed', refresh);
    socket.on('sync:required', refresh);

    return () => {
      socket.off('connect', joinScenario);
      socket.off('gunline:commands:updated', refresh);
      socket.off('fireorder:issued', refresh);
      socket.off('entity:changed', refresh);
      socket.off('sync:required', refresh);
      socket.emit('leave:scenario', scenarioId);
    };
  }, [loadGunline, mapping?.scenarioId, socket]);

  useEffect(() => {
    if (selectedFiringPointId || !mapping) return;
    const latestCommandPointId = commands.map(getCommandFiringPointId).find(Boolean);
    const activePointId = firingPoints.find((point) => point.active)?.id;
    setSelectedFiringPointId(latestCommandPointId || activePointId || firingPoints[0]?.id || null);
  }, [commands, firingPoints, mapping, selectedFiringPointId]);

  useEffect(() => {
    if (!isXo || !gunNumbers.length) return;
    if (gunNumbers.includes(Number(selectedGunNumber))) return;
    const latestCommandGun = Number(commands.find((command) => gunNumbers.includes(Number(command?.gunNumber)))?.gunNumber);
    setSelectedGunNumber(Number.isInteger(latestCommandGun) ? latestCommandGun : gunNumbers[0]);
  }, [commands, gunNumbers, isXo, selectedGunNumber]);

  const filteredCommands = useMemo(() => {
    return commands.filter((command) => {
      if (selectedFiringPointId && String(getCommandFiringPointId(command) || '') !== String(selectedFiringPointId)) return false;
      if (isXo && selectedGunNumber && Number(command?.gunNumber) !== Number(selectedGunNumber)) return false;
      return true;
    });
  }, [commands, isXo, selectedFiringPointId, selectedGunNumber]);

  const xoCffOptions = useMemo(() => {
    if (!isXo) return [];
    return [...(scenarioContext?.missions || [])].sort((a, b) => {
      const dateDelta = new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime();
      if (dateDelta) return dateDelta;
      return Number(b?.cffNumber || 0) - Number(a?.cffNumber || 0);
    });
  }, [isXo, scenarioContext?.missions]);

  useEffect(() => {
    if (!isXo) return;
    if (!xoCffOptions.length) {
      setSelectedXoMissionId('');
      return;
    }
    if (xoCffOptions.some((mission) => String(mission.id) === String(selectedXoMissionId))) return;
    const commandMissionId = filteredCommands.find((command) => command?.missionId)?.missionId;
    setSelectedXoMissionId(commandMissionId || xoCffOptions[0].id);
  }, [filteredCommands, isXo, selectedXoMissionId, xoCffOptions]);

  const xoChargeOptions = useMemo(() => {
    if (!isXo) return [];
    const commandCharges = commands.map((command) => (
      normalizeChargeLabel(command?.commandData?.charge || command?.commandData?.worksheetDetails?.charge)
    ));
    return [...new Set([...firingTableChargeOptions, ...commandCharges].filter(Boolean))]
      .sort(compareChargeLabels);
  }, [commands, firingTableChargeOptions, isXo]);

  useEffect(() => {
    const eligibleCommands = isXo && selectedXoMissionId
      ? filteredCommands.filter((command) => String(command?.missionId) === String(selectedXoMissionId))
      : filteredCommands;
    if (!eligibleCommands.length) {
      setSelectedCommandId(null);
      return;
    }
    if (!eligibleCommands.some((command) => command.id === selectedCommandId)) {
      setSelectedCommandId(eligibleCommands[0].id);
    }
  }, [filteredCommands, isXo, selectedCommandId, selectedXoMissionId]);

  const selectedCommand = useMemo(
    () => filteredCommands.find((command) => command.id === selectedCommandId) || (isXo ? null : filteredCommands[0]) || null,
    [filteredCommands, isXo, selectedCommandId],
  );

  const selectedXoMission = useMemo(
    () => xoCffOptions.find((mission) => String(mission.id) === String(selectedXoMissionId)) || null,
    [selectedXoMissionId, xoCffOptions],
  );

  useEffect(() => {
    if (!isXo || selectedXoCharge) return;
    const commandCharge = normalizeChargeLabel(
      selectedCommand?.commandData?.charge || selectedCommand?.commandData?.worksheetDetails?.charge,
    );
    if (commandCharge) setSelectedXoCharge(commandCharge);
  }, [isXo, selectedCommand, selectedXoCharge]);

  useEffect(() => {
    if (lastCommandIdRef.current === selectedCommand?.id) return;
    lastCommandIdRef.current = selectedCommand?.id || null;
    setSelectedRecord(null);
  }, [selectedCommand?.id]);

  const mergeCommand = useCallback((updatedCommand) => {
    if (!updatedCommand?.id) return;
    setCommands((prev) => {
      const exists = prev.some((command) => command.id === updatedCommand.id);
      if (!exists) return [updatedCommand, ...prev];
      return prev.map((command) => (command.id === updatedCommand.id ? updatedCommand : command));
    });
  }, []);

  useEffect(() => {
    if (isXo) return;
    if (!selectedCommand?.id) return;
    if (commandStatus(selectedCommand) !== 'NOT_READY') return;
    if (receivedPostedRef.current.has(selectedCommand.id)) return;

    receivedPostedRef.current.add(selectedCommand.id);
    api.post(`/gunline/commands/${selectedCommand.id}/received`)
      .then(({ data }) => mergeCommand(data))
      .catch(() => receivedPostedRef.current.delete(selectedCommand.id));
  }, [isXo, mergeCommand, selectedCommand]);

  const handleLogout = useCallback(async () => {
    await logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const runCommandAction = useCallback(async (action, shotNumber = null) => {
    if (isXo || !selectedCommand?.id || actionBusy) return;
    setActionBusy(action);
    try {
      const payload = shotNumber ? { shotNumber } : undefined;
      const { data } = await api.post(`${apiBase}/commands/${selectedCommand.id}/${action}`, payload);
      mergeCommand(data);
      await loadGunline({ silent: true });
    } catch (err) {
      const message = action === 'fire' && err.response?.status === 409
        ? 'ไม่สามารถ FIRE สำหรับคำสั่งนี้'
        : err.response?.data?.error || 'ส่งสถานะไม่สำเร็จ';
      toast.error(message);
    } finally {
      setActionBusy('');
    }
  }, [actionBusy, apiBase, isXo, loadGunline, mergeCommand, selectedCommand]);

  const openM17 = useCallback(async () => {
    setShowM17Modal(true);
    setM17Projection(null);
    setM17Error('');
    const missionId = isXo ? selectedXoMission?.id : selectedCommand?.missionId;
    if (!missionId) {
      setM17Error(isXo ? 'เลือก CFF ก่อนเปิด M17' : 'เลือกคำสั่งยิงก่อนเปิด M17');
      return;
    }
    setM17Loading(true);
    try {
      const { data: projection } = await api.get(`/missions/${missionId}/m17-adjust-firing`);
      setM17Projection(projection || null);
    } catch (err) {
      setM17Error(err.response?.data?.error || 'โหลดแผ่นกรุย M17 ไม่สำเร็จ');
    } finally {
      setM17Loading(false);
    }
  }, [isXo, selectedCommand?.missionId, selectedXoMission?.id]);

  const openXoTargetCharge = useCallback(() => {
    const commandCharge = normalizeChargeLabel(
      selectedCommand?.commandData?.charge || selectedCommand?.commandData?.worksheetDetails?.charge,
    );
    setDraftXoMissionId(selectedXoMission?.id || xoCffOptions[0]?.id || '');
    setDraftXoCharge(selectedXoCharge || commandCharge || xoChargeOptions[0] || '');
    setShowTargetChargeModal(true);
  }, [selectedCommand, selectedXoCharge, selectedXoMission?.id, xoCffOptions, xoChargeOptions]);

  const applyXoTargetCharge = useCallback(() => {
    if (draftXoMissionId) {
      setSelectedXoMissionId(draftXoMissionId);
      const matchingCommand = filteredCommands.find(
        (command) => String(command?.missionId) === String(draftXoMissionId),
      );
      setSelectedCommandId(matchingCommand?.id || null);
    }
    setSelectedXoCharge(draftXoCharge);
    setSelectedRecord(null);
    setShowTargetChargeModal(false);
  }, [draftXoCharge, draftXoMissionId, filteredCommands]);

  const status = commandStatus(selectedCommand);
  const data = selectedCommand?.commandData || {};
  const isAdjustFire = Boolean(data.isAdjustFire) || String(data.warningOrder || '').trim().toUpperCase() === 'ADJUST FIRE';
  const recordRows = Array.isArray(data.recordRows) ? data.recordRows : [];
  const sortedRecordRows = [...recordRows].sort((a, b) => Number(a?.shotNumber || 0) - Number(b?.shotNumber || 0));
  const activeRecord = selectedRecord
    ? sortedRecordRows.find((row) => Number(row?.shotNumber) === Number(selectedRecord?.shotNumber)) || selectedRecord
    : null;
  const activeShotNumber = isAdjustFire ? Number(activeRecord?.shotNumber || 1) : null;
  const activeStatus = isAdjustFire ? getShotStatus(selectedCommand, activeShotNumber, status) : status;
  const shotFireAllowed = isFireForEffectRecord(activeRecord) || data.fireAllowedForGun !== false;
  const fireAllowed = selectedCommand && activeStatus === 'READY' && shotFireAllowed;
  const fired = activeStatus === 'FIRED';
  const canUseReady = Boolean(selectedCommand && !fired && !actionBusy);
  const canUseFire = Boolean(fireAllowed && !actionBusy);
  const details = buildStandardDetails(selectedCommand);
  const targetLabel = isXo ? cleanCffTargetNumber(selectedXoMission) : cleanTargetNumber(selectedCommand);
  const methodLabel = text(data.methodFullLabel || data.methodBadge, '-');
  const headerMethodLabel = isAdjustFire ? `${methodLabel} นัดที่ ${activeRecord?.shotNumber || 1}` : methodLabel;
  const unitName = text(mapping?.firingUnit?.unitName || mapping?.firingUnit?.shortName || mapping?.firingUnit?.callSign || mapping?.scenario?.name, '-');
  const gunNo = text(isXo ? selectedGunNumber : mapping?.gunNumber, '-');
  const pointName = text(selectedFiringPoint?.name, 'FP -');
  const pointAlt = selectedFiringPoint?.altitude ?? '-';
  const noCommand = !selectedCommand;
  const responsibilityTone = getGunResponsibilityTone(selectedCommand, activeRecord);
  const displayDf = getDisplayDf(selectedCommand, activeRecord);
  const displayQe = getDisplayQe(selectedCommand, activeRecord);

  return (
    <main className={`min-h-dvh overflow-x-hidden bg-fdc-black text-fdc-text ${isXo ? 'pb-[calc(11rem+env(safe-area-inset-bottom))]' : 'pb-[calc(7rem+env(safe-area-inset-bottom))]'}`}>
      <header className="sticky top-0 z-30 border-b border-fdc-border bg-fdc-black/95 px-3 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="เปิด Target List"
            onClick={() => setShowTargetSidebar(true)}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-fdc-olive text-lime-200 transition-colors touch-manipulation active:bg-fdc-olive/30"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-label font-bold text-fdc-yellow">
              {isXo ? `XO ${unitName}` : `Gun#${gunNo} ${unitName}`}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detail">
              <span className="text-fdc-muted">|</span>
              <span className="font-bold text-lime-200">{pointName}</span>
              <span className="font-numeric text-fdc-text">{formatFiringPointGrid(selectedFiringPoint)} ALT {text(pointAlt)}</span>
              <span className={connectionState === 'online' ? 'text-lime-200' : connectionState === 'connecting' ? 'text-fdc-yellow' : 'text-red-300'}>
                {connectionState === 'online' ? 'ONLINE' : connectionState === 'connecting' ? 'SYNC' : 'OFFLINE'}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isXo ? (
              <button
                type="button"
                onClick={() => setShowFiringPointModal(true)}
                className="min-h-11 border border-fdc-olive px-4 text-button font-bold text-lime-200 active:bg-fdc-olive/30"
              >
                FP
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              className="min-h-11 border border-fdc-border px-4 text-button font-bold text-fdc-muted active:bg-fdc-olive/20"
            >
              ออก
            </button>
          </div>
        </div>
        {isXo ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowGunModal(true)}
              className="min-h-11 border border-fdc-olive bg-black/20 px-3 text-button font-bold text-lime-200 touch-manipulation active:bg-fdc-olive/30"
            >
              GUN #{gunNo}
            </button>
            <button
              type="button"
              onClick={() => setShowFiringPointModal(true)}
              className="min-h-11 border border-fdc-olive bg-black/20 px-3 text-button font-bold text-lime-200 touch-manipulation active:bg-fdc-olive/30"
            >
              FP
            </button>
          </div>
        ) : null}
        {error ? <div className="mt-2 border border-red-500/60 bg-red-500/10 px-3 py-2 text-detail text-red-100">{error}</div> : null}
      </header>

      {showTargetSidebar ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="ปิด Target List"
            onClick={() => setShowTargetSidebar(false)}
            className="absolute inset-0 bg-black/80"
          />
          <aside className="relative z-10 flex h-dvh w-[86vw] max-w-[360px] flex-col border-r border-fdc-olive bg-fdc-dark shadow-2xl shadow-black/70">
            <div className="flex items-center justify-between border-b border-fdc-border px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-panel-title font-bold text-fdc-yellow">TARGET LIST</h2>
                <div className="mt-1 text-detail text-fdc-muted">
                  {loading ? 'SYNC...' : `${filteredCommands.length} รายการ`}
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิด Target List"
                onClick={() => setShowTargetSidebar(false)}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-fdc-border text-fdc-text transition-colors touch-manipulation active:bg-fdc-olive/30"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="divide-y divide-fdc-border/70">
                {filteredCommands.length ? filteredCommands.map((command) => {
                  const selected = command.id === selectedCommand?.id;
                  return (
                    <button
                      type="button"
                      key={command.id}
                      onClick={() => {
                        setSelectedCommandId(command.id);
                        if (isXo) {
                          setSelectedXoMissionId(command?.missionId || '');
                          setSelectedXoCharge(normalizeChargeLabel(
                            command?.commandData?.charge || command?.commandData?.worksheetDetails?.charge,
                          ));
                        }
                        setShowTargetSidebar(false);
                      }}
                      className={`grid min-h-12 w-full grid-cols-[minmax(0,1fr)_4.75rem_4.75rem] items-center gap-1.5 px-1.5 py-2 text-body touch-manipulation transition-colors active:bg-fdc-olive/25 ${selected ? 'border-b-2 border-fdc-yellow bg-fdc-yellow/5' : 'border-b-2 border-transparent'}`}
                    >
                      <span className="min-w-0 truncate text-left font-bold text-fdc-yellow">{cleanTargetNumber(command)}</span>
                      <span className="whitespace-nowrap text-center font-numeric font-bold text-lime-300">DF {padMil(getCommandDf(command))}</span>
                      <span className="whitespace-nowrap text-center font-numeric font-bold text-lime-300">QE {padMil(getCommandQe(command))}</span>
                    </button>
                  );
                }) : (
                  <div className="min-h-20 py-6 text-center text-body text-fdc-muted">NO TARGET</div>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <section className="space-y-3 px-3 py-3">
        <div className="border border-fdc-border bg-fdc-dark/90 p-3">
          <div className="mb-3 text-center">
            <div className="min-w-0">
              <div className="break-words text-h2 font-bold">
                <span className="text-fdc-yellow">{targetLabel}</span>
                <span className="px-2 text-fdc-muted">:</span>
                <span className="text-cyan-100">{noCommand ? '-' : headerMethodLabel}</span>
              </div>
              {isXo ? (
                <div className="mt-2 text-detail font-bold text-fdc-muted">
                  GUN #{gunNo}
                  <span className="px-2">·</span>
                  <span className={activeStatus === 'FIRED' ? 'text-red-300' : activeStatus === 'READY' ? 'text-lime-200' : 'text-fdc-yellow'}>
                    {noCommand ? 'NO COMMAND' : activeStatus}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className={`border p-3 text-center ${responsibilityTone.cardClass}`}>
              <div className={`text-label font-bold ${responsibilityTone.labelClass}`}>DF</div>
              <div className={`mt-1 font-numeric text-[54px] font-bold leading-none ${responsibilityTone.valueClass}`}>{padMil(displayDf)}</div>
            </div>
            <div className={`border p-3 text-center ${responsibilityTone.cardClass}`}>
              <div className={`text-label font-bold ${responsibilityTone.labelClass}`}>QE</div>
              <div className={`mt-1 font-numeric text-[54px] font-bold leading-none ${responsibilityTone.valueClass}`}>{padMil(displayQe)}</div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {details.map((item) => (
              <div key={item.label} className="min-h-16 border border-fdc-border bg-black/20 px-2 py-2 text-center">
                <div className="text-label font-bold text-fdc-muted">{item.label}</div>
                <div className="mt-1 break-words text-value font-bold text-fdc-text">{text(item.value)}</div>
              </div>
            ))}
          </div>

          {isAdjustFire ? (
            <button
              type="button"
              onClick={() => setShowRecordModal(true)}
              disabled={!sortedRecordRows.length}
              className="mt-3 min-h-14 w-full border border-fdc-olive bg-black/20 px-4 text-button font-bold text-lime-200 transition-opacity disabled:opacity-40 active:bg-fdc-olive/30"
            >
              บันทึกผลการยิง
            </button>
          ) : null}
        </div>
      </section>

      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-fdc-border bg-fdc-black/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        {isXo ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={openXoTargetCharge}
              className="col-span-2 grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border border-cyan-400/70 bg-cyan-400/10 px-3 text-button font-bold text-cyan-100 transition-colors touch-manipulation active:bg-cyan-400/20"
              aria-label={`เลือกเป้าหมาย ${targetLabel} และส่วนบรรจุ ${selectedXoCharge || 'ยังไม่เลือก'}`}
            >
              <span className="min-w-0 truncate text-right">
                เป้าหมาย <strong className="text-fdc-yellow">{targetLabel}</strong>
              </span>
              <span className="text-fdc-muted" aria-hidden="true">|</span>
              <span className="min-w-0 truncate text-left">
                ส่วนบรรจุ <strong className="font-numeric text-lime-200">{selectedXoCharge || 'เลือก'}</strong>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowHipShootModal(true)}
              disabled={!scenarioContext?.scenario}
              className="min-h-16 border border-lime-400 bg-lime-400/10 text-button font-bold text-lime-200 transition-colors touch-manipulation disabled:opacity-35 active:bg-lime-400/20"
            >
              HIP SHOOT
            </button>
            <button
              type="button"
              onClick={openM17}
              disabled={!selectedXoMission}
              className="min-h-16 border border-fdc-yellow bg-fdc-yellow/10 text-button font-bold text-fdc-yellow transition-colors touch-manipulation disabled:opacity-35 active:bg-fdc-yellow/20"
            >
              M17
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!canUseReady}
              onClick={() => runCommandAction(activeStatus === 'READY' ? 'hold' : 'ready', activeShotNumber)}
              className={`min-h-16 text-button font-bold text-black transition-opacity disabled:opacity-35 ${activeStatus === 'READY' ? 'bg-fdc-yellow active:bg-fdc-amber' : 'bg-lime-400 active:bg-lime-300'}`}
            >
              {activeStatus === 'READY' ? 'HOLD' : 'READY'}
            </button>
            <button
              type="button"
              disabled={!canUseFire}
              onClick={() => runCommandAction('fire', activeShotNumber)}
              className="min-h-16 bg-red-600 text-button font-bold text-white transition-opacity disabled:bg-red-950 disabled:text-red-300 disabled:opacity-45 active:bg-red-500"
            >
              {fired ? 'FIRED' : 'FIRE'}
            </button>
          </div>
        )}
      </footer>

      {showFiringPointModal ? (
        <ModalShell title="เลือก FP" onClose={() => setShowFiringPointModal(false)}>
          <div className="space-y-2">
            {firingPoints.length ? firingPoints.map((point) => (
              <button
                type="button"
                key={point.id}
                onClick={() => {
                  setSelectedFiringPointId(point.id);
                  setShowFiringPointModal(false);
                }}
                className={`min-h-16 w-full border px-3 py-2 text-left touch-manipulation active:bg-fdc-olive/30 ${point.id === selectedFiringPointId ? 'border-fdc-yellow bg-fdc-yellow/10' : 'border-fdc-border bg-black/20'}`}
              >
                <div className="text-body font-bold text-lime-200">{text(point.name, 'FP -')}</div>
                <div className="mt-1 font-numeric text-detail text-fdc-text">{formatFiringPointGrid(point)} ALT {text(point.altitude)}</div>
              </button>
            )) : (
              <div className="py-6 text-center text-fdc-muted">ไม่พบ FP ของหน่วยยิง</div>
            )}
          </div>
        </ModalShell>
      ) : null}

      {showGunModal ? (
        <ModalShell title="เลือก Gun" onClose={() => setShowGunModal(false)}>
          <div className="grid grid-cols-2 gap-2">
            {gunNumbers.length ? gunNumbers.map((gun) => (
              <button
                type="button"
                key={gun}
                onClick={() => {
                  setSelectedGunNumber(gun);
                  setShowGunModal(false);
                }}
                className={`min-h-16 border px-3 py-2 text-center font-numeric text-h3 font-bold touch-manipulation active:bg-fdc-olive/30 ${Number(gun) === Number(selectedGunNumber) ? 'border-fdc-yellow bg-fdc-yellow/10 text-fdc-yellow' : 'border-fdc-border bg-black/20 text-lime-200'}`}
              >
                GUN #{gun}
              </button>
            )) : (
              <div className="col-span-2 py-6 text-center text-fdc-muted">ไม่พบหมายเลขปืน</div>
            )}
          </div>
        </ModalShell>
      ) : null}

      {showTargetChargeModal ? (
        <ModalShell title="เลือกเป้าหมาย / ส่วนบรรจุ" onClose={() => setShowTargetChargeModal(false)} placement="center">
          <div className="space-y-5">
            <section aria-labelledby="xo-target-selector-label">
              <h3 id="xo-target-selector-label" className="mb-2 text-label font-bold text-fdc-yellow">CFF / เป้าหมาย</h3>
              <div className="space-y-2" role="listbox" aria-label="CFF เป้าหมาย XO">
                {xoCffOptions.length ? xoCffOptions.map((mission) => {
                  const active = String(mission.id) === String(draftXoMissionId);
                  const matchingCommand = filteredCommands.find(
                    (command) => String(command?.missionId) === String(mission.id),
                  );
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      key={mission.id}
                      onClick={() => {
                        setDraftXoMissionId(mission.id);
                        const commandCharge = normalizeChargeLabel(
                          matchingCommand?.commandData?.charge || matchingCommand?.commandData?.worksheetDetails?.charge,
                        );
                        if (commandCharge) setDraftXoCharge(commandCharge);
                      }}
                      className={`grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border px-3 py-2 text-left transition-colors touch-manipulation active:bg-fdc-olive/30 ${active ? 'border-fdc-yellow bg-fdc-yellow/10' : 'border-fdc-border bg-black/20'}`}
                    >
                      <span className="min-w-0">
                        <span className="block break-words text-body font-bold text-fdc-yellow">
                          {cleanCffTargetNumber(mission)}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-detail text-fdc-muted">
                          <span className="font-numeric">CFF #{text(mission?.cffNumber)}</span>
                          <span>{text(mission?.cff?.warningOrder, 'WO —')}</span>
                          <span className="font-numeric">{formatCffGrid(mission)}</span>
                        </span>
                      </span>
                      <span className={`whitespace-nowrap text-detail font-bold ${matchingCommand ? 'text-lime-200' : 'text-fdc-muted'}`}>
                        {matchingCommand ? 'มีคำสั่งยิง' : 'รอคำสั่งยิง'}
                      </span>
                    </button>
                  );
                }) : (
                  <div className="min-h-14 border border-fdc-border bg-black/20 px-3 py-4 text-center text-body text-fdc-muted">
                    ยังไม่มี CFF ใน Scenario นี้
                  </div>
                )}
              </div>
            </section>

            <section aria-labelledby="xo-charge-selector-label">
              <h3 id="xo-charge-selector-label" className="mb-2 text-label font-bold text-lime-200">ส่วนบรรจุ</h3>
              <div className="grid grid-cols-3 gap-2" role="listbox" aria-label="ส่วนบรรจุ XO">
                {xoChargeOptions.length ? xoChargeOptions.map((charge) => {
                  const active = String(charge) === String(draftXoCharge);
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      key={charge}
                      onClick={() => setDraftXoCharge(charge)}
                      className={`min-h-12 border px-2 font-numeric text-button font-bold transition-colors touch-manipulation active:bg-fdc-olive/30 ${active ? 'border-lime-300 bg-lime-400/15 text-lime-100' : 'border-fdc-border bg-black/20 text-fdc-text'}`}
                    >
                      {charge}
                    </button>
                  );
                }) : (
                  <div className="col-span-3 min-h-12 border border-fdc-border bg-black/20 px-3 py-3 text-center text-body text-fdc-muted">
                    ไม่พบข้อมูลส่วนบรรจุ
                  </div>
                )}
              </div>
            </section>

            <div className="grid grid-cols-2 gap-2 border-t border-fdc-border pt-4">
              <button
                type="button"
                onClick={() => setShowTargetChargeModal(false)}
                className="min-h-12 border border-fdc-border px-3 text-button font-bold text-fdc-text transition-colors touch-manipulation active:bg-fdc-olive/30"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={applyXoTargetCharge}
                disabled={!draftXoMissionId || !draftXoCharge}
                className="min-h-12 border border-lime-300 bg-lime-400/15 px-3 text-button font-bold text-lime-100 transition-colors touch-manipulation disabled:opacity-35 active:bg-lime-400/25"
              >
                ใช้ค่านี้
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {showRecordModal ? (
        <ModalShell title="บันทึกผลการยิง" onClose={() => setShowRecordModal(false)} placement="center">
          <div className="space-y-2">
            {sortedRecordRows.length ? sortedRecordRows.map((row) => (
              <button
                type="button"
                key={`${selectedCommand?.id || 'record'}-${row.shotNumber}`}
                onClick={() => {
                  setSelectedRecord(row);
                  setShowRecordModal(false);
                }}
                className={`grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] items-center gap-2 border px-3 py-2 text-left touch-manipulation active:bg-fdc-olive/30 ${activeRecord?.shotNumber === row.shotNumber ? 'border-fdc-yellow bg-fdc-yellow/10' : 'border-fdc-border bg-black/20'}`}
              >
                <span className="whitespace-nowrap text-body font-bold text-fdc-yellow">นัดที่ {row.shotNumber}</span>
                <span className="min-w-0 truncate text-body font-bold text-fdc-text">{recordAmmoLabel(row)}</span>
                <span className="whitespace-nowrap font-numeric text-body font-bold text-fdc-yellow">{text(row.count)}</span>
                <span className="whitespace-nowrap font-numeric text-body font-bold text-lime-300">DF {padMil(row.df)}</span>
                <span className="whitespace-nowrap font-numeric text-body font-bold text-lime-300">QE {padMil(row.qe)}</span>
              </button>
            )) : (
              <div className="py-6 text-center text-fdc-muted">ยังไม่มี Record</div>
            )}
          </div>
        </ModalShell>
      ) : null}

      {isXo ? (
        <Modal
          open={showHipShootModal}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-none h-[92dvh] max-h-[92dvh] mx-2"
          onClose={() => setShowHipShootModal(false)}
          title="XO · HIP SHOOT"
        >
          <div className="h-full min-h-0 overflow-auto p-3 sm:p-4">
            {scenarioContext?.scenario ? (
              <HipShootFiringPointManager
                scenarioId={mapping?.scenarioId}
                scenario={scenarioContext.scenario}
                units={(scenarioContext.scenario.firingUnits || []).filter((unit) => String(unit.id) === String(mapping?.firingUnitId))}
                primaryCharge={selectedXoCharge || data.charge || data.worksheetDetails?.charge || ''}
                onUpdate={async () => {
                  await Promise.all([
                    scenarioContext.loadScenario?.(),
                    loadGunline({ silent: true }),
                  ]);
                }}
                onSaved={() => setShowHipShootModal(false)}
              />
            ) : (
              <div className="grid h-full place-items-center text-body text-fdc-muted">LOADING HIP SHOOT</div>
            )}
          </div>
        </Modal>
      ) : null}

      {isXo ? (
        <Modal
          open={showM17Modal}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-5xl h-[92dvh] max-h-[92dvh] mx-2"
          onClose={() => setShowM17Modal(false)}
          title={`XO · M17 · ${targetLabel} · GUN #${gunNo}`}
        >
          <div className="h-full min-h-0 overflow-hidden p-3 sm:p-4">
            <M17AdjustFiringPanel
              projection={m17Projection}
              loading={m17Loading}
              error={m17Error}
            />
          </div>
        </Modal>
      ) : null}

      {showLogoutModal ? (
        <ModalShell title="ยืนยันออกจากระบบ" onClose={() => setShowLogoutModal(false)} placement="center">
          <div className="space-y-4">
            <div className="border border-fdc-border bg-black/25 px-4 py-4 text-center text-body text-fdc-text">
              ต้องการออกจากระบบ{isXo ? ' XO' : 'เครื่องปืนนี้'}หรือไม่
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="min-h-14 border border-fdc-border px-4 text-button font-bold text-fdc-text transition-colors touch-manipulation active:bg-fdc-olive/30"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-14 border border-red-500 bg-red-700 px-4 text-button font-bold text-white transition-colors touch-manipulation active:bg-red-600"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}
    </main>
  );
}
