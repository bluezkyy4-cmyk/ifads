import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedPromiseCache } from './sharedPromiseCache.js';

test('shared promise cache deduplicates concurrent and completed reads', async () => {
  const cache = createSharedPromiseCache();
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return { rows: [1, 2, 3] };
  };
  const [first, second] = await Promise.all([cache.load('F1', loader), cache.load('F1', loader)]);
  const third = await cache.load('F1', loader);
  assert.equal(calls, 1);
  assert.equal(first, second);
  assert.equal(second, third);
});

test('shared promise cache evicts failed reads and supports invalidation', async () => {
  const cache = createSharedPromiseCache();
  await assert.rejects(cache.load('F1', async () => { throw new Error('offline'); }));
  assert.equal(await cache.load('F1', async () => 'recovered'), 'recovered');
  cache.clear();
  assert.equal(cache.size, 0);
});

