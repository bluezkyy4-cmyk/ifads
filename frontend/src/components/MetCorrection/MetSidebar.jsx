import React from 'react';

const MODES = [
  { id: 'concurrent', label: 'CONC', tone: 'text-fdc-lime' },
  { id: 'metVE', label: 'MET+VE', tone: 'text-fdc-neon-yellow' },
  { id: 'subsequent', label: 'SUB', tone: 'text-sky-300' },
  { id: 'metMessage', label: 'MET MESSAGE', tone: 'text-red-300' },
];

export default function MetSidebar({ activeMode = 'concurrent', onModeChange }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
        {MODES.map((mode) => {
          const active = activeMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              className={`relative min-h-[42px] border-b-2 bg-transparent px-1 text-left transition-all duration-200 ${mode.tone} ${
                active
                  ? 'translate-x-3 border-current opacity-100'
                  : 'border-transparent opacity-65 hover:translate-x-1 hover:border-current hover:opacity-100'
              }`}
              onClick={() => onModeChange?.(mode.id)}
            >
              <span className="font-black tracking-widest" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}>
                {mode.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
