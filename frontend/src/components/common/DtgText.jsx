import React from 'react';
import { formatDtgParts } from '../../utils/dtg';

export default function DtgText({
  value,
  parts,
  fallback = '—',
  className = '',
}) {
  const dtg = parts || formatDtgParts(value);
  if (!dtg?.value) {
    return <span className={className}>{fallback}</span>;
  }

  return (
    <span className={`dtg-segments ${className}`.trim()}>
      <span className="dtg-day">{dtg.day}</span>
      <span className="dtg-time">{dtg.time}</span>
      <span className="dtg-tail">{dtg.tail || `${dtg.month}${dtg.year}`}</span>
    </span>
  );
}
