import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import Modal from '../common/Modal';
import DtgText from '../common/DtgText';
import DA4200Sheet from './DA4200Sheet';
import AddMetMessageModal from './AddMetMessageModal';
import DA3677Detail from './DA3677Detail';
import { buildMetGroups, parseMetGroups } from './metMessageGroups';
import { formatDtgStamp } from '../../utils/dtg';
import { formatChargeCanonicalLabel } from '../../utils/military';

const MODE_META = {
  concurrent: { label: 'CONC', title: 'CONCURRENT MET', tone: 'text-fdc-lime', border: 'border-fdc-lime/50', bg: 'bg-fdc-lime/10' },
  metVE: { label: 'MET+VE', title: 'MET + VE', tone: 'text-fdc-on-yellow', border: 'border-fdc-yellow-border', bg: 'bg-fdc-yellow-accent' },
  subsequent: { label: 'SUB', title: 'SUBSEQUENT MET', tone: 'text-sky-300', border: 'border-sky-400/50', bg: 'bg-sky-400/10' },
  special: { label: 'SPC', title: 'SPECIAL MET', tone: 'text-purple-300', border: 'border-purple-400/50', bg: 'bg-purple-400/10' },
};

function modeMeta(mode) {
  return MODE_META[mode] || MODE_META.concurrent;
}

function recordMode(record) {
  return String(record?.mode || '').startsWith('special-') ? 'special' : record?.mode;
}

