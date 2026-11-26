import React, { useState } from 'react';

// Inline SVG icons — no external dep
const Icons = {
  dashboard: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2" y="2" width="7" height="7" rx="0.5"/>
      <rect x="11" y="2" width="7" height="7" rx="0.5"/>
      <rect x="2" y="11" width="7" height="7" rx="0.5"/>
      <rect x="11" y="11" width="7" height="7" rx="0.5"/>
    </svg>
  ),
  chart: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="10" cy="10" r="8"/>
      <line x1="10" y1="2" x2="10" y2="18"/>
      <line x1="2" y1="10" x2="18" y2="10"/>
      <circle cx="10" cy="10" r="2.5" fill="currentColor"/>
      <line x1="10" y1="4" x2="14" y2="8" strokeWidth="1"/>
    </svg>
  ),
  cff: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M10 2 L10 6 M10 14 L10 18 M2 10 L6 10 M14 10 L18 10"/>
      <circle cx="10" cy="10" r="5"/>
      <circle cx="10" cy="10" r="1.5" fill="currentColor"/>
    </svg>
  ),
  registration: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="10" cy="10" r="7"/>
      <path d="M10 3 L10 7 M10 13 L10 17 M3 10 L7 10 M13 10 L17 10"/>
      <rect x="8" y="8" width="4" height="4" fill="currentColor" opacity="0.8"/>
    </svg>
  ),
  met: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 14 Q7 6 10 10 Q13 14 17 6"/>
      <line x1="3" y1="14" x2="17" y2="14"/>
      <circle cx="10" cy="5" r="2"/>
    </svg>
  ),
  fireorder: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <polygon points="10,2 13,8 19,9 14.5,13.5 15.5,19.5 10,16.5 4.5,19.5 5.5,13.5 1,9 7,8"/>
    </svg>
  ),
  sheet: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="2" width="12" height="16" rx="0.5"/>
      <line x1="7" y1="7" x2="13" y2="7"/>
      <line x1="7" y1="10" x2="13" y2="10"/>
      <line x1="7" y1="13" x2="11" y2="13"/>
    </svg>
  ),
  table: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2" y="4" width="16" height="12" rx="0.5"/>
      <line x1="2" y1="8" x2="18" y2="8"/>
      <line x1="8" y1="4" x2="8" y2="16"/>
      <line x1="14" y1="4" x2="14" y2="16"/>
    </svg>
  ),
  expand: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M8 4 L12 10 L8 16"/>
    </svg>
  ),
  collapse: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 4 L8 10 L12 16"/>
    </svg>
  ),
};

const NAV_ITEMS = [
  { id: 'home',         icon: 'dashboard',    label: 'DASHBOARD',     modal: null },
  { id: 'chart',        icon: 'chart',         label: 'FIRING CHART',  modal: 'chart' },
  { id: 'cff',          icon: 'cff',           label: 'CALL FOR FIRE', modal: 'cff' },
  { id: 'registration', icon: 'registration',  label: 'REGISTRATION',  modal: 'registration' },
  { id: 'met',          icon: 'met',           label: 'MET CORRECTION',modal: 'met' },
  { id: 'fireorder',    icon: 'fireorder',     label: 'FIRE ORDER',    modal: 'fireorder', roles: ['ADMIN', 'FDO', 'COMPUTER'] },
  { id: 'sheet',        icon: 'sheet',         label: 'FIRING SHEET',  modal: 'sheet' },
  { id: 'table',        icon: 'table',         label: 'FIRING TABLE',  modal: 'table' },
];

export default function NavSidebar({ activeModal, onOpenModal, userRole }) {
  const [expanded, setExpanded] = useState(false);

  const items = NAV_ITEMS.filter(item =>
    !item.roles || item.roles.includes(userRole)
  );

  return (
    <nav className={`hud-nav no-print${expanded ? ' expanded' : ''}`} style={{ zIndex: 5 }}>
      {items.map((item, idx) => {
        const isActive = item.modal === null
          ? activeModal === null
          : activeModal === item.modal;

        const handleClick = () => {
          if (item.modal === null) {
            onOpenModal(null);
          } else {
            onOpenModal(activeModal === item.modal ? null : item.modal);
          }
        };

        return (
          <React.Fragment key={item.id}>
            {idx === 1 && <div className="hud-nav-divider" />}
            <button
              className={`hud-nav-item${isActive ? ' active' : ''}`}
              onClick={handleClick}
              title={!expanded ? item.label : undefined}
            >
              {Icons[item.icon]}
              {expanded && <span>{item.label}</span>}
              {!expanded && (
                <span className="hud-nav-tooltip">{item.label}</span>
              )}
            </button>
          </React.Fragment>
        );
      })}

      {/* Expand/collapse at bottom */}
      <div style={{ flex: 1 }} />
      <div className="hud-nav-divider" />
      <button
        className="hud-nav-item"
        onClick={() => setExpanded(e => !e)}
        title={expanded ? 'Collapse' : 'Expand'}
      >
        {expanded ? Icons.collapse : Icons.expand}
        {expanded && <span>COLLAPSE</span>}
      </button>
    </nav>
  );
}
