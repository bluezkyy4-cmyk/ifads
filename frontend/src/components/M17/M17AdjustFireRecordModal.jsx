import React, { useState } from 'react';
import { Check, ClipboardList, Edit3, Plus, Trash2, X } from 'lucide-react';
import M17AdjustFiringPanel from './M17AdjustFiringPanel';
import { formatCircledNumber } from '../../utils/military';

function parseDirectionCorrection(value) {
  const raw = String(value || '').trim();
  if (!raw) return { side: '', value: '' };
  if (raw === 'ไม่แก้') return { side: 'ไม่แก้', value: '' };
  const match = raw.match(/^(ซ้าย|ขวา)\s*(-?\d+(?:\.\d+)?)?/);
  return {
    side: match?.[1] || '',
    value: match?.[2] || '',
  };
}

function composeDirectionCorrection(side, value) {
  if (side === 'ไม่แก้') return 'ไม่แก้';
  if (!side) return '';
  const numericValue = String(value ?? '').trim();
  return numericValue ? `${side} ${numericValue}` : side;
}

function displayValue(value) {
  if (value == null || value === '') return '—';
  return value;
}

function displayEvidenceValue(value) {
  const display = displayValue(value);
  return display === '—' ? '' : String(display);
}

function formatM17Mils(value) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  return String(((Math.round(Number(value)) % 6400) + 6400) % 6400).padStart(4, '0');
}

function formatM17Meters(value) {
  if (value == null || value === '') return '—';
  if (!Number.isFinite(Number(value))) return value;
  return `${Math.round(Number(value))} m`;
}

function sourceLabel() {
  return '';
}

function cleanRecordLabel(value) {
  return String(value ?? '')
    .replace(/^นัด\s*/i, '')
    .trim();
}

function formatM17RoundMark(value) {
  const clean = cleanRecordLabel(value);
  const parsed = Number(clean);
  if (Number.isFinite(parsed) && parsed > 0) return formatCircledNumber(parsed);
  return clean || '—';
}

function M17RoundFireTypeCell({ label, fireType, editable = true, disabled = false, onToggle }) {
  const isFireForEffect = fireType === 'ยิงหาผล';
  const isEndOfMission = fireType === 'จบภารกิจ';
  return (
    <div className={`m17-record-round-fire-cell ${isEndOfMission ? 'is-eom' : ''}`}>
      <strong className="m17-record-round-mark font-numeric">
        {isEndOfMission ? 'จภ.' : formatM17RoundMark(label)}
      </strong>
      <button
        type="button"
        className={`m17-record-fire-effect-toggle ${isFireForEffect ? 'is-active' : ''}`}
        onClick={() => onToggle?.(isFireForEffect ? 'ปรับการยิง' : 'ยิงหาผล')}
        disabled={!editable || disabled || isEndOfMission}
        aria-pressed={isFireForEffect}
        title={isFireForEffect ? 'ยกเลิกยิงหาผล' : 'ตั้งเป็นยิงหาผล'}
      >
        ยิงหาผล
      </button>
    </div>
  );
}

function panelOneSavedRecordKey(item) {
  const roundId = item?.round?.id;
  if (roundId != null) return `round:${roundId}`;
  const label = cleanRecordLabel(
    item?.draft?.roundsToFire
      || item?.round?.ammo?.roundLabel
      || item?.round?.corrections?.roundLabel
      || item?.round?.roundSeq
  );
  return label ? `label:${label}` : '';
}

function panelOneDraftRecordKey(row) {
  if (row?.id) return `draft:${row.id}`;
  const label = cleanRecordLabel(row?.roundsToFire);
  return label ? `label:${label}` : '';
}

function projectionRecordKey(row) {
  if (row?.roundId != null) return `round:${row.roundId}`;
  if (row?.id) return `draft:${row.id}`;
  const label = cleanRecordLabel(row?.label);
  return label ? `label:${label}` : '';
}

