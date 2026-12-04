import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellRing,
  CheckCircle2,
  Clock3,
  Crosshair,
  Radio,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import {
  firingPlanExecutionStates,
  formatFiringPlanDuration,
} from '../../utils/firingPlan';
import { playAlertSoundOnce } from '../../utils/alertSound';
import './FiringPlanExecutionAlertDeck.css';

function apiError(error, fallback) {
  return error?.response?.data?.error || error?.message || fallback;
}

function firingDataLines(target) {
  const data = target?.firingData || {};
  if (data.mode === 'SPECIAL') {
    return (data.guns || []).map((gun) => `#${gun.gunNumber} ท.${gun.deflection ?? '—'} · มุมยิง ${gun.qe ?? '—'}`);
  }
  return [`มุมทิศ ${data.deflection ?? '—'} · มุมยิง ${data.qe ?? '—'}`];
}

function phasePresentation(state) {
  const shotNumber = state.shot?.shotNumber || 0;
  const targetNumber = state.target?.targetNumber || 'TGT';
  if (state.phase === 'COUNTDOWN') {
    return {
      kicker: 'เตรียมยิง',
      headline: String(state.secondsToFire),
      detail: `${targetNumber} · นัดที่ ${shotNumber}`,
      tone: state.secondsToFire <= 5 ? 'danger' : 'countdown',
      Icon: Clock3,
    };
  }
  if (state.phase === 'FIRE') {
    return { kicker: 'คำสั่งตามตาราง', headline: 'ยิง', detail: `${targetNumber} · นัดที่ ${shotNumber}`, tone: 'fire', Icon: Radio };
  }
  if (state.phase === 'POST_FIRE') {
    return {
      kicker: `นัดที่ ${shotNumber} ยิงไปแล้ว`,
      headline: String(state.postSecond),
      detail: state.shot?.shotIndex < (state.pair?.shots?.length || 0) - 1 ? 'นัดต่อไปเตรียมตัว' : `${targetNumber} นัดสุดท้าย`,
      tone: 'post',
      Icon: CheckCircle2,
    };
  }
  if (state.phase === 'TARGET_COMPLETE') {
    return {
      kicker: 'เป้าหมายยิงเสร็จ',
      headline: targetNumber,
      detail: `เป้าหมายถัดไป ${state.nextTarget?.targetNumber || '—'} ใน ${formatFiringPlanDuration(state.secondsToNext)}`,
      tone: 'complete',
      Icon: CheckCircle2,
    };
  }
  if (state.phase === 'WAIT_IMPACT') {
    return {
      kicker: 'ยิงครบแล้ว',
      headline: 'รอกระสุนตก',
      detail: `อีก ${formatFiringPlanDuration(state.secondsToImpact)}`,
      tone: 'waiting',
      Icon: Crosshair,
    };
  }
  if (state.phase === 'COMPLETED') {
    return { kicker: 'แผนการยิง', headline: 'เสร็จสิ้น', detail: 'ตรวจสอบและกดรับทราบ', tone: 'complete', Icon: CheckCircle2 };
  }
  const seconds = state.secondsToFire || 0;
  return {
    kicker: 'เตรียมการ',
    headline: state.target?.targetNumber || 'รอเวลา',
    detail: state.shot ? `นัดที่ ${shotNumber} · อีก ${formatFiringPlanDuration(seconds)}` : 'รอเริ่มแผนการยิง',
    tone: 'prep',
    Icon: BellRing,
  };
}

