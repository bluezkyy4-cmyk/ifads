import React, { useId, useRef, useState } from 'react';
import { BookOpen, CalendarDays, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import Modal from '../common/Modal';
import DtgText from '../common/DtgText';
import './FiringPlanDemoPanel.css';

// Teaching examples only. This component intentionally has no operational data inputs.
const EXAMPLE_ROWS = [
  { id: 'example-1', name: 'ตัวอย่างการเรียน 1', creator: 'ผู้สอนตัวอย่าง', day: '2026-10-27', time: '10:00', startSign: '+', startMinutes: 0, endSign: '+', endMinutes: 12, durationMinutes: 12 },
  { id: 'example-2', name: 'ตัวอย่างการเรียน 2', creator: 'ผู้สอนตัวอย่าง', day: '2026-10-27', time: '10:00', startSign: '+', startMinutes: 0, endSign: '+', endMinutes: 12, durationMinutes: 12 },
];

const DEMO_ACTIVITIES = [
  { id: 'reading', name: 'อ่านบทเรียน' },
  { id: 'discussion', name: 'อภิปราย' },
  { id: 'recap', name: 'สรุปบทเรียน' },
];

const MAX_DURATION_MINUTES = 1440;

function emptyFields(name = '') {
  return { name, day: '', time: '', startSign: '+', startMinutes: '', endSign: '+', endMinutes: '', activities: [] };
}

function parseMinuteOffset(sign, value) {
  if (!['+', '-'].includes(sign) || !/^\d+$/.test(String(value))) return null;
  const minutes = Number(value);
  return Number.isSafeInteger(minutes) ? (sign === '-' ? -minutes : minutes) : null;
}

function getTimeWindow(fields) {
  const startOffset = parseMinuteOffset(fields.startSign, fields.startMinutes);
  const endOffset = parseMinuteOffset(fields.endSign, fields.endMinutes);
  const startInvalid = fields.startMinutes !== '' && startOffset === null;
  const endInvalid = fields.endMinutes !== '' && endOffset === null;
  const result = { startOffset, endOffset, startInvalid, endInvalid, durationMinutes: null, error: '' };
  if (startInvalid || endInvalid) return { ...result, error: 'กรอก Start และ End เป็นจำนวนเต็มตั้งแต่ 0 แล้วเลือกเครื่องหมาย + หรือ −' };
  if (startOffset === null || endOffset === null) return result;
  const durationMinutes = endOffset - startOffset;
  if (durationMinutes <= 0) return { ...result, error: 'End ต้องอยู่หลัง Start' };
  if (!Number.isSafeInteger(durationMinutes) || durationMinutes > MAX_DURATION_MINUTES) {
    return { ...result, error: `ห้วงเวลาต้องไม่เกิน ${MAX_DURATION_MINUTES} นาที` };
  }
  return { ...result, durationMinutes };
}

function recordFields(record) {
  return {
    name: record?.name || '',
    day: record?.day || '',
    time: record?.time || '',
    startSign: record?.startSign || '+',
    startMinutes: String(record?.startMinutes ?? (record?.durationMinutes != null ? 0 : '')),
    endSign: record?.endSign || '+',
    endMinutes: String(record?.endMinutes ?? record?.durationMinutes ?? ''),
    activities: record?.activities || [],
  };
}

function clockMinute(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function clockLabel(time, offsetMinutes) {
  const baseMinute = clockMinute(time);
  if (baseMinute === null || !Number.isSafeInteger(offsetMinutes)) return '';
  const minuteOfDay = ((baseMinute + offsetMinutes % 1440) % 1440 + 1440) % 1440;
  return `${String(Math.floor(minuteOfDay / 60)).padStart(2, '0')}${String(minuteOfDay % 60).padStart(2, '0')}`;
}

function layoutActivityCards(activities, subdivisionCount, rulerMinWidth) {
  const lanes = [];
  const gapInTicks = 160 / (rulerMinWidth / subdivisionCount);
  const cards = activities
    .filter((activity) => activity.tickIndex >= 0 && activity.tickIndex <= subdivisionCount)
    .sort((a, b) => a.tickIndex - b.tickIndex)
    .map((activity) => {
      let lane = lanes.findIndex((lastTick) => activity.tickIndex - lastTick >= gapInTicks);
      if (lane === -1) lane = lanes.length;
      lanes[lane] = activity.tickIndex;
      return { ...activity, lane };
    });
  return { cards, laneCount: lanes.length };
}

function ActivityCard({ activity, onRemove, style }) {
  return (
    <article className="fp-demo-activity-card" style={style} aria-label={`กิจกรรม ${activity.name} ขีดที่ ${activity.tickIndex + 1}`}>
      <div className="fp-demo-activity-card-header">
        <h4>{activity.name}</h4>
        <button type="button" onClick={() => onRemove(activity.id)} aria-label={`ลบกิจกรรม ${activity.name}`} title="ลบกิจกรรม"><Trash2 size={14} aria-hidden="true" /></button>
      </div>
      {activity.note && <p title={activity.note}>{activity.note}</p>}
    </article>
  );
}

function ExampleTimeline({ durationMinutes, time, startOffset, activities = [], onOpenList, onRemoveActivity, openListLabel = 'เพิ่มกิจกรรม' }) {
  if (!durationMinutes || clockMinute(time) === null || !Number.isSafeInteger(startOffset)) return null;

  const subdivisionCount = durationMinutes * 3;
  const rulerMinWidth = Math.max(200, durationMinutes * 100);
  const { cards, laneCount } = layoutActivityCards(activities, subdivisionCount, rulerMinWidth);
  const outsideActivities = activities.filter((activity) => activity.tickIndex > subdivisionCount);
  // Reduce the offset before adding elapsed minutes so large valid inputs stay exact.
  const startMinute = startOffset % 1440;
  const ticks = Array.from({ length: subdivisionCount + 1 }, (_, index) => ({
    index,
    position: `${index / subdivisionCount * 100}%`,
    label: index % 3 === 0 ? clockLabel(time, startMinute + index / 3) : null,
  }));
  return (
    <section className="fp-demo-timeline" aria-label={`ตารางก้างปลาสมมติ ${clockLabel(time, startMinute)} ถึง ${clockLabel(time, startMinute + durationMinutes)} รวม ${durationMinutes} นาที ขีดหลักทุก 1 นาที มีขีดย่อย 2 ขีดระหว่างขีดหลัก`}>
      <div className="fp-demo-section-heading">
        <h3>ตารางก้างปลาสมมติ</h3>
      </div>
      <div className="fp-demo-ruler-scroll" tabIndex={0} aria-label="สเกลเวลาตัวอย่าง เลื่อนแนวนอนเพื่อดูทั้งหมด">
        <div className="fp-demo-ruler" style={{ '--fp-demo-ruler-min-width': `${rulerMinWidth}px`, height: `${Math.max(140, 112 + laneCount * 128)}px` }}>
          <div className="fp-demo-ruler-line" aria-hidden="true" />
          {ticks.map((tick) => (
            <div
              key={tick.index}
              className={`fp-demo-tick ${tick.label ? 'is-major' : ''}`}
              style={{ '--fp-demo-tick-position': tick.position }}
            >
              <span className="fp-demo-tick-mark" aria-hidden="true" />
              <span className="fp-demo-tick-label" aria-hidden={!tick.label || undefined}>{tick.label || '\u00a0'}</span>
              <button type="button" className="fp-demo-icon-button fp-demo-timeline-add" onClick={() => onOpenList(tick.index)} aria-haspopup="dialog" aria-label={tick.label ? `${openListLabel} เวลา ${tick.label}` : `${openListLabel} ขีดที่ ${tick.index + 1}`} title={openListLabel}>
                <Plus size={7} aria-hidden="true" />
              </button>
            </div>
          ))}
          {cards.map((activity) => (
            <ActivityCard key={activity.id} activity={activity} onRemove={onRemoveActivity} style={{ left: `${activity.tickIndex / subdivisionCount * 100}%`, top: `${112 + activity.lane * 128}px` }} />
          ))}
        </div>
      </div>
      {outsideActivities.length > 0 && (
        <div className="fp-demo-outside-activities">
          <p>กิจกรรมที่อยู่นอกช่วงสเกลปัจจุบัน</p>
          <div>{outsideActivities.map((activity) => <ActivityCard key={activity.id} activity={activity} onRemove={onRemoveActivity} />)}</div>
        </div>
      )}
    </section>
  );
}

export default function FiringPlanDemoPanel({ creatorName = 'ผู้สอนตัวอย่าง', onOpenReadOnlyTargetList }) {
  const [records, setRecords] = useState(EXAMPLE_ROWS);
  const [dialog, setDialog] = useState(null);
  const [pickerTick, setPickerTick] = useState(null);
  const [activityNotes, setActivityNotes] = useState({});
  const [draft, setDraft] = useState(() => emptyFields());
  const [announcement, setAnnouncement] = useState('');
  const [datePickerFallback, setDatePickerFallback] = useState(false);
  const dateInputRef = useRef(null);
  const dateButtonRef = useRef(null);
  const nextExampleId = useRef(3);
  const nextActivityId = useRef(1);
  const formId = useId();
  const selectedRecord = records.find((record) => record.id === dialog?.id);
  const editing = dialog?.mode === 'create' || dialog?.mode === 'edit';
  const originalDraft = dialog?.mode === 'edit'
    ? recordFields(selectedRecord)
    : emptyFields(`ตัวอย่างการเรียน ${nextExampleId.current}`);
  const fields = editing ? draft : recordFields(selectedRecord);
  const showDateButton = !fields.day && !datePickerFallback;
  const timeWindow = getTimeWindow(fields);
  const { durationMinutes } = timeWindow;
  const dirty = editing && JSON.stringify(draft) !== JSON.stringify(originalDraft);

  const closeActivityPicker = () => {
    setPickerTick(null);
    setActivityNotes({});
  };

  const closeDialog = () => {
    if (dirty && !window.confirm('ปิดหน้าต่างและทิ้งการแก้ไขข้อมูลตัวอย่าง?')) return;
    closeActivityPicker();
    setDialog(null);
  };

  const openCreate = () => {
    setDatePickerFallback(false);
    setDraft(emptyFields(`ตัวอย่างการเรียน ${nextExampleId.current}`));
    setDialog({ mode: 'create' });
  };

  const openEdit = () => {
    if (!selectedRecord) return;
    setDatePickerFallback(false);
    setDraft(recordFields(selectedRecord));
    setDialog({ mode: 'edit', id: selectedRecord.id });
  };

  const openDatePicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // Fall back to the visible native input when a browser cannot open its picker.
      }
    }
    setDatePickerFallback(true);
    input.focus();
  };

  const saveMetadata = (event) => {
    event.preventDefault();
    const name = draft.name.trim();
    if (!editing || !name || !draft.day || !draft.time || !durationMinutes) return;
    const metadata = {
      name, day: draft.day, time: draft.time,
      startSign: draft.startSign, startMinutes: Number(draft.startMinutes),
      endSign: draft.endSign, endMinutes: Number(draft.endMinutes), durationMinutes,
      activities: draft.activities,
    };
    if (dialog.mode === 'edit') {
      setRecords((current) => current.map((record) => record.id === dialog.id ? { ...record, ...metadata } : record));
      setAnnouncement(`แก้ไขข้อมูลตัวอย่าง ${name} แล้ว`);
      setDialog({ mode: 'view', id: dialog.id });
    } else {
      const id = `example-${nextExampleId.current++}`;
      setRecords((current) => [...current, { id, ...metadata, creator: creatorName || 'ผู้สอนตัวอย่าง' }]);
      setAnnouncement(`เพิ่มตัวอย่าง ${name} แล้ว`);
      setDialog({ mode: 'view', id });
    }
  };

  const deleteExample = (record) => {
    if (!window.confirm(`ลบตัวอย่าง “${record.name}”?`)) return;
    setRecords((current) => current.filter((item) => item.id !== record.id));
    setAnnouncement(`ลบตัวอย่าง ${record.name} แล้ว`);
  };

  const updateActivities = (update) => {
    if (editing) {
      setDraft((current) => ({ ...current, activities: update(current.activities) }));
    } else if (selectedRecord) {
      setRecords((current) => current.map((record) => record.id === selectedRecord.id ? { ...record, activities: update(record.activities || []) } : record));
    }
  };

  const addActivity = (template) => {
    if (!Number.isInteger(pickerTick) || !durationMinutes || pickerTick < 0 || pickerTick > durationMinutes * 3) return;
    const activity = { id: `activity-${nextActivityId.current++}`, name: template.name, note: (activityNotes[template.id] || '').trim(), tickIndex: pickerTick };
    updateActivities((current) => [...current, activity]);
    setAnnouncement(`เพิ่มกิจกรรม ${template.name} ที่ขีด ${pickerTick + 1} แล้ว`);
    closeActivityPicker();
  };

  const removeActivity = (id) => {
    updateActivities((current) => current.filter((activity) => activity.id !== id));
    setAnnouncement('ลบกิจกรรมแล้ว');
  };

  return (
    <>
      <section className="hub-panel fp-demo-panel" aria-labelledby={`${formId}-panel-title`}>
        <div className="hub-panel-corners" aria-hidden="true" />
        <div className="hub-panel-corners-br" aria-hidden="true" />
        <header className="hub-panel-header fp-demo-panel-header">
          <div className="hub-panel-title"><BookOpen size={14} strokeWidth={1.8} aria-hidden="true" /><h2 id={`${formId}-panel-title`}>Firing Plan</h2></div>
          <span className="fp-demo-badge" title="ตัวอย่างสำหรับการสอน">ตัวอย่าง</span>
        </header>
        <div className="fp-demo-records">
          {records.length ? (
            <ol aria-label="รายการตัวอย่าง">
              {records.map((record, index) => (
                <li key={record.id} className="fp-demo-record">
                  <div className="fp-demo-record-top">
                    <span className="fp-demo-record-number">{index + 1}.</span>
                    <h3>{record.name}</h3>
                    <div className="fp-demo-record-actions">
                      <button type="button" className="fp-demo-icon-button" onClick={() => setDialog({ mode: 'view', id: record.id })} aria-label={`ดูรายละเอียด ${record.name}`} title={`ดูรายละเอียด ${record.name}`}>
                        <Info size={18} aria-hidden="true" />
                      </button>
                      <button type="button" className="fp-demo-icon-button is-danger" onClick={() => deleteExample(record)} aria-label={`ลบตัวอย่าง ${record.name}`} title={`ลบตัวอย่าง ${record.name}`}>
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="fp-demo-record-meta"><span>วัน / เวลา <DtgText value={record.day && record.time ? `${record.day}T${record.time}:00` : ''} /></span><span>เป็นเวลา {record.durationMinutes} นาที</span></div>
                  <p className="fp-demo-record-creator">โดย <strong>{record.creator}</strong></p>
                </li>
              ))}
            </ol>
          ) : <p className="fp-demo-empty">ยังไม่มีตัวอย่าง กดปุ่มด้านล่างเพื่อเพิ่ม</p>}
        </div>
        <footer className="fp-demo-panel-footer">
          <button type="button" className="fp-demo-primary" onClick={openCreate}><Plus size={18} aria-hidden="true" />เพิ่มแผนการยิง (ตัวอย่าง)</button>
        </footer>
        <span className="sr-only" role="status">{announcement}</span>
      </section>

      <Modal
        open={Boolean(dialog)}
        onClose={closeDialog}
        accessible
        title="Firing Plan"
        panelClassName="fp-demo-modal"
        bodyClassName="fp-demo-modal-body"
      >
        {dialog && (
          <form id={formId} className="fp-demo-form" onSubmit={saveMetadata}>
            <div className="fp-demo-content">
              <div className="fp-demo-fields-scroll" role="region" aria-label="Set Up D Day T Time และห้วงเวลา เลื่อนแนวนอนบนจอแคบ" tabIndex={0}>
                <div className="fp-demo-input-grid">
                  <label htmlFor={`${formId}-name`}>Firing Plan<input id={`${formId}-name`} data-modal-autofocus value={fields.name} readOnly={!editing} maxLength={100} required onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} autoComplete="off" /></label>
                  <div className="fp-demo-date-field">
                    <label htmlFor={`${formId}-${showDateButton ? 'choose-day' : 'day'}`}>D Day</label>
                    <div className="fp-demo-date-control">
                      <input
                        ref={dateInputRef}
                        id={`${formId}-day`}
                        type="date"
                        value={fields.day}
                        readOnly={!editing}
                        min="0001-01-01"
                        max="9999-12-31"
                        required
                        className={showDateButton ? 'is-awaiting-date' : undefined}
                        tabIndex={showDateButton ? -1 : undefined}
                        aria-hidden={showDateButton || undefined}
                        aria-label="D Day"
                        onChange={(event) => {
                          const day = event.target.value;
                          setDraft((current) => ({ ...current, day }));
                          if (!day && !datePickerFallback) requestAnimationFrame(() => dateButtonRef.current?.focus());
                        }}
                      />
                      {showDateButton && (
                        <button ref={dateButtonRef} id={`${formId}-choose-day`} type="button" className="fp-demo-date-button" onClick={openDatePicker} disabled={!editing} aria-haspopup="dialog">
                          <CalendarDays size={18} aria-hidden="true" />เลือกวันที่
                        </button>
                      )}
                    </div>
                  </div>
                  <label htmlFor={`${formId}-time`}>T Time<input id={`${formId}-time`} type="time" value={fields.time} readOnly={!editing} step={60} required onChange={(event) => setDraft((current) => ({ ...current, time: event.target.value }))} /></label>
                  {['start', 'end'].map((boundary) => {
                    const label = boundary === 'start' ? 'Start' : 'End';
                    return (
                      <div className="fp-demo-offset-field" key={boundary}>
                        <label htmlFor={`${formId}-${boundary}`}>{label} (Min)</label>
                        <div className="fp-demo-offset-controls">
                          <button
                            type="button"
                            className="fp-demo-offset-sign"
                            aria-label={`${label} เครื่องหมาย ${fields[`${boundary}Sign`] === '-' ? 'ลบ' : 'บวก'} กดเพื่อสลับ`}
                            title={`สลับเป็น ${fields[`${boundary}Sign`] === '-' ? '+' : '−'}`}
                            disabled={!editing}
                            onClick={() => setDraft((current) => ({ ...current, [`${boundary}Sign`]: current[`${boundary}Sign`] === '-' ? '+' : '-' }))}
                          >
                            {fields[`${boundary}Sign`] === '-' ? '−' : '+'}
                          </button>
                          <input
                            id={`${formId}-${boundary}`}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]+"
                            required
                            value={fields[`${boundary}Minutes`]}
                            readOnly={!editing}
                            placeholder="นาที"
                            aria-invalid={timeWindow[`${boundary}Invalid`] || undefined}
                            aria-describedby={timeWindow.error ? `${formId}-window-hint` : undefined}
                            onChange={(event) => setDraft((current) => ({ ...current, [`${boundary}Minutes`]: event.target.value }))}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="fp-demo-duration-field">
                    <label htmlFor={`${formId}-duration`}>Duration (Min)</label>
                    <output id={`${formId}-duration`} aria-live="polite" aria-atomic="true">{durationMinutes ?? '—'}</output>
                  </div>
                </div>
              </div>
              {timeWindow.error && <p id={`${formId}-window-hint`} className="fp-demo-field-hint is-error">{timeWindow.error}</p>}
              <ExampleTimeline
                durationMinutes={durationMinutes}
                time={fields.time}
                startOffset={timeWindow.startOffset}
                activities={fields.activities}
                onOpenList={onOpenReadOnlyTargetList ? () => onOpenReadOnlyTargetList() : setPickerTick}
                openListLabel={onOpenReadOnlyTargetList ? 'เปิด TGT LIST' : 'เพิ่มกิจกรรม'}
                onRemoveActivity={removeActivity}
              />
            </div>
            <footer className="fp-demo-modal-footer">
              {editing ? <>
                <button type="button" className="fp-demo-secondary" onClick={closeDialog}>ยกเลิก</button>
                <button type="submit" className="fp-demo-primary" disabled={!draft.name.trim() || !draft.day || !draft.time || !durationMinutes}>{dialog.mode === 'create' ? 'เพิ่ม' : 'บันทึก'}</button>
              </> : <>
                <button type="button" className="fp-demo-secondary" onClick={closeDialog}>ปิด</button>
                <button type="button" className="fp-demo-primary" onClick={openEdit}><Pencil size={16} aria-hidden="true" />แก้ไข</button>
              </>}
            </footer>
          </form>
        )}
      </Modal>
      <Modal open={Boolean(dialog) && pickerTick !== null} onClose={closeActivityPicker} accessible title="กิจกรรมตัวอย่าง" panelClassName="fp-demo-list-modal">
        <div className="fp-demo-list-content">
          <p className="fp-demo-list-caption">วางกิจกรรมที่ขีด {pickerTick === null ? '—' : pickerTick + 1}</p>
          <ul className="fp-demo-activity-options" aria-label="กิจกรรมตัวอย่าง">
            {DEMO_ACTIVITIES.map((activity) => (
              <li key={activity.id}>
                <h3>{activity.name}</h3>
                <label htmlFor={`${formId}-note-${activity.id}`}>หมายเหตุ</label>
                <input
                  id={`${formId}-note-${activity.id}`}
                  className="fp-demo-note-input"
                  type="text"
                  autoComplete="off"
                  maxLength={120}
                  aria-label={`หมายเหตุ ${activity.name}`}
                  placeholder="เพิ่มหมายเหตุ"
                  value={activityNotes[activity.id] ?? ''}
                  onChange={(event) => setActivityNotes((current) => ({ ...current, [activity.id]: event.target.value }))}
                />
                <button type="button" className="fp-demo-primary" onClick={() => addActivity(activity)} aria-label={`เพิ่มกิจกรรม ${activity.name}`}>เพิ่ม</button>
              </li>
            ))}
          </ul>
        </div>
        <footer className="fp-demo-modal-footer">
          <button type="button" className="fp-demo-secondary" onClick={closeActivityPicker}>ปิด</button>
        </footer>
      </Modal>
    </>
  );
}
