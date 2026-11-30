export const FDC_YELLOW = Object.freeze({
  50: '#FFFBE6',
  100: '#FFF3B0',
  200: '#FFE56B',
  300: '#FFDC33',
  400: '#FFD400',
  500: '#D9B400',
  600: '#B08F00',
  700: '#806800',
  800: '#594800',
  900: '#332900',
  950: '#1F1900',
});

export const FDC_ON_YELLOW = '#020603';

export const FDC_YELLOW_THEME = Object.freeze({
  night: Object.freeze({
    text: FDC_YELLOW[100],
    value: FDC_YELLOW[200],
    border: FDC_YELLOW[700],
    surface: FDC_YELLOW[950],
    surfaceRaised: FDC_YELLOW[900],
    focus: FDC_YELLOW[300],
    accent: FDC_YELLOW[400],
    accentHover: FDC_YELLOW[300],
    accentPressed: FDC_YELLOW[500],
    onAccent: FDC_ON_YELLOW,
  }),
  day: Object.freeze({
    text: FDC_YELLOW[800],
    value: FDC_YELLOW[700],
    border: FDC_YELLOW[600],
    surface: FDC_YELLOW[50],
    surfaceRaised: FDC_YELLOW[100],
    focus: FDC_YELLOW[700],
    accent: FDC_YELLOW[400],
    accentHover: FDC_YELLOW[300],
    accentPressed: FDC_YELLOW[500],
    onAccent: FDC_ON_YELLOW,
  }),
});

export function currentYellowTheme() {
  if (typeof document === 'undefined') return 'night';
  return document.body?.classList.contains('day') ? 'day' : 'night';
}

export function getYellowPalette(theme = currentYellowTheme()) {
  return FDC_YELLOW_THEME[theme] || FDC_YELLOW_THEME.night;
}

export function yellowWithAlpha(hex, alpha) {
  const value = String(hex).replace('#', '');
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export const FDC_YELLOW_CSS = Object.freeze({
  text: 'var(--fdc-yellow-text)',
  value: 'var(--fdc-yellow-value)',
  border: 'var(--fdc-yellow-border)',
  surface: 'var(--fdc-yellow-surface)',
  surfaceRaised: 'var(--fdc-yellow-surface-raised)',
  focus: 'var(--fdc-yellow-focus)',
  accent: 'var(--fdc-yellow-accent)',
  accentHover: 'var(--fdc-yellow-accent-hover)',
  accentPressed: 'var(--fdc-yellow-accent-pressed)',
  onAccent: 'var(--fdc-on-yellow)',
  glow: 'var(--fdc-yellow-glow)',
  wash: 'var(--fdc-yellow-wash)',
});
