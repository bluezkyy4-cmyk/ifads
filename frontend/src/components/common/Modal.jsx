import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const ModalHeaderSlotContext = createContext(null);

export function useModalHeaderSlot() {
  return useContext(ModalHeaderSlotContext);
}

const openModalStack = [];
let savedBodyOverflow = [];

function lockBodyScroll(token) {
  if (openModalStack.length === 0) {
    const style = document.body.style;
    savedBodyOverflow = Array.from({ length: style.length }, (_, index) => style.item(index))
      .filter((name) => ['overflow', 'overflow-x', 'overflow-y'].includes(name))
      .map((name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)]);
    style.setProperty('overflow', 'hidden');
  }
  openModalStack.push(token);
}

function unlockBodyScroll(token) {
  const index = openModalStack.indexOf(token);
  if (index === -1) return;
  openModalStack.splice(index, 1);
  if (openModalStack.length === 0) {
    const style = document.body.style;
    ['overflow', 'overflow-x', 'overflow-y'].forEach((name) => style.removeProperty(name));
    savedBodyOverflow.forEach(([name, value, priority]) => style.setProperty(name, value, priority));
    savedBodyOverflow = [];
  }
}

function getFocusableElements(panel) {
  return Array.from(panel.querySelectorAll(
    'a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable="true"]',
  )).filter((element) => (
    element.tabIndex >= 0
    && !element.matches(':disabled')
    && !element.closest('[hidden], [inert], [aria-hidden="true"]')
    && element.getClientRects().length > 0
    && getComputedStyle(element).visibility !== 'hidden'
  ));
}

export function useModalSurface({ open, onClose, panelRef, accessible = true }) {
  const tokenRef = useRef({});
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const token = tokenRef.current;
    const panel = panelRef.current;
    const returnFocus = document.activeElement;
    lockBodyScroll(token);

    if (!accessible || !panel) return () => unlockBodyScroll(token);

    const isTopModal = () => openModalStack[openModalStack.length - 1] === token;
    const focusFirst = () => {
      const focusable = getFocusableElements(panel);
      const preferred = focusable.find((element) => element.matches('[autofocus], [data-modal-autofocus]'));
      (preferred || focusable[0] || panel).focus({ preventScroll: true });
    };
    const handleKeyDown = (event) => {
      if (!isTopModal() || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusableElements(panel);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
      } else if (!panel.contains(document.activeElement) || document.activeElement === panel) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    const handleFocusIn = (event) => {
      if (isTopModal() && !panel.contains(event.target)) focusFirst();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);
    focusFirst();

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
      unlockBodyScroll(token);
      if (returnFocus?.isConnected && typeof returnFocus.focus === 'function') {
        returnFocus.focus({ preventScroll: true });
      }
    };
  }, [open, accessible, panelRef]);
}

// variant: 'hud-right' | 'hud-center' | 'hud-fullscreen'
// position (legacy): 'right' | 'center' — mapped to variant if variant not provided
export default function Modal({
  open, onClose, title, children,
  position = 'center',
  variant,
  panelClassName = '', panelStyle = {},
  showBackdrop = true,
  headerContent = null, headerActions = null,
  accessible = false, ariaLabel,
  bodyClassName = '',
  dismissOnPanelClick = false,
}) {
  const panelRef = useRef(null);
  const titleId = useId();
  const [headerSlot, setHeaderSlot] = useState(null);
  const setHeaderSlotRef = useCallback((node) => setHeaderSlot(node), []);
  useModalSurface({ open, onClose, panelRef, accessible });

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
    <ModalHeaderSlotContext.Provider value={headerSlot}>
    <div className={shellClass}>
      {showBackdrop && (
        <div
          className="absolute inset-0 bg-black/80 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}
      {/* Panel */}
      <div
        ref={panelRef}
        role={accessible ? 'dialog' : undefined}
        aria-modal={accessible ? true : undefined}
        aria-label={accessible ? ariaLabel : undefined}
        aria-labelledby={accessible && !ariaLabel ? titleId : undefined}
        tabIndex={accessible ? -1 : undefined}
        className={`hud-modal-bg ${animClass} ${panelBase} ${dismissOnPanelClick ? 'cursor-pointer' : ''} ${panelClassName}`.trim()}
        onClick={dismissOnPanelClick ? onClose : undefined}
        style={{
          border: '1px solid var(--hud-modal-frame-border, rgba(42,61,28,0.65))',
          boxShadow: '0 0 40px var(--hud-modal-glow, rgba(74,99,32,0.20)), 0 0 0 1px var(--hud-modal-accent, var(--fdc-yellow-border)), inset 0 0 60px rgba(0,0,0,0.25)',
          ...panelStyle,
        }}
      >
        {/* Corner brackets */}
        <div style={{ position:'absolute', top:-1, left:-1, width:16, height:16,
          borderTop:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', borderLeft:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', pointerEvents:'none', zIndex:3 }} />
        <div style={{ position:'absolute', top:-1, right:-1, width:16, height:16,
          borderTop:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', borderRight:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', pointerEvents:'none', zIndex:3 }} />
        <div style={{ position:'absolute', bottom:-1, left:-1, width:16, height:16,
          borderBottom:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', borderLeft:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', pointerEvents:'none', zIndex:3 }} />
        <div style={{ position:'absolute', bottom:-1, right:-1, width:16, height:16,
          borderBottom:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', borderRight:'2px solid var(--hud-modal-accent, var(--fdc-yellow-border))', pointerEvents:'none', zIndex:3 }} />

        {/* Scanline */}
        <div style={{
          position:'absolute', inset:0, pointerEvents:'none', zIndex:0,
          background:'repeating-linear-gradient(0deg,transparent,transparent 3px,rgba(0,0,0,0.04) 3px,rgba(0,0,0,0.04) 4px)',
        }} />

        {/* Header */}
        <div
          className="hud-modal-header relative z-[1] flex items-center justify-between px-4 py-2.5 flex-shrink-0"
          style={{ borderBottom: '1px solid var(--hud-modal-accent, var(--fdc-yellow-border))', background: 'var(--hud-modal-header-bg, rgba(0,0,0,0.20))' }}
        >
          <div id={accessible ? titleId : undefined} className="hud-modal-header-title min-w-0 flex-1">
            {headerContent || (
              <span className="font-condensed text-label tracking-widest uppercase text-fdc-yellow-text" style={{ color: 'var(--hud-modal-title, var(--fdc-yellow-text))' }}>
                ▶ {title}
              </span>
            )}
          </div>
          <div ref={setHeaderSlotRef} className="hud-modal-header-slot min-w-0" />
          <div className="hud-modal-header-actions ml-3 flex items-center gap-2 flex-shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onClose?.();
              }}
              className={`text-fdc-muted hover:text-fdc-yellow-text text-base leading-none px-1 transition-colors ${accessible ? 'min-h-11 min-w-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fdc-yellow-focus' : ''}`.trim()}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className={`relative z-[1] overflow-y-auto flex-1 ${bodyClassName}`.trim()}>
          {children}
        </div>
      </div>
    </div>
    </ModalHeaderSlotContext.Provider>,
    document.body
  );
}
