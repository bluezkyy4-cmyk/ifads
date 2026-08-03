import React, { useMemo, useState } from 'react';
import { Check, ClipboardList, Edit3, Trash2 } from 'lucide-react';
import { formatScenarioGridCoord } from '../../utils/military';

const TPQ36_FIRE_TYPES = ['ปรับการยิง', 'ยิงหาผล', 'ยิงซ้ำ', 'จบภารกิจ'];
const TPQ36_LIFECYCLE_FIRE_TYPES = new Set(['ยิงซ้ำ', 'จบภารกิจ']);
const TPQ36_END_OF_MISSION = 'จบภารกิจ';

function displayValue(value) {
  return value == null || value === '' ? '—' : value;
}

function formatGrid(grid) {
  if (!grid) return '—';
  if (grid.display) return grid.display;
  return `${formatScenarioGridCoord(grid.easting)} ${formatScenarioGridCoord(grid.northing)}`.trim() || '—';
}

function getProjectionRowForDraft(projection, row) {
  return (projection?.rows || []).find((item) => String(item.id) === String(row?.id));
}

function FireTypeControl({ value, disabled, onChange }) {
  const fireType = value || 'ปรับการยิง';
  return (
    <div className="tpq36-fire-type-control" role="group" aria-label="ประเภท record">
      {TPQ36_FIRE_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          className={fireType === type ? 'is-active' : ''}
          disabled={disabled}
          onClick={() => {
            const isLifecycle = TPQ36_LIFECYCLE_FIRE_TYPES.has(type);
            onChange?.({
              fireType: type,
              ...(isLifecycle ? { burstEasting: '', burstNorthing: '', burstAltitude: '' } : {}),
              ...(type === TPQ36_END_OF_MISSION ? { shotsCount: 0 } : {}),
              ...(fireType === TPQ36_END_OF_MISSION && type !== TPQ36_END_OF_MISSION ? { shotsCount: 1 } : {}),
            });
          }}
        >
          {type}
        </button>
      ))}
    </div>
  );
}

function BurstGridCell({ row, disabled, onChange, numeric = false }) {
  const isLifecycle = TPQ36_LIFECYCLE_FIRE_TYPES.has(row?.fireType || 'ปรับการยิง');
  return (
    <div className="tpq36-burst-input-grid">
      <input
        className="input-field text-xs font-numeric"
        type={numeric ? 'number' : 'text'}
        inputMode={numeric ? 'numeric' : undefined}
        value={row?.burstEasting ?? ''}
        disabled={disabled || isLifecycle}
        onChange={(event) => onChange?.({ burstEasting: event.target.value })}
        placeholder="E"
        aria-label="พิกัดตำบลระเบิด Easting"
      />
      <input
        className="input-field text-xs font-numeric"
        type={numeric ? 'number' : 'text'}
        inputMode={numeric ? 'numeric' : undefined}
        value={row?.burstNorthing ?? ''}
        disabled={disabled || isLifecycle}
        onChange={(event) => onChange?.({ burstNorthing: event.target.value })}
        placeholder="N"
        aria-label="พิกัดตำบลระเบิด Northing"
      />
    </div>
  );
}

function formatBurstDisplay(row) {
  const grid = formatGrid(row?.burstGrid);
  if (grid === '—') return '—';
  return grid;
}

function formatShotsDisplay(row) {
  if ((row?.fireType || '') === TPQ36_END_OF_MISSION) return '';
  const value = row?.shotsCount ?? row?.ammo?.count;
  return value == null || value === '' ? '—' : value;
}

function ShotsCountCell({ row, disabled, onChange }) {
  const isEndOfMission = (row?.fireType || '') === TPQ36_END_OF_MISSION;
  return (
    <input
      className="input-field tpq36-shot-count-input text-xs font-numeric"
      type="number"
      min="0"
      value={isEndOfMission ? '' : (row?.shotsCount ?? '')}
      disabled={disabled || isEndOfMission}
      onChange={(event) => onChange?.({ shotsCount: event.target.value })}
      aria-label="นัดที่จะยิง"
    />
  );
}

function ShotsStepper({ row, disabled, onChange }) {
  const isEndOfMission = (row?.fireType || '') === TPQ36_END_OF_MISSION;
  const value = isEndOfMission ? '' : Number(row?.shotsCount ?? 1) || 0;
  return (
    <div className="tpq36-mobile-stepper" aria-label="จำนวนนัด">
      <button
        type="button"
        disabled={disabled || isEndOfMission}
        onClick={() => onChange?.({ shotsCount: Math.max(0, value - 1) })}
        aria-label="ลดจำนวนนัด"
      >
        -
      </button>
      <input
        className="input-field text-xs font-numeric"
        type="number"
        min="0"
        value={isEndOfMission ? '' : value}
        disabled={disabled || isEndOfMission}
        readOnly
        aria-label="จำนวนนัด"
      />
      <button
        type="button"
        disabled={disabled || isEndOfMission}
        onClick={() => onChange?.({ shotsCount: value + 1 })}
        aria-label="เพิ่มจำนวนนัด"
      >
        +
      </button>
    </div>
  );
}