export function FiringPlanExecutionCard({ state, index, total, connectionState, acknowledging, onAcknowledge }) {
  const execution = state.execution;
  const plan = execution.scheduleSnapshot?.plan || {};
  const pair = state.pair || state.shot?.pair || {};
  const presentation = phasePresentation(state);
  const Icon = presentation.Icon;
  const lines = firingDataLines(state.phase === 'TARGET_COMPLETE' ? state.nextShot?.pair : state.shot?.pair || pair);
  return (
    <section
      className={`fp-execution-alert-card is-${presentation.tone} ${index > 0 ? 'is-stacked' : ''}`}
      style={{ '--fp-alert-stack-index': index }}
      role={state.phase === 'COMPLETED' ? 'alert' : 'region'}
      aria-live={state.phase === 'COMPLETED' ? 'assertive' : 'off'}
      aria-label={`${presentation.kicker} ${presentation.headline} ${presentation.detail}`}
    >
      {state.phase !== 'COMPLETED' && (
        <span className="sr-only" aria-live="polite">{presentation.kicker} {presentation.headline} {presentation.detail}</span>
      )}
      <header>
        <span className="fp-execution-alert-kicker"><Icon size={18} aria-hidden="true" /> {presentation.kicker}</span>
        <span className="fp-execution-alert-order">{index + 1} / {total}</span>
      </header>
      <div className="fp-execution-alert-body">
        <div className="fp-execution-alert-signal">
          <strong>{presentation.headline}</strong>
          <span>{presentation.detail}</span>
        </div>
        <div className="fp-execution-alert-context">
          <strong>{plan.name || 'FIRING PLAN'} · {pair.firingUnitCallSign || pair.firingUnitName || plan.firingUnitName || 'หน่วยยิง'}</strong>
          <span>ที่ตั้งยิง {pair.firingPointName || plan.firingPointName || '—'} · เวลาแล่น {pair.timeOfFlightSeconds ?? '—'} วินาที</span>
          <span>เวลาระบบ {new Date(state.nowMs).toLocaleTimeString('th-TH', { hour12: false })}</span>
          {lines.slice(0, 3).map((line) => <span key={line}>{line}</span>)}
          {lines.length > 3 && <span>และอีก {lines.length - 3} กระบอก</span>}
        </div>
      </div>
      {connectionState !== 'online' && (
        <div className="fp-execution-alert-offline" role="alert"><WifiOff size={16} aria-hidden="true" /> ขาดการเชื่อมต่อ · ใช้เวลาที่ซิงก์ล่าสุด</div>
      )}
      {state.phase === 'COMPLETED' && (
        <button type="button" className="fp-execution-alert-ack" disabled={acknowledging} onClick={onAcknowledge}>
          <CheckCircle2 size={18} aria-hidden="true" /> {acknowledging ? 'กำลังรับทราบ…' : 'รับทราบ'}
        </button>
      )}
    </section>
  );
}

