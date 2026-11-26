const EVENT_LABELS = {
  UNIT_FP_ENTERED: 'เข้าที่ตั้งยิง',
  UNIT_FP_LEFT: 'ออกจากที่ตั้งยิง',
  FP_UNIT_ENTERED: 'เข้าที่ตั้งยิง',
  FP_UNIT_LEFT: 'ออกจากที่ตั้งยิง',
  OBSERVER_CFF_SENT: 'CFF',
  OBSERVER_CFF_REASSIGNED_IN: 'รับโอน CFF',
  OBSERVER_CFF_REASSIGNED_OUT: 'โอน CFF ออก',
  TARGET_FIRE_ORDER_ISSUED: 'Fire Order issued',
  TARGET_FIRE_ORDER_CANCELLED: 'ยกเลิก Fire Order',
};

export function formatEntityRelativeTime(value, now = Date.now()) {
  const timestamp = Date.parse(value || '');
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.max(0, Math.floor((Number(now) - timestamp) / 1000));
  if (seconds < 60) return 'NOW';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export function entityHistorySubject(node) {
  if (!node?.entityId || !['UNIT', 'FP', 'TGT', 'OBSERVER'].includes(node.type)) return null;
  return { subjectType: node.type, subjectId: String(node.entityId) };
}

function normalizeTargetReference(value = '') {
  const label = String(value || '').trim();
  if (!label) return 'CFF';
  if (/^CFF\s*#?/i.test(label)) return label.replace(/^CFF\s*#?\s*/i, 'CFF#');
  if (/^TGT\s+/i.test(label)) return label;
  return `TGT ${label}`;
}

export function entityHistoryLabel(event = {}, options = {}) {
  const metadata = event.metadata || {};
  const unit = String(metadata.unit?.label || '').trim();
  const fp = String(metadata.fp?.label || '').trim();
  if (event.eventType === 'OBSERVER_CFF_SENT') {
    const targetId = String(metadata.target?.id || '');
    const target = normalizeTargetReference(options.targetLabels?.get?.(targetId) || metadata.target?.label);
    return target.startsWith('CFF#') ? { title: target, context: '' } : { title: 'CFF', context: target };
  }
  if (event.eventType === 'UNIT_FP_ENTERED') {
    return { title: 'เข้าที่ตั้งยิง', context: metadata.toFp?.label || fp || '—' };
  }
  if (event.eventType === 'FP_UNIT_ENTERED') {
    return { title: `Unit ${unit || '—'}`, context: 'เข้าที่ตั้งยิง' };
  }
  if (event.eventType === 'TARGET_FIRE_ORDER_ISSUED') {
    return { title: 'Fire Order issued', context: `Unit ${unit || '—'} + FP ${fp || '—'}` };
  }
  return { title: EVENT_LABELS[event.eventType] || event.eventType || 'ACTIVITY', context: '' };
}
