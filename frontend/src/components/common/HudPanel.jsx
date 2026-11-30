export function HudPanel({ children, className = '', title, actions, scanline = false }) {
  return (
    <div className={`hud-panel${scanline ? ' hud-scanline' : ''} ${className}`}>
      <div className="hud-panel-corners" />
      <div className="hud-panel-corners-br" />
      {title && (
        <div className="panel-header flex items-center justify-between px-3 py-1.5 border-b border-fdc-border/40">
          <span className="font-condensed text-label tracking-widest text-fdc-neon-yellow">▶ {title}</span>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}