function getRowKey(row) {
  return row?.roundId ? `saved-${row.roundId}` : `draft-${row?.id || ''}`;
}

function buildMobileRecordDisplay(row) {
  return {
    round: displayValue(row?.roundsToFire || row?.label),
    fireType: displayValue(row?.fireType),
    burst: row?.source === 'saved' ? formatBurstDisplay(row) : [
      row?.burstEasting,
      row?.burstNorthing,
    ].filter(Boolean).join(' ') || '—',
    shots: formatShotsDisplay(row),
  };
}

function ActionButtons({
  busy,
  editing = false,
  editDisabled = false,
  saveDisabled = false,
  deleteTitle = 'ลบ record',
  onEdit,
  onSave,
  onDelete,
}) {
  return (
    <div className="m17-record-actions tpq36-record-actions">
      <button
        type="button"
        className={`m17-record-icon-btn is-edit ${editing ? 'is-active' : ''}`}
        onClick={onEdit}
        disabled={busy || editDisabled}
        title="แก้ไข"
        aria-label="แก้ไข"
      >
        <Edit3 size={13} />
      </button>
      <button
        type="button"
        className="m17-record-icon-btn is-save"
        onClick={onSave}
        disabled={busy || saveDisabled}
        title="บันทึก"
        aria-label="บันทึก"
      >
        <Check size={13} />
      </button>
      <button
        type="button"
        className="m17-record-icon-btn is-danger"
        onClick={onDelete}
        disabled={busy}
        title={deleteTitle}
        aria-label={deleteTitle}
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

function SavedRow({
  row,
  draft,
  projected,
  editing,
  busy,
  onEdit,
  onChange,
  onSave,
  onDelete,
}) {
  const editableRow = draft || row;
  return (
    <tr className={`m17-record-table-row is-linked ${editing ? 'is-editing' : 'is-tpq36-display-row'} ${editableRow?.fireType === 'จบภารกิจ' ? 'is-eom' : ''}`}>
      <td className="font-numeric">{displayValue(editing ? editableRow?.roundsToFire : row?.label)}</td>
      <td>
        {editing ? (
          <FireTypeControl
            value={editableRow?.fireType}
            disabled={busy}
            onChange={onChange}
          />
        ) : displayValue(row?.fireType)}
      </td>
      <td className="font-numeric">
        {editing ? (
          <BurstGridCell row={editableRow} disabled={busy} onChange={onChange} />
        ) : formatBurstDisplay(row)}
      </td>
      <td className="font-numeric tpq36-shot-count-cell">
        {editing ? (
          <ShotsCountCell row={editableRow} disabled={busy} onChange={onChange} />
        ) : formatShotsDisplay(row)}
      </td>
      <td>
        <ActionButtons
          busy={busy}
          editing={editing}
          saveDisabled={!editing || !projected?.savePayload}
          onEdit={onEdit}
          onSave={onSave}
          onDelete={() => onDelete?.(row)}
        />
      </td>
    </tr>
  );
}

function DraftRow({ row, projected, busy, onChange, onSave, onDelete }) {
  const warnings = projected?.warnings || [];
  return (
    <tr className={`m17-record-table-row is-editing ${warnings.length ? 'is-warning' : ''}`}>
      <td>
        <input
          className="input-field text-xs font-numeric"
          value={row.roundsToFire ?? ''}
          disabled={busy}
          onChange={(event) => onChange?.({ roundsToFire: event.target.value })}
          aria-label="นัด"
        />
      </td>
      <td>
        <FireTypeControl value={row.fireType} disabled={busy} onChange={onChange} />
      </td>
      <td>
        <BurstGridCell row={row} disabled={busy} onChange={onChange} />
      </td>
      <td className="tpq36-shot-count-cell">
        <ShotsCountCell row={row} disabled={busy} onChange={onChange} />
      </td>
      <td>
        <ActionButtons
          busy={busy}
          editing
          editDisabled
          saveDisabled={!projected?.savePayload}
          deleteTitle="ลบ draft"
          onSave={() => onSave?.(row)}
          onDelete={() => onDelete?.(row.id)}
        />
      </td>
    </tr>
  );
}

function MobileRecordList({ rows, selectedKey, onSelect }) {
  return (
    <section className="tpq36-mobile-block tpq36-mobile-record-block">
      <div className="tpq36-mobile-block-title">Block 1 <strong>Record</strong></div>
      <div className="tpq36-mobile-record-list">
        {rows.map((row) => {
          const key = getRowKey(row);
          const display = buildMobileRecordDisplay(row);
          return (
            <button
              key={key}
              type="button"
              className={`tpq36-mobile-record-item ${selectedKey === key ? 'is-active' : ''}`}
              onClick={() => onSelect?.(row)}
            >
              <span className="font-numeric">นัด {display.round}</span>
              <span>{display.fireType}</span>
              <span className="font-numeric">{display.burst}</span>
              <span className="font-numeric">ยิง {display.shots || '—'}</span>
            </button>
          );
        })}
        {!rows.length && (
          <div className="tpq36-mobile-empty">NO TPQ RECORD</div>
        )}
      </div>
    </section>
  );
}

function MobileInputBlock({
  row,
  projected,
  busy,
  isSaved,
  isEditingSaved,
  onChange,
  onEdit,
  onSave,
  onCancel,
}) {
  const saveDisabled = isSaved ? (!isEditingSaved || !projected?.savePayload) : !projected?.savePayload;
  return (
    <section className="tpq36-mobile-block tpq36-mobile-input-block">
      <div className="tpq36-mobile-block-title">Block 2 <strong>Input</strong></div>
      {row ? (
        <>
          <div className="tpq36-mobile-upper-line">
            <div className="tpq36-mobile-field">
              <span>ประเภท</span>
              <FireTypeControl value={row.fireType} disabled={busy || (isSaved && !isEditingSaved)} onChange={onChange} />
            </div>
            <div className="tpq36-mobile-field">
              <span>จำนวนนัด</span>
              <ShotsStepper row={row} disabled={busy || (isSaved && !isEditingSaved)} onChange={onChange} />
            </div>
          </div>
          <div className="tpq36-mobile-lower-line">
            <BurstGridCell row={row} disabled={busy || (isSaved && !isEditingSaved)} onChange={onChange} numeric />
          </div>
          <div className="tpq36-mobile-upper-footer">
            <button type="button" className="tpq36-mobile-action-btn" disabled={busy || !isSaved} onClick={onEdit}>
              แก้ไข
            </button>
            <button type="button" className="tpq36-mobile-action-btn is-save" disabled={busy || saveDisabled} onClick={onSave}>
              บันทึก
            </button>
            <button type="button" className="tpq36-mobile-action-btn is-muted" disabled={busy} onClick={onCancel}>
              ยกเลิก
            </button>
          </div>
        </>
      ) : (
        <div className="tpq36-mobile-empty">เลือก Record หรือกด บันทึกผลการยิง</div>
      )}
    </section>
  );
}

export default function TPQ36AdjustFireRecordModal({
  projection,
  loading = false,
  error = '',
  draftRows = [],
  savedDrafts = {},
  editingSavedRoundId = null,
  savingRowId = null,
  onAddDraftRow,
  onChangeDraftRow,
  onSaveDraftRow,
  onDeleteDraftRow,
  onEditSavedRound,
  onChangeSavedRoundDraft,
  onSaveSavedRound,
  onCancelSavedRound,
  onDeleteSavedRound,
  onSaveEndOfMission,
  endOfMissionSaving = false,
  hasEndOfMission = false,
}) {
  const savedRows = (projection?.rows || []).filter((row) => row.source === 'saved');
  const warnings = projection?.warnings || [];
  const hasVisibleRows = savedRows.length > 0 || draftRows.length > 0;
  const showLoadingStatus = loading && !hasVisibleRows;
  const mobileRows = useMemo(() => ([
    ...savedRows.map((row) => ({
      ...row,
      source: 'saved',
      roundsToFire: row.label,
      shotsCount: row.ammo?.count,
    })),
    ...draftRows.map((row) => ({ ...row, source: 'draft' })),
  ]), [draftRows, savedRows]);
  const defaultMobileKey = mobileRows.length ? getRowKey(mobileRows[0]) : '';
  const [selectedMobileKey, setSelectedMobileKey] = useState('');
  const activeMobileKey = selectedMobileKey || defaultMobileKey;
  const selectedMobileRow = mobileRows.find((row) => getRowKey(row) === activeMobileKey) || null;
  const selectedSavedDraft = selectedMobileRow?.source === 'saved'
    ? savedDrafts[selectedMobileRow.roundId]
    : null;
  const mobileEditableRow = selectedMobileRow?.source === 'saved'
    ? (selectedSavedDraft || selectedMobileRow)
    : selectedMobileRow;
  const mobileProjected = selectedMobileRow?.source === 'saved'
    ? getProjectionRowForDraft(projection, selectedSavedDraft)
    : getProjectionRowForDraft(projection, selectedMobileRow);
  const mobileBusy = selectedMobileRow?.source === 'saved'
    ? savingRowId === selectedMobileRow.roundId
    : savingRowId === selectedMobileRow?.id;
  const isMobileSaved = selectedMobileRow?.source === 'saved';
  const isMobileEditingSaved = isMobileSaved && String(editingSavedRoundId || '') === String(selectedMobileRow?.roundId || '');
  const handleMobileChange = (patch) => {
    if (!selectedMobileRow) return;
    if (selectedMobileRow.source === 'saved') {
      onChangeSavedRoundDraft?.(selectedMobileRow, patch);
      return;
    }
    onChangeDraftRow?.(selectedMobileRow.id, patch);
  };
  const handleMobileEdit = () => {
    if (selectedMobileRow?.source === 'saved') onEditSavedRound?.(selectedMobileRow);
  };
  const handleMobileSave = () => {
    if (!selectedMobileRow) return;
    if (selectedMobileRow.source === 'saved') {
      onSaveSavedRound?.(selectedMobileRow);
      return;
    }
    onSaveDraftRow?.(selectedMobileRow);
  };
  const handleMobileCancel = () => {
    if (selectedMobileRow?.source === 'draft') {
      onDeleteDraftRow?.(selectedMobileRow.id);
    } else if (selectedMobileRow?.source === 'saved') {
      onCancelSavedRound?.(selectedMobileRow);
    }
    setSelectedMobileKey('');
  };
  const handleMobilePrimarySave = () => {
    if (selectedMobileRow) {
      handleMobileSave();
      return;
    }
    onAddDraftRow?.();
  };
  return (
    <div className="m17-record-modal tpq36-record-modal">
      {(showLoadingStatus || error || warnings.length > 0) && (
        <div className={`m17-record-status ${error ? 'is-error' : ''}`}>
          {showLoadingStatus ? 'กำลังคำนวณ AN/TPQ-36…' : error || warnings.join(' | ')}
        </div>
      )}

      <div className="m17-record-panel">
        <div className="m17-record-table-wrap">
          <table className="m17-record-table tpq36-record-table">
            <thead>
              <tr>
                <th>นัด</th>
                <th>ประเภท</th>
                <th>พิกัด</th>
                <th>นัดที่จะยิง</th>
                <th>ปุ่มจัดการ</th>
              </tr>
            </thead>
            <tbody>
              {savedRows.map((row) => (
                <SavedRow
                  key={row.id}
                  row={row}
                  draft={savedDrafts[row.roundId]}
                  projected={getProjectionRowForDraft(projection, savedDrafts[row.roundId])}
                  editing={String(editingSavedRoundId || '') === String(row.roundId || '')}
                  busy={savingRowId === row.roundId}
                  onEdit={() => onEditSavedRound?.(row)}
                  onChange={(patch) => onChangeSavedRoundDraft?.(row, patch)}
                  onSave={() => onSaveSavedRound?.(row)}
                  onDelete={onDeleteSavedRound}
                />
              ))}
              {draftRows.map((row) => (
                <DraftRow
                  key={row.id}
                  row={row}
                  projected={getProjectionRowForDraft(projection, row)}
                  busy={savingRowId === row.id}
                  onChange={(patch) => onChangeDraftRow?.(row.id, patch)}
                  onSave={onSaveDraftRow}
                  onDelete={onDeleteDraftRow}
                />
              ))}
              {!savedRows.length && !draftRows.length && (
                <tr>
                  <td colSpan={5} className="text-center text-fdc-muted">NO TPQ RECORD</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="tpq36-mobile-layout">
          <MobileRecordList
            rows={mobileRows}
            selectedKey={activeMobileKey}
            onSelect={(row) => setSelectedMobileKey(getRowKey(row))}
          />
          <MobileInputBlock
            row={mobileEditableRow}
            projected={mobileProjected}
            busy={mobileBusy}
            isSaved={isMobileSaved}
            isEditingSaved={isMobileEditingSaved}
            onChange={handleMobileChange}
            onEdit={handleMobileEdit}
            onSave={handleMobileSave}
            onCancel={handleMobileCancel}
          />
        </div>
      </div>

      <footer className="m17-record-footer">
        <button type="button" className="m17-record-footer-btn" onClick={onAddDraftRow}>
          <ClipboardList size={14} />
          <span>เพิ่ม Record</span>
        </button>
        <button
          type="button"
          className="m17-record-footer-btn is-danger"
          onClick={onSaveEndOfMission}
          disabled={endOfMissionSaving || hasEndOfMission}
        >
          {endOfMissionSaving ? 'กำลังบันทึก…' : 'จบภารกิจ'}
        </button>
      </footer>
      <footer className="tpq36-mobile-footer">
        <button
          type="button"
          className="tpq36-mobile-primary-btn"
          onClick={handleMobilePrimarySave}
          disabled={mobileBusy || (selectedMobileRow && !mobileProjected?.savePayload)}
        >
          บันทึกผลการยิง
        </button>
      </footer>
    </div>
  );
}