export default function FiringPlanExecutionAlertDeck() {
  const { scenario, socket, connectionState } = useScenario();
  const [executions, setExecutions] = useState([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [acknowledgingId, setAcknowledgingId] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const initialSoundPassRef = useRef(true);
  const soundedRef = useRef(new Set());

  useEffect(() => {
    setExecutions([]);
    setHydrated(false);
    initialSoundPassRef.current = true;
    soundedRef.current = new Set();
  }, [scenario?.id]);

  const applyPayload = useCallback((payload) => {
    if (payload?.serverNow) setServerOffsetMs(new Date(payload.serverNow).getTime() - Date.now());
    if (payload?.execution) {
      setExecutions((current) => {
        if (payload.execution.cancelledAt || payload.execution.status === 'CANCELLED') {
          return current.filter((row) => row.id !== payload.execution.id);
        }
        return current.some((row) => row.id === payload.execution.id)
          ? current.map((row) => row.id === payload.execution.id ? payload.execution : row)
          : [...current, payload.execution];
      });
    }
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!scenario?.id) return;
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/firing-plan-executions`, { skipSilentRefresh: true });
      setServerOffsetMs(new Date(data.serverNow).getTime() - Date.now());
      setExecutions(Array.isArray(data.executions) ? data.executions : []);
      setHydrated(true);
    } catch (error) {
      if (!silent) toast.error(apiError(error, 'โหลดสถานะแผนการยิงไม่สำเร็จ'));
    }
  }, [scenario?.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now() + serverOffsetMs), 250);
    return () => window.clearInterval(interval);
  }, [serverOffsetMs]);
  useEffect(() => {
    if (!socket || !scenario?.id) return undefined;
    const onUpsert = (payload) => {
      if (payload?.execution?.scenarioId && String(payload.execution.scenarioId) !== String(scenario.id)) return;
      applyPayload(payload);
    };
    const onAcknowledged = ({ executionId }) => setExecutions((current) => current.filter((row) => row.id !== executionId));
    const onConnect = () => load({ silent: true });
    socket.on('firing-plan-execution:upsert', onUpsert);
    socket.on('firing-plan-execution:cancelled', onUpsert);
    socket.on('firing-plan-execution:acknowledged', onAcknowledged);
    socket.on('connect', onConnect);
    return () => {
      socket.off('firing-plan-execution:upsert', onUpsert);
      socket.off('firing-plan-execution:cancelled', onUpsert);
      socket.off('firing-plan-execution:acknowledged', onAcknowledged);
      socket.off('connect', onConnect);
    };
  }, [applyPayload, load, scenario?.id, socket]);
  useEffect(() => {
    const interval = window.setInterval(() => load({ silent: true }), 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') load({ silent: true }); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const states = useMemo(() => executions
    .flatMap((execution) => firingPlanExecutionStates(execution, nowMs))
    .filter((state) => state.phase !== 'CANCELLED')
    .sort((left, right) => left.nextEventAt - right.nextEventAt), [executions, nowMs]);

  useEffect(() => {
    if (!hydrated) return;
    const soundEvents = states.map((state) => {
      if (state.phase === 'COUNTDOWN' && state.secondsToFire === 15) return { state, soundKey: `${state.execution.id}:${state.shot.id}:t15` };
      if (state.phase === 'FIRE') return { state, soundKey: `${state.execution.id}:${state.shot.id}:fire` };
      return null;
    }).filter(Boolean);
    if (initialSoundPassRef.current) {
      soundEvents.forEach(({ soundKey }) => soundedRef.current.add(soundKey));
      initialSoundPassRef.current = false;
      return;
    }
    soundEvents.forEach(({ state, soundKey }) => {
      if (soundedRef.current.has(soundKey)) return;
      soundedRef.current.add(soundKey);
      playAlertSoundOnce({
        source: 'FIRING_PLAN_EXECUTION',
        eventType: state.phase,
        eventId: soundKey,
        revision: state.execution.revision || 1,
      }).catch(() => {});
    });
  }, [hydrated, states]);

  const acknowledge = async (executionId) => {
    if (!executionId || acknowledgingId) return;
    setAcknowledgingId(executionId);
    try {
      await api.post(`/firing-plan-executions/${executionId}/acknowledge`);
      setExecutions((current) => current.filter((row) => row.id !== executionId));
    } catch (error) {
      toast.error(apiError(error, 'รับทราบสถานะไม่สำเร็จ'));
    } finally {
      setAcknowledgingId('');
    }
  };

  if (!states.length) return null;
  return createPortal(
    <div className="fp-execution-alert-deck" aria-label="สถานะระบบแผนการยิง">
      {states.slice(0, 3).map((state, index) => (
        <FiringPlanExecutionCard
          key={`${state.execution.id}:${state.streamId}`}
          state={state}
          index={index}
          total={states.length}
          connectionState={connectionState}
          acknowledging={acknowledgingId === state.execution.id}
          onAcknowledge={() => acknowledge(state.execution.id)}
        />
      ))}
      {states.some((state) => state.phase === 'FIRE') && (
        <span className="sr-only" role="alert"><ShieldAlert aria-hidden="true" /> ยิงตามตาราง</span>
      )}
    </div>,
    document.body,
  );
}
