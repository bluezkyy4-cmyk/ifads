import React from 'react';

export default function FiringTableSidebar({ charges, selectedKey, onSelect }) {
  return (
    <div className="space-y-1 p-2">
      {charges.length === 0 && (
        <div className="text-xs text-fdc-muted/60 text-center py-4">ยังไม่มี Charge</div>
      )}
      {charges.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => onSelect(item)}
          className={`w-full rounded-sm border px-2 py-2 text-left text-xs transition-colors ${
            selectedKey === item.key
              ? 'border-fdc-yellow-border bg-fdc-olive/15 text-fdc-yellow-text border-l-2 border-l-fdc-yellow-border'
              : 'border-fdc-border bg-fdc-panel text-fdc-muted hover:border-fdc-olive/50 hover:bg-fdc-dark hover:text-fdc-yellow-text'
          }`}
        >
          <div className="font-bold" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}>{item.charge}</div>
          <div className="text-xs text-fdc-muted/70">{item.weaponType}</div>
        </button>
      ))}
    </div>
  );
}
