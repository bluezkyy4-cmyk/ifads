import test from 'node:test';
import assert from 'node:assert/strict';
import { createRefreshQueue } from './refreshQueue.js';

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

test('batches rapid requests and deduplicates event ids', async () => {
  let loads = 0;
  let receivedMeta = [];
  const queue = createRefreshQueue(async (meta) => {
    loads += 1;
    receivedMeta = meta;
  }, { batchMs: 10 });
  const first = queue.request({ eventId: 'evt-1' });
  const duplicate = queue.request({ eventId: 'evt-1' });
  const second = queue.request({ eventId: 'evt-2' });
  await Promise.all([first, duplicate, second]);
  assert.equal(loads, 1);
  assert.deepEqual(receivedMeta.map((item) => item.eventId), ['evt-1', 'evt-2']);
  queue.dispose();
});

test('runs one follow-up load when an event arrives during an in-flight load', async () => {
  let loads = 0;
  let releaseFirst;
  const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
  const queue = createRefreshQueue(async () => {
    loads += 1;
    if (loads === 1) await firstGate;
  }, { batchMs: 5 });

  const first = queue.request({ eventId: 'evt-a' }, { immediate: true });
  await wait(5);
  const followUp = queue.request({ eventId: 'evt-b' });
  releaseFirst();
  await Promise.all([first, followUp]);
  assert.equal(loads, 2);
  queue.dispose();
});

