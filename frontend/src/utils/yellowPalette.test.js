import test from 'node:test';
import assert from 'node:assert/strict';
import { FDC_ON_YELLOW, FDC_YELLOW, FDC_YELLOW_THEME } from '../styles/yellowPalette.js';

function rgb(hex) {
  const value = hex.slice(1);
  return [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16));
}

function luminance(hex) {
  const channel = rgb(hex).map((value) => {
    const normalized = value / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return (0.2126 * channel[0]) + (0.7152 * channel[1]) + (0.0722 * channel[2]);
}

function contrast(foreground, background) {
  const light = Math.max(luminance(foreground), luminance(background));
  const dark = Math.min(luminance(foreground), luminance(background));
  return (light + 0.05) / (dark + 0.05);
}

function hue(hex) {
  const [r, g, b] = rgb(hex).map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (!delta) return 0;
  const raw = max === r
    ? ((g - b) / delta) % 6
    : max === g
      ? ((b - r) / delta) + 2
      : ((r - g) / delta) + 4;
  return (raw * 60 + 360) % 360;
}

test('yellow scale keeps the approved exact tones', () => {
  assert.deepEqual(FDC_YELLOW, {
    50: '#FFFBE6', 100: '#FFF3B0', 200: '#FFE56B', 300: '#FFDC33',
    400: '#FFD400', 500: '#D9B400', 600: '#B08F00', 700: '#806800',
    800: '#594800', 900: '#332900', 950: '#1F1900',
  });
  assert.equal(FDC_ON_YELLOW, '#020603');
});

test('semantic text and CTA pairs meet WCAG AA contrast', () => {
  assert.ok(contrast(FDC_YELLOW_THEME.night.text, '#070D05') >= 4.5);
  assert.ok(contrast(FDC_YELLOW_THEME.day.text, '#FFFDF5') >= 4.5);
  assert.ok(contrast(FDC_YELLOW_THEME.night.accent, FDC_ON_YELLOW) >= 4.5);
  assert.ok(contrast(FDC_YELLOW_THEME.day.accent, FDC_ON_YELLOW) >= 4.5);
});

test('yellow accent remains visually separate from the success green', () => {
  const delta = Math.abs(hue(FDC_YELLOW[400]) - hue('#ACF03E'));
  assert.ok(Math.min(delta, 360 - delta) >= 30);
});
