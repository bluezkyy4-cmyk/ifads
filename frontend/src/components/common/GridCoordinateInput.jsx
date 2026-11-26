import React from 'react';
import { normalizeScenarioGridInput, sanitizeScenarioGridInput } from '../../utils/military';

export default function GridCoordinateInput({
  value,
  onValueChange,
  onBlur,
  className = 'input-field',
  placeholder = '7300',
  required = false,
  disabled = false,
  ariaLabel,
  onKeyDown,
  ...props
}) {
  const commit = (event) => {
    const normalized = normalizeScenarioGridInput(event.currentTarget.value);
    if (normalized !== String(value ?? '')) onValueChange?.(normalized);
    onBlur?.(event, normalized);
  };

  return (
    <input
      {...props}
      className={className}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={4}
      value={value ?? ''}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onValueChange?.(sanitizeScenarioGridInput(event.target.value))}
      onBlur={commit}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key === 'Enter') {
          commit(event);
          event.currentTarget.blur();
        }
      }}
    />
  );
}
