import React from 'react';

const EXECUTION_SUFFIX_RE = /(?:\s+)(#\d+)\s*$/i;

export function splitExecutionTargetLabel(value, explicitExecutionLabel = '') {
  const source = String(value || '').trim();
  const explicit = String(explicitExecutionLabel || '').trim();
  const match = source.match(EXECUTION_SUFFIX_RE);
  const executionLabel = explicit || match?.[1] || '';
  const targetNumber = match ? source.slice(0, match.index).trim() : source;
  return {
    targetNumber: targetNumber || 'NO TARGET',
    executionLabel,
    fullLabel: [targetNumber || 'NO TARGET', executionLabel].filter(Boolean).join(' '),
  };
}

export default function ExecutionTargetLabel({
  value = '',
  targetNumber = '',
  executionLabel = '',
  className = '',
  targetClassName = '',
  executionClassName = '',
}) {
  const parts = splitExecutionTargetLabel(targetNumber || value, executionLabel);
  return (
    <span
      className={`execution-target-label ${className}`.trim()}
      aria-label={parts.fullLabel}
    >
      <span className={`execution-target-number ${targetClassName}`.trim()}>{parts.targetNumber}</span>
      {parts.executionLabel ? (
        <span className={`execution-target-sequence ${executionClassName}`.trim()}>{parts.executionLabel}</span>
      ) : null}
    </span>
  );
}
