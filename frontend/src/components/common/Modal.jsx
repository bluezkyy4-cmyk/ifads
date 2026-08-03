import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

// variant: 'hud-right' | 'hud-center' | 'hud-fullscreen'
// position (legacy): 'right' | 'center' — mapped to variant if variant not provided
export default function Modal({
  open, onClose, title, children,
  position = 'center',
  variant,
  panelClassName = '', panelStyle = {},
  showBackdrop = true,
  headerContent = null, headerActions = null,
}) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!open) return null;

  // Resolve variant
  const v = variant || (position === 'right' ? 'hud-right' : 'hud-center');

  const shellClass =
    v === 'hud-right'      ? 'fixed inset-0 z-50 flex items-stretch justify-end' :
    v === 'hud-fullscreen' ? 'fixed inset-0 z-50 flex items-stretch justify-stretch' :
                             'fixed inset-0 z-50 flex items-center justify-center';

  const panelBase =
    v === 'hud-right'      ? 'relative z-10 h-full w-full max-w-2xl flex flex-col' :
    v === 'hud-fullscreen' ? 'relative z-10 w-full h-full flex flex-col' :
                             'relative z-10 w-full max-w-2xl mx-4 max-h-[92vh] flex flex-col';

  const animClass =
    v === 'hud-right'      ? 'hud-anim-right' :
    v === 'hud-fullscreen' ? 'hud-anim-full' :
                             'hud-anim-center';

  return createPortal(
    <div className={shellClass}>
      {showBackdrop && (
        <div
          className="absolute inset-0 bg-black/80 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}
      {/* Panel */}
      <div
        className={`hud-modal-bg ${animClass} ${panelBase} ${panelClassName}`.trim()}
        style={{
          border: '1px solid rgba(42,61,28,0.65)',
          boxShadow: '0 0 40px rgba(74,99,32,0.20), 0 0 0 1px rgba(196,151,42,0.10), inset 0 0 60px rgba(0,0,0,0.25)',
          ...panelStyle,
        }}
      >
        {/* Corner brackets */}
        <div style={{ position:'absolute', top:-1, left:-1, width:16, height:16,
          borderTop:'2px solid #C4972A', borderLeft:'2px solid #C4972A', pointerEvents:'none', zIndex:3 }} />
        <div style={{ position:'absolute', top:-1, right:-1, width:16, height:16,
          borderTop:'2px solid #C4972A', borderRight:'2px solid #C4972A', pointerEvents:'none', zIndex:3 }} />
        <div style={{ position:'absolute', bottom:-1, left:-1, width:16, height:16,
          borderBottom:'2px solid #C4972A', borderLeft:'2px solid #C4972A', pointerEvents:'none', zIndex:3 }} />
        <div style={{ position:'absolute', bottom:-1, right:-1, width:16, height:16,
          borderBottom:'2px solid #C4972A', borderRight:'2px solid #C4972A', pointerEvents:'none', zIndex:3 }} />

        {/* Scanline */}
        <div style={{
          position:'absolute', inset:0, pointerEvents:'none', zIndex:0,
          background:'repeating-linear-gradient(0deg,transparent,transparent 3px,rgba(0,0,0,0.04) 3px,rgba(0,0,0,0.04) 4px)',
        }} />

        {/* Header */}
        <div
          className="relative z-[1] flex items-center justify-between px-4 py-2.5 flex-shrink-0"
          style={{ borderBottom: '1px solid rgba(196,151,42,0.25)', background: 'rgba(0,0,0,0.20)' }}
        >
          <div className="min-w-0 flex-1">
            {headerContent || (
              <span className="font-condensed text-label tracking-widest uppercase text-fdc-yellow">
                ▶ {title}
              </span>
            )}
          </div>
          <div className="ml-3 flex items-center gap-2 flex-shrink-0">
            {headerActions}
            <button
              onClick={onClose}
              className="text-fdc-muted hover:text-fdc-amber text-base leading-none px-1 transition-colors"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="relative z-[1] overflow-y-auto flex-1">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