function ToggleWordButton({ value, fallback, options, disabled, displayMode = false, onChange, ariaLabel }) {
  const normalizedValue = options.includes(value) ? value : '';
  const displayLabel = normalizedValue || (displayMode ? '—' : fallback);
  const nextValue = normalizedValue === options[0] ? options[1] : options[0];
  return (
    <button
      type="button"
      className={`m17-record-word-toggle ${normalizedValue ? 'is-set' : 'is-empty'} ${displayMode ? 'is-display-mode' : ''}`}
      onClick={() => onChange(nextValue)}
      disabled={disabled || displayMode}
      aria-label={ariaLabel}
      aria-pressed={Boolean(normalizedValue)}
    >
      {displayLabel}
    </button>
  );
}

function FloatingCorrectionValue({ value, hasSide }) {
  const raw = String(value ?? '').trim();
  return (
    <span className={`m17-record-floating-value ${hasSide ? 'is-set' : 'is-empty'}`}>
      {hasSide ? (raw || '0') : '—'}
    </span>
  );
}

function VerticalComparison({ firingSolution, verticalMode }) {
  const elevationDisplay = displayValue(firingSolution?.elevationDisplay);
  const qeDisplay = displayValue(firingSolution?.qeDisplay);
  const modeClass = verticalMode === 'qe' ? 'is-qe-selected' : 'is-elevation-selected';
  return (
    <span className={`m17-record-vertical-comparison ${modeClass}`}>
      <b className="m17-record-vertical-elevation">{elevationDisplay}</b>
      <span className="m17-record-vertical-qe-wrap">
        (
        <b className="m17-record-vertical-qe">{qeDisplay}</b>
        )
      </span>
    </span>
  );
}

function DirectionCorrectionCell({ row, disabled, displayMode = false, onChange }) {
  const direction = parseDirectionCorrection(row?.correctionDeflection);
  const side = direction.side === 'ซ้าย' || direction.side === 'ขวา' ? direction.side : '';
  return (
    <div className={`m17-record-cell-editor m17-record-toggle-editor ${displayMode ? 'is-display-mode' : ''}`}>
      <ToggleWordButton
        value={side}
        fallback="ซ้าย"
        options={['ซ้าย', 'ขวา']}
        disabled={disabled}
        displayMode={displayMode}
        ariaLabel="สลับแก้ทิศซ้ายหรือขวา"
        onChange={(nextSide) => onChange({
          correctionDeflection: composeDirectionCorrection(nextSide, direction.value),
        })}
      />
      {displayMode ? (
        <FloatingCorrectionValue value={direction.value} hasSide={Boolean(side)} />
      ) : (
        <input
          aria-label="ค่าแก้ทิศเมตร"
          className="input-field text-xs font-numeric"
          type="number"
          value={direction.value}
          disabled={disabled || !side}
          onChange={(event) => onChange({
            correctionDeflection: composeDirectionCorrection(side, event.target.value),
          })}
        />
      )}
    </div>
  );
}

function RangeCorrectionCell({ row, disabled, displayMode = false, onChange }) {
  const side = row?.correctionRangeSide === 'เพิ่ม' || row?.correctionRangeSide === 'ลด'
    ? row.correctionRangeSide
    : '';
  return (
    <div className={`m17-record-cell-editor m17-record-toggle-editor ${displayMode ? 'is-display-mode' : ''}`}>
      <ToggleWordButton
        value={side}
        fallback="เพิ่ม"
        options={['เพิ่ม', 'ลด']}
        disabled={disabled}
        displayMode={displayMode}
        ariaLabel="สลับแก้ระยะเพิ่มหรือลด"
        onChange={(nextSide) => onChange({
          correctionRangeSide: nextSide,
          correctionRangeValue: row?.correctionRangeValue ?? '',
        })}
      />
      {displayMode ? (
        <FloatingCorrectionValue value={row?.correctionRangeValue} hasSide={Boolean(side)} />
      ) : (
        <input
          aria-label="ค่าแก้ระยะเมตร"
          className="input-field text-xs font-numeric"
          type="number"
          value={row?.correctionRangeValue ?? ''}
          disabled={disabled || !side}
          onChange={(event) => onChange({ correctionRangeValue: event.target.value })}
        />
      )}
    </div>
  );
}

