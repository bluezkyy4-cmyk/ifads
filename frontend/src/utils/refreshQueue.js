const DEFAULT_BATCH_MS = 120;
const DEFAULT_EVENT_TTL_MS = 30_000;

export function createRefreshQueue(loader, options = {}) {
  const batchMs = Number.isFinite(options.batchMs) ? options.batchMs : DEFAULT_BATCH_MS;
  const eventTtlMs = Number.isFinite(options.eventTtlMs) ? options.eventTtlMs : DEFAULT_EVENT_TTL_MS;
  const seenEventIds = new Map();
  let timer = null;
  let inFlight = false;
  let pending = false;
  let disposed = false;
  let waiters = [];
  let pendingMeta = [];

  function pruneEvents(now = Date.now()) {
    seenEventIds.forEach((seenAt, eventId) => {
      if (now - seenAt > eventTtlMs) seenEventIds.delete(eventId);
    });
  }

  function isDuplicate(eventId) {
    if (!eventId) return false;
    const key = String(eventId);
    const now = Date.now();
    pruneEvents(now);
    if (seenEventIds.has(key)) return true;
    seenEventIds.set(key, now);
    return false;
  }

  function settle(batch, result, error) {
    batch.forEach(({ resolve, reject }) => {
      if (error) reject(error);
      else resolve(result);
    });
  }

  async function run() {
    timer = null;
    if (disposed || inFlight || !pending) return;
    pending = false;
    inFlight = true;
    const batch = waiters;
    const batchMeta = pendingMeta;
    waiters = [];
    pendingMeta = [];
    try {
      const result = await loader(batchMeta);
      settle(batch, result, null);
    } catch (error) {
      settle(batch, null, error);
    } finally {
      inFlight = false;
      if (!disposed && pending) {
        timer = setTimeout(run, batchMs);
      }
    }
  }

  function request(meta = {}, requestOptions = {}) {
    if (disposed) return Promise.resolve(null);
    if (isDuplicate(meta.eventId)) return Promise.resolve(null);
    pending = true;
    pendingMeta.push(meta);
    const promise = new Promise((resolve, reject) => waiters.push({ resolve, reject }));
    if (!inFlight && !timer) {
      timer = setTimeout(run, requestOptions.immediate ? 0 : batchMs);
    }
    return promise;
  }

  function dispose() {
    disposed = true;
    pending = false;
    if (timer) clearTimeout(timer);
    timer = null;
    settle(waiters, null, null);
    waiters = [];
    pendingMeta = [];
    seenEventIds.clear();
  }

  return {
    request,
    dispose,
    getState: () => ({ inFlight, pending, disposed }),
  };
}

