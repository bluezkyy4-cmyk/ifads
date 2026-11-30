import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAlternatingTargetTones,
  buildUnitActivityParams,
  formatUnitActivityTimestamp,
  unitActivityEventMatchesScope,
} from './unitActivityLog.js';

test('formats server timestamp to Bangkok seconds', () => {
  assert.equal(formatUnitActivityTimestamp('2026-11-18T08:04:05.000Z'), '18/11/2026 15:04:05');
});

test('alternates target color only when the visible target group changes', () => {
  assert.deepEqual(buildAlternatingTargetTones([
    { targetLabel: 'AA1044' },
    { targetLabel: 'AA1044' },
    { targetLabel: '—' },
    { targetLabel: 'AA1031' },
    { targetLabel: 'AA1031' },
    { targetLabel: 'AA1044' },
  ]), ['yellow-accent', 'yellow-accent', 'neutral', 'cyan', 'cyan', 'yellow-accent']);
});

test('realtime metadata matches all, system and unit scopes', () => {
  const event = { unitIds: ['u1'], unscoped: false };
  assert.equal(unitActivityEventMatchesScope(event, 'all'), true);
  assert.equal(unitActivityEventMatchesScope(event, 'u1'), true);
  assert.equal(unitActivityEventMatchesScope(event, 'u2'), false);
  assert.equal(unitActivityEventMatchesScope({ unitIds: [], unscoped: true }, 'system'), true);
});

test('builds backend search and cursor query', () => {
  assert.deepEqual(buildUnitActivityParams({ scope: 'u1', search: ' AA1031 ', cursor: 'next', limit: 50 }), {
    limit: 50,
    unitId: 'u1',
    q: 'AA1031',
    cursor: 'next',
  });
});
