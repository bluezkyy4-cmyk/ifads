const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeObserverOrder } = require('../src/services/observerOrder');

test('keeps the requested scenario-wide Observer order', () => {
  const result = normalizeObserverOrder(
    [{ id: 'ob-a' }, { id: 'ob-b' }, { id: 'ob-c' }],
    ['ob-c', 'ob-a', 'ob-b'],
  );

  assert.equal(result.ok, true);
  assert.deepEqual(result.ids, ['ob-c', 'ob-a', 'ob-b']);
});

test('appends a concurrently-created Observer without losing it', () => {
  const result = normalizeObserverOrder(
    [{ id: 'ob-a' }, { id: 'ob-b' }, { id: 'ob-new' }],
    ['ob-b', 'ob-a'],
  );

  assert.equal(result.ok, true);
  assert.deepEqual(result.ids, ['ob-b', 'ob-a', 'ob-new']);
  assert.deepEqual(result.missingIds, ['ob-new']);
});

test('rejects duplicate and unknown Observer ids', () => {
  const current = [{ id: 'ob-a' }, { id: 'ob-b' }];

  assert.equal(normalizeObserverOrder(current, ['ob-a', 'ob-a']).ok, false);
  assert.equal(normalizeObserverOrder(current, ['ob-a', 'ob-x']).ok, false);
});