function SavedCorrectionRow({
  item,
  recordKey,
  highlighted,
  editable,
  busy,
  onHoverRecord,
  onLeaveRecord,
  onEdit,
  onCancel,
  onChange,
  onSave,
  onDelete,
}) {
  const { round, draft } = item;
  const label = draft?.roundsToFire || round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq || '—';
  return (
    <tr
      className={`m17-record-table-row is-linked ${editable ? 'is-editing' : ''} ${highlighted ? 'is-record-highlighted' : ''}`}
      onMouseEnter={() => onHoverRecord?.(recordKey)}
      onMouseLeave={() => onLeaveRecord?.(recordKey)}
    >
      <td className="m17-record-source-cell">
        <M17RoundFireTypeCell
          label={label}
          fireType={draft?.fireType}
          editable={editable}
          disabled={busy}
          onToggle={(fireType) => onChange(round, { fireType })}
        />
      </td>
      <td>
        <DirectionCorrectionCell row={draft} disabled={!editable || busy} displayMode={!editable} onChange={(patch) => onChange(round, patch)} />
      </td>
      <td>
        <RangeCorrectionCell row={draft} disabled={!editable || busy} displayMode={!editable} onChange={(patch) => onChange(round, patch)} />
      </td>
      <td>
        <div className="m17-record-actions is-three">
          <button
            type="button"
            title={editable ? 'SAVE' : 'แก้ไข'}
            aria-label={editable ? 'SAVE' : 'แก้ไข'}
            onClick={() => (editable ? onSave(round) : onEdit(round))}
            disabled={busy}
          >
            {editable ? <Check size={13} /> : <Edit3 size={13} />}
            <span>{editable ? 'SAVE' : 'แก้ไข'}</span>
          </button>
          {editable ? (
            <button
              type="button"
              title="CANCEL"
              aria-label="CANCEL"
              onClick={() => onCancel(round)}
              disabled={busy}
            >
              <X size={13} />
              <span>CANCEL</span>
            </button>
          ) : (
            <button
              type="button"
              className="is-placeholder"
              aria-hidden="true"
              tabIndex={-1}
              disabled
            >
              <X size={13} />
              <span>CANCEL</span>
            </button>
          )}
          <button
            type="button"
            className="is-danger"
            title="DELETE"
            aria-label="DELETE"
            onClick={() => onDelete(round)}
            disabled={busy}
          >
            <Trash2 size={13} />
            <span>DEL</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

function DraftCorrectionRow({
  row,
  recordKey,
  highlighted,
  busy,
  onHoverRecord,
  onLeaveRecord,
  onChange,
  onSave,
  onDelete,
}) {
  return (
    <tr
      className={`m17-record-table-row ${highlighted ? 'is-record-highlighted' : ''}`}
      onMouseEnter={() => onHoverRecord?.(recordKey)}
      onMouseLeave={() => onLeaveRecord?.(recordKey)}
    >
      <td className="m17-record-source-cell">
        <M17RoundFireTypeCell
          label={row.roundsToFire}
          fireType={row.fireType}
          editable
          disabled={busy}
          onToggle={(fireType) => onChange(row.id, { fireType })}
        />
      </td>
      <td>
        <DirectionCorrectionCell row={row} disabled={busy} onChange={(patch) => onChange(row.id, patch)} />
      </td>
      <td>
        <RangeCorrectionCell row={row} disabled={busy} onChange={(patch) => onChange(row.id, patch)} />
      </td>
      <td>
        <div className="m17-record-actions is-three">
          <button
            type="button"
            title="SAVE"
            aria-label="SAVE"
            onClick={() => onSave(row)}
            disabled={busy}
          >
            <Check size={13} />
            <span>SAVE</span>
          </button>
          <button
            type="button"
            className="is-placeholder"
            aria-hidden="true"
            tabIndex={-1}
            disabled
          >
            <X size={13} />
            <span>CANCEL</span>
          </button>
          <button
            type="button"
            className="is-danger"
            title="DELETE"
            aria-label="DELETE"
            onClick={() => onDelete(row.id)}
            disabled={busy}
          >
            <Trash2 size={13} />
            <span>DEL</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

function SolutionRow({ row, recordKey, highlighted, verticalMode, onHoverRecord, onLeaveRecord }) {
  const warnings = Array.isArray(row.warnings) ? row.warnings : [];
  const statusLabel = sourceLabel(row.source);
  const gtlCorrection = row.correction?.gtl || {};
  const directionFactor = gtlCorrection.directionFactor || {};
  return (
    <tr
      className={`m17-record-table-row m17-solution-row ${highlighted ? 'is-record-highlighted' : ''}`}
      title={warnings.length > 0 ? warnings.join(' | ') : undefined}
      onMouseEnter={() => onHoverRecord?.(recordKey)}
      onMouseLeave={() => onLeaveRecord?.(recordKey)}
    >
      <td className="m17-record-source-cell">
        <strong className="m17-record-round-mark font-numeric">{formatM17RoundMark(row.label)}</strong>
        {statusLabel ? (
          <span>{statusLabel}</span>
        ) : (
          <span className="is-empty-status" aria-hidden="true">
            {'\u00a0'}
          </span>
        )}
      </td>
      <td><span className="m17-record-cell-value">{gtlCorrection.direction?.display || '—'}</span></td>
      <td><span className="m17-record-cell-value">{directionFactor.display || '—'}</span></td>
      <td className="m17-record-evidence-cell m17-record-df-cell">
        <span className="m17-record-cell-value">{displayValue(row.firingSolution?.deflectionDisplay)}</span>
      </td>
      <td><span className="m17-record-cell-value">{gtlCorrection.range?.display || '—'}</span></td>
      <td><span className="m17-record-cell-value">{displayValue(row.firingSolution?.chartRangeDisplay)}</span></td>
      <td className="m17-record-evidence-cell m17-record-qe-cell">
        <VerticalComparison firingSolution={row.firingSolution} verticalMode={verticalMode} />
      </td>
    </tr>
  );
}

function buildFiringSheetEvidencePayload(mission, tableRows, verticalMode = 'elevation') {
  const selectedVerticalMode = verticalMode === 'qe' ? 'qe' : 'elevation';
  const rows = (Array.isArray(tableRows) ? tableRows : []).map((row, index) => ({
    id: row.id || row.roundId || `m17-row-${index + 1}`,
    label: row.label || `นัด ${index + 1}`,
    source: row.source || '',
    deflectionDisplay: displayValue(row.firingSolution?.deflectionDisplay),
    elevationDisplay: displayEvidenceValue(row.firingSolution?.elevationDisplay),
    qeDisplay: displayValue(row.firingSolution?.qeDisplay),
    selectedVerticalMode,
    selectedVerticalDisplay: selectedVerticalMode === 'qe'
      ? displayEvidenceValue(row.firingSolution?.qeDisplay)
      : displayEvidenceValue(row.firingSolution?.elevationDisplay),
    fireType: row.fireType || '',
    ammoCount: row.ammo?.count ?? row.shotsCount ?? null,
    ammoShell: row.ammo?.shell || '',
    ammoFuze: row.ammo?.fuze || '',
    roundLabel: cleanRecordLabel(row.label) || '',
  }));
  return {
    kind: 'm17-panel-3',
    missionId: mission?.id || null,
    selectedVerticalMode,
    rows,
  };
}

export default function M17AdjustFireRecordModal({
  mission,
  projection,
  loading,
  error,
  savedRows,
  draftRows,
  editingSavedRoundId,
  savingRowId,
  onEditSavedRound,
  onCancelSavedRound,
  onChangeSavedRoundDraft,
  onSaveSavedRound,
  onDeleteSavedRound,
  onAddDraftRow,
  onChangeDraftRow,
  onSaveDraftRow,
  onDeleteDraftRow,
  onSaveEndOfMission,
  endOfMissionSaving = false,
  hasEndOfMission = false,
  onOpenFiringSheet,
}) {
  const [m17FrameMode, setM17FrameMode] = useState('otl');
  const [selectedVerticalMode, setSelectedVerticalMode] = useState('elevation');
  const [highlightedRecordKey, setHighlightedRecordKey] = useState('');
  const tableRows = Array.isArray(projection?.adjustmentTableRows) ? projection.adjustmentTableRows : [];
  const hasRows = (savedRows?.length || 0) + (draftRows?.length || 0) > 0;
  const initialEvidence = projection?.firingSolutionContext?.initialEvidence || {};
  const initialEvidenceWarnings = Array.isArray(initialEvidence.warnings) ? initialEvidence.warnings : [];
  const initialChartRangeLabel = initialEvidence.chartRangeDisplay == null || initialEvidence.chartRangeDisplay === '—'
    ? '—'
    : `${initialEvidence.chartRangeDisplay}m`;
  const initialEvidenceItems = [
    ['CHG', initialEvidence.chargeDisplay || '—'],
    ['CHT DF', initialEvidence.chartDeflectionDisplay || '—'],
    ['100/RG', initialEvidence.hundredOverChtRgDisplay || '—'],
    ['CHT RG', initialChartRangeLabel],
    ['ELEV', initialEvidence.elevationDisplay || '—'],
    ['SI', initialEvidence.siteDisplay || '—'],
    ['QE', initialEvidence.qeDisplay || '—'],
  ];
  const observerTarget = projection?.observerTarget || {};
  const activeM17FrameMode = m17FrameMode === 'gtl' ? 'gtl' : 'otl';
  const targetNumber = mission?.targetNumber || mission?.cff?.targetNumber || projection?.targetNumber || 'TGT NUMBER';
  const panelTwoHeaderLead = targetNumber;
  const panelTwoHeaderItems = activeM17FrameMode === 'gtl'
    ? [
        ['CHT DF', initialEvidence.chartDeflectionDisplay || '—'],
        ['CHT RG', initialChartRangeLabel],
      ]
    : [
        ['OT RG', formatM17Meters(observerTarget.distanceMeters)],
        ['OT DIR', formatM17Mils(observerTarget.directionMils)],
      ];
  const panelOneClassName = [
    'm17-record-panel',
    'm17-record-table-panel',
    'm17-record-has-footer',
    activeM17FrameMode === 'otl' ? 'm17-record-panel-glow-otl' : '',
  ].filter(Boolean).join(' ');
  const panelTwoClassName = [
    'm17-record-panel',
    'm17-record-board-panel',
    activeM17FrameMode === 'otl' ? 'm17-record-panel-glow-otl' : 'm17-record-panel-glow-gtl',
  ].filter(Boolean).join(' ');
  const panelThreeClassName = [
    'm17-record-panel',
    'm17-record-table-panel',
    'm17-record-solution-panel',
    activeM17FrameMode === 'gtl' ? 'm17-record-panel-glow-gtl' : '',
  ].filter(Boolean).join(' ');
  const handleHoverRecord = (recordKey) => {
    if (recordKey) setHighlightedRecordKey(recordKey);
  };
  const handleLeaveRecord = (recordKey) => {
    setHighlightedRecordKey((currentKey) => (currentKey === recordKey ? '' : currentKey));
  };

  return (
    <div className={`m17-record-modal m17-record-modal-${activeM17FrameMode}`}>
      <section className={panelOneClassName}>
        <header className="m17-record-header-strip m17-record-correction-header">
          <div>
            <strong>ผลการแก้</strong>
          </div>
          <button type="button" onClick={onAddDraftRow}>
            <Plus size={13} />
            <span>ADD</span>
          </button>
        </header>
        <div className="m17-record-panel-scroll">
          {!hasRows && (
            <div className="m17-record-empty">ยังไม่มีผลการแก้</div>
          )}
          {hasRows && (
            <table className="m17-record-numbered-table m17-record-correction-table" aria-label="M17 correction records">
              <colgroup>
                <col className="m17-col-source" />
                <col className="m17-col-correction" />
                <col className="m17-col-correction" />
                <col className="m17-col-actions" />
              </colgroup>
              <thead>
                <tr>
                  <th>นัด</th>
                  <th>แก้ทิศ</th>
                  <th>แก้ระยะ</th>
                  <th>จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {(savedRows || []).map((item) => {
                  const roundId = item.round?.id;
                  const recordKey = panelOneSavedRecordKey(item);
                  const editable = editingSavedRoundId === roundId;
                  const busy = savingRowId === roundId;
                  return (
                    <SavedCorrectionRow
                      key={roundId}
                      item={item}
                      recordKey={recordKey}
                      highlighted={Boolean(recordKey && highlightedRecordKey === recordKey)}
                      editable={editable}
                      busy={busy}
                      onHoverRecord={handleHoverRecord}
                      onLeaveRecord={handleLeaveRecord}
                      onEdit={onEditSavedRound}
                      onCancel={onCancelSavedRound}
                      onChange={onChangeSavedRoundDraft}
                      onSave={onSaveSavedRound}
                      onDelete={onDeleteSavedRound}
                    />
                  );
                })}
                {(draftRows || []).map((row) => {
                  const recordKey = panelOneDraftRecordKey(row);
                  return (
                    <DraftCorrectionRow
                      key={row.id}
                      row={row}
                      recordKey={recordKey}
                      highlighted={Boolean(recordKey && highlightedRecordKey === recordKey)}
                      busy={savingRowId === row.id}
                      onHoverRecord={handleHoverRecord}
                      onLeaveRecord={handleLeaveRecord}
                      onChange={onChangeDraftRow}
                      onSave={onSaveDraftRow}
                      onDelete={onDeleteDraftRow}
                    />
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <footer className="m17-record-panel-footer">
          <button
            type="button"
            className="m17-record-eom-btn"
            onClick={() => onSaveEndOfMission?.()}
            disabled={!onSaveEndOfMission || endOfMissionSaving || hasEndOfMission}
          >
            {endOfMissionSaving ? 'กำลังบันทึก...' : 'จบภารกิจ'}
          </button>
        </footer>
      </section>

      <section className={panelTwoClassName}>
        <header className="m17-record-header-strip m17-record-m17-header">
          <div className="m17-record-frame-header-strip" aria-label="M17 active frame header data">
            <strong className="m17-strip-lead">{panelTwoHeaderLead}</strong>
            <span className="m17-strip-metrics-center">
              <span className="m17-record-evidence-separator" aria-hidden="true">|</span>
              {panelTwoHeaderItems.map(([label, value], index) => (
                <React.Fragment key={label}>
                  <span className="m17-strip-metric">
                    <i className="m17-strip-label">{label}</i>
                    <b className="m17-strip-value">{displayValue(value)}</b>
                  </span>
                  {index < panelTwoHeaderItems.length - 1 && (
                    <span className="m17-record-evidence-separator" aria-hidden="true">|</span>
                  )}
                </React.Fragment>
              ))}
            </span>
          </div>
        </header>
        <div className="m17-record-panel-scroll">
          <M17AdjustFiringPanel
            projection={projection}
            loading={loading}
            error={error}
            frameMode={m17FrameMode}
            onFrameModeChange={setM17FrameMode}
          />
        </div>
      </section>

      <section className={panelThreeClassName}>
        <header className="m17-record-header-strip m17-record-solution-header">
          <div
            className="m17-record-panel-meta m17-record-panel-meta-single m17-record-panel-meta-with-toggle"
            aria-label="M17 initial firing evidence"
            title={initialEvidenceWarnings.join(' | ')}
          >
            <strong className="m17-strip-lead">DF/QE</strong>
            <span className="m17-strip-metrics-center">
              <span className="m17-record-evidence-separator" aria-hidden="true">|</span>
              {initialEvidenceItems.map(([label, value], index) => (
                <React.Fragment key={label}>
                  <span className="m17-strip-metric">
                    <i className="m17-strip-label">{label}</i>
                    <b className="m17-strip-value">{displayValue(value)}</b>
                  </span>
                  {index < initialEvidenceItems.length - 1 && (
                    <span className="m17-record-evidence-separator" aria-hidden="true">|</span>
                  )}
                </React.Fragment>
              ))}
              {loading && (
                <>
                  <span className="m17-record-evidence-separator" aria-hidden="true">|</span>
                  <em>UPDATING</em>
                </>
              )}
            </span>
            <span className="m17-record-vertical-toggle" aria-label="เลือกค่า Cell ย สำหรับแผ่นบันทึกการยิง">
              <button
                type="button"
                className={selectedVerticalMode === 'elevation' ? 'is-active' : ''}
                onClick={() => setSelectedVerticalMode('elevation')}
                aria-pressed={selectedVerticalMode === 'elevation'}
              >
                ELEV
              </button>
              <button
                type="button"
                className={selectedVerticalMode === 'qe' ? 'is-active' : ''}
                onClick={() => setSelectedVerticalMode('qe')}
                aria-pressed={selectedVerticalMode === 'qe'}
              >
                QE
              </button>
            </span>
          </div>
        </header>
        <div className="m17-record-panel-scroll">
          {tableRows.length === 0 ? (
            <div className="m17-record-empty">ยังไม่มี projection</div>
          ) : (
            <table className="m17-record-numbered-table m17-record-solution-table" aria-label="M17 firing solution records">
              <colgroup>
                <col className="m17-col-solution-source" />
                <col className="m17-col-solution-correction" />
                <col className="m17-col-solution-factor" />
                <col className="m17-col-solution-value" />
                <col className="m17-col-solution-correction" />
                <col className="m17-col-solution-value" />
                <col className="m17-col-solution-value" />
              </colgroup>
              <thead>
                <tr>
                  <th>นัด</th>
                  <th>GTL ทิศ</th>
                  <th>ตัวแก้ทิศ</th>
                  <th className="m17-record-evidence-cell m17-record-df-cell">DF</th>
                  <th>GTL ระยะ</th>
                  <th>CH RG</th>
                  <th className="m17-record-evidence-cell m17-record-qe-cell">ELEV(QE)</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => {
                  const recordKey = projectionRecordKey(row);
                  return (
                    <SolutionRow
                      key={row.id}
                      row={row}
                      recordKey={recordKey}
                      highlighted={Boolean(recordKey && highlightedRecordKey === recordKey)}
                      verticalMode={selectedVerticalMode}
                      onHoverRecord={handleHoverRecord}
                      onLeaveRecord={handleLeaveRecord}
                    />
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <footer className="m17-record-panel-footer">
          <button
            type="button"
            className="m17-record-firing-sheet-btn"
            onClick={() => onOpenFiringSheet?.(buildFiringSheetEvidencePayload(mission, tableRows, selectedVerticalMode))}
            disabled={!onOpenFiringSheet}
          >
            <ClipboardList size={14} />
            <span>แผ่นบันทึกการยิง</span>
          </button>
        </footer>
      </section>
    </div>
  );
}
