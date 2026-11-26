const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeFiringPointOrder } = require('../src/services/firingPointOrder');

test('keeps the requested scenario-wide Firing Point order', () => {
  const result = normalizeFiringPointOrder(
    [{ id: 'fp-a' }, { id: 'fp-b' }, { id: 'fp-c' }],
    ['fp-c', 'fp-a', 'fp-b'],
  );

  assert.equal(result.ok, true);
  assert.deepEqual(result.ids, ['fp-c', 'fp-a', 'fp-b']);
});

test('appends a concurrently-created Firing Point without losing it', () => {
  const result = normalizeFiringPointOrder(
    [{ id: 'fp-a' }, { id: 'fp-b' }, { id: 'fp-new' }],
    ['fp-b', 'fp-a'],
  );

  assert.equal(result.ok, true);
  assert.deepEqual(result.ids, ['fp-b', 'fp-a', 'fp-new']);
  assert.deepEqual(result.missingIds, ['fp-new']);
});

test('rejects duplicate and unknown Firing Point ids', () => {
  const current = [{ id: 'fp-a' }, { id: 'fp-b' }];

  assert.equal(normalizeFiringPointOrder(current, ['fp-a', 'fp-a']).ok, false);
  assert.equal(normalizeFiringPointOrder(current, ['fp-a', 'fp-x']).ok, false);
});
