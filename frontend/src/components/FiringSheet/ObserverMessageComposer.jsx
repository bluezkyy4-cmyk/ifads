import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import Modal from '../common/Modal';

function unitLabel(unit = {}) {
  return String(unit.shortName || unit.unitName || unit.callSign || '—').trim();
}

export default function ObserverMessageComposer({
  open,
  onClose,
  onSent,
  missionId,
  firingSheetId,
  firingUnits = [],
  initialFiringUnitId = '',
  massFireMembers = [],
  massFireUnitName = '',
  targetNumber = '',
  defaultRounds = 1,
  initialMessage = null,
}) {
  const massUnitIds = useMemo(() => (
    (Array.isArray(massFireMembers) ? massFireMembers : [])
      .map((member) => String(member?.firingUnitId || ''))
      .filter(Boolean)
  ), [massFireMembers]);
  const isMassFire = massUnitIds.length > 1;
  const massUnits = useMemo(() => massUnitIds
    .map((id) => firingUnits.find((unit) => String(unit?.id || '') === id))
    .filter(Boolean), [firingUnits, massUnitIds]);
  const combinedUnitLabel = massUnits.map(unitLabel).join(' + ');
  const massUnitLabel = String(
    initialMessage?.unitToFireName || massFireUnitName || combinedUnitLabel || 'Mass Fire'
  ).trim();
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [changeRequest, setChangeRequest] = useState('');
  const [rounds, setRounds] = useState(1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initial = String(initialFiringUnitId || firingUnits[0]?.id || '');
    setSelectedUnitId(isMassFire ? '__MASS_FIRE__' : initial);
    setChangeRequest(String(initialMessage?.changeRequest || ''));
    setRounds(Math.min(99, Math.max(1, Number(initialMessage?.rounds ?? defaultRounds) || 1)));
    setConfirmOpen(false);
    setSubmitting(false);
  }, [defaultRounds, firingUnits, initialFiringUnitId, initialMessage, isMassFire, open]);

  const selectedUnit = firingUnits.find((unit) => String(unit?.id || '') === selectedUnitId) || null;
  const selectedLabel = isMassFire ? massUnitLabel : unitLabel(selectedUnit || {});
  const canSubmit = Boolean(
    missionId
    && firingSheetId
    && targetNumber
    && (isMassFire ? massUnits.length === massUnitIds.length : selectedUnitId)
  );

  async function submitMessage() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      const { data } = await api.post(`/missions/${missionId}/firing-sheets/${firingSheetId}/observer-message`, {
        firingUnitId: isMassFire ? null : selectedUnitId,
        changeRequest,
        rounds,
      });
      await onSent?.(data?.message || null);
      toast.success('ส่งข่าวถึงผู้ตรวจการณ์แล้ว');
      setConfirmOpen(false);
      onClose?.();
    } catch (error) {
      toast.error(error.response?.data?.error || 'ส่งข่าวถึงผู้ตรวจการณ์ไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => !submitting && onClose?.()}
        title="ข่าวถึงผู้ตรวจการณ์"
        accessible
        ariaLabel="เขียนข่าวถึงผู้ตรวจการณ์"
        panelClassName="observer-message-modal-panel"
        bodyClassName="observer-message-modal-body"
      >
        <div className="observer-message-surface">
          <div className="observer-message-form-row">
            <label htmlFor="observer-message-unit">1. หน่วยที่จะยิง</label>
            <select
              id="observer-message-unit"
              className="observer-message-select"
              value={selectedUnitId}
              onChange={(event) => setSelectedUnitId(event.target.value)}
            >
              {isMassFire ? (
                <option value="__MASS_FIRE__">{massUnitLabel}</option>
              ) : firingUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>
              ))}
            </select>
          </div>

          <div className="observer-message-form-row">
            <label htmlFor="observer-message-change">2. สิ่งที่ FDO ต้องการเปลี่ยนจากคำขอยิง</label>
            <input
              id="observer-message-change"
              type="text"
              maxLength={500}
              value={changeRequest}
              onChange={(event) => setChangeRequest(event.target.value)}
              placeholder="ระบุข้อความ (ไม่บังคับ)"
            />
          </div>

          <div className="observer-message-form-row">
            <span className="observer-message-row-label">3. จำนวนนัด</span>
            <div className="observer-message-round-stepper" role="group" aria-label="จำนวนนัด">
              <button type="button" onClick={() => setRounds((value) => Math.max(1, value - 1))} aria-label="ลดจำนวนนัด">
                <Minus aria-hidden="true" />
              </button>
              <output aria-live="polite">{rounds}</output>
              <button type="button" onClick={() => setRounds((value) => Math.min(99, value + 1))} aria-label="เพิ่มจำนวนนัด">
                <Plus aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="observer-message-form-row">
            <label htmlFor="observer-message-target">4. หมายเลขเป้าหมาย</label>
            <input id="observer-message-target" type="text" value={targetNumber} readOnly aria-readonly="true" />
          </div>
        </div>

        <footer className="observer-message-modal-footer">
          <button
            type="button"
            className="observer-message-submit"
            disabled={!canSubmit || submitting}
            onClick={() => setConfirmOpen(true)}
          >
            <Send aria-hidden="true" />
            ยืนยันและส่งข่าวถึงผู้ตรวจการณ์
          </button>
        </footer>
      </Modal>

      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="ยืนยันส่งข่าวถึงผู้ตรวจการณ์"
        accessible
        panelClassName="observer-message-confirm-panel"
      >
        <div className="observer-message-confirm-surface">
          <div><span>หน่วยที่จะยิง</span><b>{selectedLabel}</b></div>
          <div><span>สิ่งที่ต้องการเปลี่ยน</span><b>{changeRequest || '—'}</b></div>
          <div><span>จำนวนนัด</span><b>{rounds}</b></div>
          <div><span>หมายเลขเป้าหมาย</span><b>{targetNumber}</b></div>
        </div>
        <div className="observer-message-confirm-actions">
          <button type="button" className="btn-secondary" disabled={submitting} onClick={() => setConfirmOpen(false)}>กลับไปแก้ไข</button>
          <button type="button" className="btn-primary" disabled={submitting} onClick={submitMessage}>
            {submitting ? 'กำลังส่ง...' : 'ยืนยันส่ง'}
          </button>
        </div>
      </Modal>
    </>
  );
}
