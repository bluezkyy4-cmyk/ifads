import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildLazyZDiagramSvg,
  getLazyZModel,
  LAZY_Z_STANDALONE_PALETTE,
  normalizeLegacyLazyZSvg,
} from './lazyZDiagram.js';

const diagramData = {
  dhd: {
    range: 7590,
    el: 605,
    ti: 35.7,
  },
  lazyZ: {
    rangeAtAdjEl: 7730,
    tiAtAdjEl: 35.7,
    totalRangeCorrection: 140,
    totalFuzeCorrection: 0,
  },
};

test('standalone Lazy Z SVG embeds a readable palette without app CSS variables', () => {
  const svg = buildLazyZDiagramSvg(diagramData);

  assert.doesNotMatch(svg, /var\(--/);
  assert.ok(svg.includes(`fill="${LAZY_Z_STANDALONE_PALETTE.surface}"`));
  assert.ok(svg.includes(`fill="${LAZY_Z_STANDALONE_PALETTE.value}"`));
  assert.ok(svg.includes(`stroke="${LAZY_Z_STANDALONE_PALETTE.line}"`));
  assert.ok(svg.includes(`fill="${LAZY_Z_STANDALONE_PALETTE.label}"`));
  assert.match(svg, />7590<|>7590\.0</);
  assert.match(svg, />7730<|>7730\.0</);
  assert.match(svg, />ΔRG \+140<|>ΔRG \+140\.0</);
});

test('transfer consumers can request a compact missing-value marker without changing legacy defaults', () => {
  const compact = getLazyZModel({ dhd: { range: 7590, ti: 34.8 }, lazyZ: {} }, { missingValue: '—' });
  const legacy = getLazyZModel({ dhd: { range: 7590, ti: 34.8 }, lazyZ: {} });

  assert.equal(compact.adjEl, '—');
  assert.equal(compact.rangeAtAdjEl, '—');
  assert.equal(compact.rangeDiff, '—');
  assert.equal(legacy.adjEl, 'adj Elev');
  assert.equal(legacy.rangeAtAdjEl, 'Range At adj Elev');
});

test('legacy Lazy Z SVG replaces unresolved theme variables and low-contrast colors', () => {
  const legacySvg = '<svg><text fill="var(--fdc-yellow-accent)">7590</text><text fill="rgb(255, 229, 107)">7730</text><line stroke="#2b6f93"/><line stroke="#67E8F9"/><text fill="#e5e7eb">ΔRG +140</text><text fill="#F1F7EF">ΔTI 0</text><text fill="var(--unknown-token)">fallback</text></svg>';
  const normalized = normalizeLegacyLazyZSvg(legacySvg);

  assert.doesNotMatch(normalized, /var\(--/);
  assert.ok(normalized.includes(LAZY_Z_STANDALONE_PALETTE.value));
  assert.ok(normalized.includes(LAZY_Z_STANDALONE_PALETTE.line));
  assert.ok(normalized.includes(LAZY_Z_STANDALONE_PALETTE.label));
  assert.doesNotMatch(normalized, /rgb\(255, 229, 107\)|#67E8F9|#F1F7EF/);
});