function recordCreatedMs(record) {
  const value = record?.savedAt || record?.metDtg || record?.createdAt || record?.id || '';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
function metMessageCreatedMs(message) {
  const value = message?.createdAt || message?.updatedAt || message?.validAt || message?.id || '';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
function sortMetMessagesByNewest(messages = []) {
  return [...messages].sort((a, b) => {
    const diff = metMessageCreatedMs(b) - metMessageCreatedMs(a);
    if (diff !== 0) return diff;
    return String(b?.id || '').localeCompare(String(a?.id || ''));
  });
}

function buildSequenceMap(records = []) {
  const ordered = [...records].sort((a, b) => {
    const diff = recordCreatedMs(a) - recordCreatedMs(b);
    if (diff !== 0) return diff;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
  return ordered.reduce((map, record, index) => {
    map[record.id] = index + 1;
    return map;
  }, {});
}

function recordDisplayName(record, sequence = null) {
  const meta = modeMeta(recordMode(record));
  const seq = sequence ?? record?.computeMeta?.metSequence ?? null;
  return seq ? `${meta.label} #${seq}` : (record?.computeMeta?.metName || meta.title);
}

function firstPresent(...values) {
  return values.find((value) => value != null && String(value).trim() !== '') ?? null;
}

function recordChargeLabel(record) {
  const meta = record?.computeMeta || {};
  return formatChargeCanonicalLabel(firstPresent(
    meta.firingConditions?.charge,
    meta.metVeCharge,
    meta.sourceConcurrentRecord?.computeMeta?.firingConditions?.charge,
    meta.sourceConcurrent?.computeMeta?.firingConditions?.charge,
    meta.regCorr?.data?.firingConditions?.charge,
    meta.correctionIdentity?.formation?.charge,
    record?.charge,
  ), 'CHG —') || 'CHG —';
}

function itemDisplay(record, key) {
  const item = record?.totalCorrections?.[key]
    || record?.metVeTotals?.[key]
    || record?.computeMeta?.totalCorrections?.[key]
    || record?.computeMeta?.metVeTotals?.[key]
    || record?.concurrentMetValues?.[key]
    || record?.computeMeta?.concurrentMetValues?.[key];
  if (!item) return '—';
  return item.display || (item.value == null || item.value === '' ? '—' : String(item.value));
}

function sourceLabel(record) {
  if (!record) return '—';
  if (record.mode === 'concurrent') {
    const raw = record.regLabel || record.computeMeta?.regCorr?.data?.source?.targetNumber || '';
    const cleaned = String(raw).replace(/^#\s*/, 'REG ').trim();
    return cleaned || 'REG —';
  }
  if (record.mode === 'metVE') {
    const source = record.batteryName || record.computeMeta?.gaugePointMissionLabel || '';
    return source ? `SRC ${source}` : 'MET + VE';
  }
  if (record.mode === 'subsequent') {
    const concurrentDtg = record.computeMeta?.sourceConcurrentRecord?.metDtg;
    const gauge = record.computeMeta?.gaugePointMissionLabel;
    return [
      concurrentDtg ? `SRC CONC ${concurrentDtg}` : null,
      gauge ? `GP ${gauge}` : null,
    ].filter(Boolean).join(' | ') || 'SUBSEQUENT MET';
  }
  return record.regLabel ? String(record.regLabel).replace(/^#\s*/, 'REG ') : record.batteryName || record.computeMeta?.sheetMode || 'SPECIAL MET';
}

function resultCells(record) {
  const mode = recordMode(record);
  if (mode === 'concurrent') {
    return [
      ['POS DF', itemDisplay(record, 'posDfCorr')],
      ['POS VE', itemDisplay(record, 'posVe')],
      ['POS FZ', itemDisplay(record, 'posFuzeCorr')],
    ];
  }
  return [
    ['TOT RG', itemDisplay(record, 'totRangeCorr')],
    ['TOT DF', itemDisplay(record, 'totDfCorr')],
    ['TOT FZ', itemDisplay(record, 'totFuzeCorr')],
  ];
}

function recordComment(record) {
  return record?.computeMeta?.comment
    ?? record?.computeMeta?.recordComment
    ?? record?.comment
    ?? '';
}

function metMessageComment(message) {
  return message?.metData?.comment ?? message?.comment ?? '';
}

function formatMetMessageTime(msg) {
  if (!msg?.validAt) return '';
  return formatDtgStamp(msg.validAt);
}

function packedLineGroups(zone = {}) {
  const lineNumber = String(zone.lineNumber ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const windDir = String(zone.windDir ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const windSpeed = String(zone.windSpeed ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const airTemp = String(zone.temperature ?? '').replace(/\D/g, '').padStart(3, '0').slice(-3);
  const airDensity = String(zone.pressure ?? '').replace(/\D/g, '').padStart(3, '0').slice(-3);
  return [`${lineNumber}${windDir}${windSpeed}`, `${airTemp}${airDensity}`];
}

export function MetMessageIndexPanel() {
  const { scenario, socket } = useScenario();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [showComposer, setShowComposer] = useState(false);
  const [messageCommentDrafts, setMessageCommentDrafts] = useState({});
  const [savingMessageCommentIds, setSavingMessageCommentIds] = useState({});
  const orderedMessages = useMemo(() => sortMetMessagesByNewest(messages), [messages]);

  const fetchMet = useCallback(async () => {
    if (!scenario?.id) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/met`);
      setMessages(data || []);
    } catch {
      // keep browser quiet; correction calculator still validates selected message.
    } finally {
      setLoading(false);
    }
  }, [scenario?.id]);

  useEffect(() => { fetchMet(); }, [fetchMet]);

  useEffect(() => {
    setMessageCommentDrafts((current) => {
      const next = {};
      messages.forEach((msg) => {
        next[msg.id] = current[msg.id] ?? metMessageComment(msg);
      });
      return next;
    });
  }, [messages]);

  useEffect(() => {
    if (!socket) return undefined;
    const handler = () => fetchMet();
    socket.on('met:updated', handler);
    return () => socket.off('met:updated', handler);
  }, [socket, fetchMet]);

  async function deleteMessage(msg) {
    if (!scenario?.id || !msg?.id) return;
    const ok = window.confirm(`ลบข่าว ${formatMetMessageTime(msg) || msg.id.slice(0, 8)} ?`);
    if (!ok) return;
    try {
      await api.delete(`/scenarios/${scenario.id}/met/${msg.id}`);
      if (viewing?.id === msg.id) setViewing(null);
      await fetchMet();
      toast.success('ลบ Met Message แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบ Met Message ไม่ได้');
    }
  }

  async function saveMessageComment(msg) {
    if (!scenario?.id || !msg?.id) return;
    const nextComment = messageCommentDrafts[msg.id] ?? '';
    if (nextComment === metMessageComment(msg)) return;
    setSavingMessageCommentIds((current) => ({ ...current, [msg.id]: true }));
    try {
      const { data } = await api.put(`/scenarios/${scenario.id}/met/${msg.id}`, {
        metData: {
          ...(msg.metData || {}),
          comment: nextComment,
        },
      });
      setMessages((current) => current.map((item) => (item.id === data.id ? data : item)));
      if (viewing?.id === data.id) setViewing(data);
      toast.success('บันทึก Comment แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก Comment ไม่สำเร็จ');
    } finally {
      setSavingMessageCommentIds((current) => {
        const next = { ...current };
        delete next[msg.id];
        return next;
      });
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col border border-fdc-border bg-fdc-dark/70">
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,0.7fr)_minmax(280px,0.3fr)]">
        <div className="flex min-h-0 flex-col border-r border-fdc-border">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {loading && <div className="py-3 text-center text-fdc-muted">กำลังโหลด...</div>}
            {!loading && messages.length === 0 && (
              <div className="px-3 py-6 text-center text-fdc-muted">ยังไม่มี Met Message</div>
            )}
            {orderedMessages.map((msg) => {
              const data = msg.metData || {};
              const groups = buildMetGroups(data);
              const parsed = parseMetGroups(groups);
              const lineZone = (data.zones || []).find(z => String(z.lineNumber).padStart(2, '0') === parsed.lineNumber) || {};
              const [lineFirst, lineSecond] = packedLineGroups({ ...lineZone, lineNumber: parsed.lineNumber });
              const active = viewing?.id === msg.id;
              const draftComment = messageCommentDrafts[msg.id] ?? '';
              const commentDirty = draftComment !== metMessageComment(msg);
              const savingComment = Boolean(savingMessageCommentIds[msg.id]);
              return (
                <div
                  key={msg.id}
                  role="button"
                  tabIndex={0}
                  className={`met-message-index-row grid min-h-[42px] grid-cols-[118px_minmax(150px,1fr)_minmax(180px,1.2fr)_54px_56px_44px] items-center gap-2 border-b border-fdc-grid/25 px-2 py-1.5 text-left ${active ? 'is-active border-l-2 border-l-fdc-lime bg-fdc-olive/15' : ''}`}
                  onClick={() => setViewing(active ? null : msg)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setViewing(active ? null : msg);
                    }
                  }}
                >
                  <div className="min-w-0 truncate font-numeric font-black text-fdc-yellow-text" style={{ fontSize: 'var(--font-size-detail)' }}>
                    {formatMetMessageTime(msg) || `MSG-${msg.id?.slice(0, 6)}`}
                  </div>
                  <div className="min-w-0 truncate text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>
                    {parsed.areaUnit} · LINE {parsed.lineNumber} · {lineFirst} {lineSecond}
                  </div>
                  <input
                    type="text"
                    className="min-h-[30px] min-w-0 border border-fdc-grid/70 bg-fdc-black/60 px-2 font-numeric font-bold text-fdc-yellow-text outline-none transition-colors placeholder:text-fdc-muted/45 focus:border-fdc-lime/70"
                    style={{ fontSize: 'var(--font-size-label)' }}
                    value={draftComment}
                    placeholder="COMMENT"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        saveMessageComment(msg);
                      }
                    }}
                    onChange={(event) => {
                      const value = event.target.value;
                      setMessageCommentDrafts((current) => ({ ...current, [msg.id]: value }));
                    }}
                  />
                  <button
                    type="button"
                    className={`flex h-[30px] items-center justify-center border px-1 font-black uppercase tracking-wider transition-colors ${
                      commentDirty
                        ? 'border-fdc-lime/70 bg-fdc-lime/10 text-fdc-lime hover:bg-fdc-lime/20'
                        : 'border-fdc-grid/50 bg-fdc-black/40 text-fdc-muted/60'
                    }`}
                    style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}
                    disabled={!commentDirty || savingComment}
                    onClick={(event) => {
                      event.stopPropagation();
                      saveMessageComment(msg);
                    }}
                    title="บันทึก Comment"
                  >
                    {savingComment ? '...' : 'SAVE'}
                  </button>
                  <button
                    type="button"
                    className="flex h-[30px] items-center justify-center border border-fdc-yellow-border px-2 font-bold text-fdc-yellow-text hover:border-fdc-lime/60 hover:text-fdc-lime"
                    style={{ fontSize: 'var(--font-size-label)' }}
                    onClick={(event) => {
                      event.stopPropagation();
                      setEditing(msg);
                      setShowComposer(true);
                    }}
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    className="flex h-[30px] items-center justify-center border border-red-500/60 bg-red-950/40 px-2 font-bold text-red-300 hover:bg-red-900/60"
                    style={{ fontSize: 'var(--font-size-label)' }}
                    onClick={(event) => {
                      event.stopPropagation();
                      deleteMessage(msg);
                    }}
                  >
                    ลบ
                  </button>
                </div>
              );
            })}
          </div>
          <div className="shrink-0 border-t border-fdc-border px-3 py-2">
            <button
              type="button"
              className="w-full min-h-[42px] border border-red-500/70 bg-red-950/70 px-3 font-black uppercase tracking-widest text-red-200 hover:bg-red-900/80"
              style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}
              onClick={() => { setEditing(null); setShowComposer(true); }}
            >
              เพิ่ม Met Message
            </button>
          </div>
        </div>
        <div className="min-h-0 overflow-hidden p-2">
          {viewing ? (
            <DA3677Detail metMessage={viewing} />
          ) : (
            <div className="flex h-full items-center justify-center text-center text-fdc-muted">
              เลือก Met Message เพื่อดูรายละเอียด
            </div>
          )}
        </div>
      </div>

      <AddMetMessageModal
        open={showComposer}
        editingMessage={editing}
        onClose={() => { setShowComposer(false); setEditing(null); }}
        onSaved={() => {
          setShowComposer(false);
          setEditing(null);
          fetchMet();
        }}
      />
    </div>
  );
}

export function MetRecordListPanel({ mode, records = [], onOpenRecord, onDeleteRecord, onCreateSheet, onSaveComment }) {
  const meta = modeMeta(mode);
  const canCreate = ['concurrent', 'metVE', 'subsequent'].includes(mode);
  const sequenceMap = useMemo(() => buildSequenceMap(records), [records]);
  const [commentDrafts, setCommentDrafts] = useState({});
  const [savingCommentIds, setSavingCommentIds] = useState({});

  useEffect(() => {
    setCommentDrafts((current) => {
      const next = {};
      records.forEach((record) => {
        next[record.id] = current[record.id] ?? recordComment(record);
      });
      return next;
    });
  }, [records]);

  const saveComment = async (record) => {
    if (!record?.id || !onSaveComment) return;
    const nextComment = commentDrafts[record.id] ?? '';
    if (nextComment === recordComment(record)) return;
    setSavingCommentIds((current) => ({ ...current, [record.id]: true }));
    try {
      await onSaveComment(record, nextComment);
    } finally {
      setSavingCommentIds((current) => {
        const next = { ...current };
        delete next[record.id];
        return next;
      });
    }
  };

  return (
      <div className="flex h-full min-h-0 flex-col border border-fdc-border bg-fdc-dark/70">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {records.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center">
              <div>
                <div className="font-black uppercase tracking-widest text-fdc-muted" style={{ fontSize: 'var(--font-size-label)' }}>
                  ยังไม่มี Record
                </div>
                <div className="mt-1 text-fdc-muted/60" style={{ fontSize: 'var(--font-size-micro)' }}>
                  สร้าง Worksheet เพื่อเริ่มคำนวณ
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-fdc-grid/30">
              {records.map((record, index) => {
                const recMeta = modeMeta(recordMode(record));
                const sequence = sequenceMap[record.id] ?? record.computeMeta?.metSequence ?? null;
                const draftComment = commentDrafts[record.id] ?? '';
                const commentDirty = draftComment !== recordComment(record);
                const savingComment = Boolean(savingCommentIds[record.id]);
                return (
                  <div
                    key={record.id}
                    role="button"
                    tabIndex={0}
                    className="met-record-list-row grid w-full grid-cols-[64px_minmax(92px,0.55fr)_minmax(118px,0.9fr)_minmax(160px,1.05fr)_minmax(180px,1.1fr)_64px_44px] items-center gap-2 px-3 py-2 text-left"
                    onClick={() => onOpenRecord?.(record)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onOpenRecord?.(record);
                      }
                    }}
                  >
                    <span className={`inline-flex h-7 items-center justify-center border px-2 font-black tracking-widest ${recMeta.tone} ${recMeta.border} ${recMeta.bg}`} style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}>
                      {recMeta.label}
                    </span>
                    <span className="min-w-0 truncate font-numeric font-bold text-fdc-yellow-text" style={{ fontSize: 'var(--font-size-label)' }}>
                      <DtgText value={record.savedAt || record.metDtg} />
                    </span>
                    <span className="min-w-0 font-numeric">
                      <span className="block truncate font-black text-fdc-yellow-text" style={{ fontSize: 'var(--font-size-label)' }}>
                        {recordDisplayName(record, sequence)}
                      </span>
                      <span className="block truncate text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>
                        <span className="met-record-charge-chip">{recordChargeLabel(record)}</span>
                        <span className="mx-1 text-fdc-muted/50">|</span>
                        {sourceLabel(record)}
                      </span>
                    </span>
                    <span className="grid min-w-0 grid-cols-3 gap-1">
                      {resultCells(record).map(([label, value]) => (
                        <span key={label} className="min-w-0 truncate font-numeric">
                          <span className="mr-1 text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>{label}</span>
                          <span className="font-bold text-fdc-yellow-text" style={{ fontSize: 'var(--font-size-label)' }}>{value}</span>
                        </span>
                      ))}
                    </span>
                    <input
                      type="text"
                      className="min-h-[32px] min-w-0 border border-fdc-grid/70 bg-fdc-black/60 px-2 font-numeric font-bold text-fdc-yellow-text outline-none transition-colors placeholder:text-fdc-muted/45 focus:border-fdc-lime/70"
                      style={{ fontSize: 'var(--font-size-label)' }}
                      value={draftComment}
                      placeholder="COMMENT"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          saveComment(record);
                        }
                      }}
                      onChange={(event) => {
                        const value = event.target.value;
                        setCommentDrafts((current) => ({ ...current, [record.id]: value }));
                      }}
                    />
                    <button
                      type="button"
                      className={`flex h-8 items-center justify-center border px-2 font-black uppercase tracking-wider transition-colors ${
                        commentDirty
                          ? 'border-fdc-lime/70 bg-fdc-lime/10 text-fdc-lime hover:bg-fdc-lime/20'
                          : 'border-fdc-grid/50 bg-fdc-black/40 text-fdc-muted/60'
                      }`}
                      style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}
                      disabled={!commentDirty || savingComment}
                      onClick={(event) => {
                        event.stopPropagation();
                        saveComment(record);
                      }}
                      title="บันทึก Comment"
                    >
                      {savingComment ? '...' : 'SAVE'}
                    </button>
                    <button
                      type="button"
                      className="flex h-8 items-center justify-center border border-red-500/50 bg-red-950/50 text-red-300 hover:bg-red-900/70"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDeleteRecord?.(record.id);
                      }}
                      title="ลบ Record"
                    >
                      DEL
                    </button>
                    <span className="sr-only">Open record {index + 1}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-fdc-border px-3 py-2">
          <button
            type="button"
            className={`w-full min-h-[42px] border px-3 font-black uppercase tracking-widest transition-colors ${canCreate ? `${meta.tone} ${meta.border} ${meta.bg} hover:bg-fdc-panel/70` : 'cursor-not-allowed border-fdc-grid/40 bg-fdc-black/40 text-fdc-muted/50'}`}
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}
            disabled={!canCreate}
            onClick={() => canCreate && onCreateSheet?.(mode)}
          >
            {canCreate ? 'สร้าง Worksheet' : 'ยังไม่รองรับการสร้าง Worksheet'}
          </button>
        </div>
      </div>
  );
}

export function MetRecordSheetView({ record, recordSequence = null, onBack }) {
  const meta = modeMeta(recordMode(record));
  const title = record
    ? `${recordDisplayName(record, recordSequence)} — ${sourceLabel(record)}`
    : 'MET SHEET';

  return (
    <div className="flex h-full min-h-0 flex-col border border-fdc-border bg-fdc-black/80">
      <div className="flex shrink-0 items-center justify-between border-b border-fdc-border bg-fdc-dark/80 px-3 py-2">
        <div className="min-w-0">
          <div className={`truncate font-black uppercase tracking-widest ${meta.tone}`} style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}>
            {title}
          </div>
          <div className="font-numeric text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>
            SAVED MET WORKSHEET
          </div>
        </div>
        <button
          type="button"
          className="min-h-[34px] border border-fdc-yellow-border bg-fdc-yellow-accent px-3 font-black uppercase tracking-widest text-fdc-on-yellow hover:bg-fdc-yellow-accent-hover"
          style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}
          onClick={onBack}
        >
          กลับ
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden p-2">
        {record?.computeResult && record?.computeMeta ? (
          <DA4200Sheet
            computeResult={record.computeResult}
            regCorr={record.computeMeta?.regCorr}
            metData={record.computeMeta?.metData}
            mode={record.computeMeta?.mode || record.mode}
            avgMvv={record.computeMeta?.avgMvv}
            targetAlt={record.computeMeta?.targetAlt}
            gunAlt={record.computeMeta?.gunAlt}
            computeMeta={record.computeMeta}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-fdc-muted">
            ไม่มีข้อมูล Sheet
          </div>
        )}
      </div>
    </div>
  );
}

export function MetRecordSheetModal({ record, recordSequence = null, open, onClose }) {
  const title = record
    ? recordDisplayName(record, recordSequence)
    : 'MET SHEET';

  return (
    <Modal
      open={open}
      variant="hud-center"
      panelClassName="w-[96vw] max-w-none h-[88vh] max-h-[88vh]"
      onClose={onClose}
      title={title}
    >
      <MetRecordSheetView record={record} recordSequence={recordSequence} onBack={onClose} />
    </Modal>
  );
}
