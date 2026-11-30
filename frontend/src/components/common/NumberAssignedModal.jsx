import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import Modal from './Modal';
import ExecutionTargetLabel from './ExecutionTargetLabel';

export default function NumberAssignedModal({
  open,
  onClose,
  kind,
  assignedNumber,
  details = [],
}) {
  const numberLabel = kind === 'CFF' ? `CFF #${assignedNumber}` : `TGT ${assignedNumber}`;
  const visibleDetails = details.filter((item) => String(item?.value ?? '').trim() !== '');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="บันทึกสำเร็จ"
      accessible
      ariaLabel={`${numberLabel} บันทึกสำเร็จ กดที่ใดก็ได้เพื่อปิด`}
      dismissOnPanelClick
      panelClassName="w-[min(92vw,34rem)]"
      bodyClassName="overflow-hidden"
    >
      <div className="flex min-h-64 flex-col items-center justify-center px-5 py-8 text-center sm:px-8">
        <CheckCircle2 className="h-11 w-11 text-lime-300" strokeWidth={1.8} aria-hidden="true" />
        <div className="mt-4 text-label font-bold text-fdc-muted">ออกหมายเลขและบันทึกแล้ว</div>
        <div className="mt-1 font-numeric text-display font-bold text-lime-200" role="status" aria-live="polite">
          {kind === 'CFF' ? numberLabel : (
            <>
              <span className="mr-2">TGT</span>
              <ExecutionTargetLabel value={assignedNumber} />
            </>
          )}
        </div>
        {visibleDetails.length ? (
          <dl className="mt-5 grid w-full grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] border-y border-fdc-border text-left">
            {visibleDetails.map((item) => (
              <React.Fragment key={`${item.label}:${item.value}`}>
                <dt className="border-b border-fdc-border/60 px-3 py-2 text-label font-bold text-fdc-muted last:border-b-0">
                  {item.label}
                </dt>
                <dd className="min-w-0 break-words border-b border-fdc-border/60 px-3 py-2 text-detail font-bold text-fdc-yellow-text last:border-b-0">
                  {item.value}
                </dd>
              </React.Fragment>
            ))}
          </dl>
        ) : null}
        <div className="mt-5 text-detail font-bold text-fdc-yellow-text">กดที่ใดก็ได้เพื่อปิด</div>
      </div>
    </Modal>
  );
}
