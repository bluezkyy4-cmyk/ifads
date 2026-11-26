export function createSharedPromiseCache() {
  const entries = new Map();
  return {
    load(key, loader) {
      const cacheKey = String(key);
      const existing = entries.get(cacheKey);
      if (existing?.hasData) return Promise.resolve(existing.data);
      if (existing?.promise) return existing.promise;
      const promise = Promise.resolve()
        .then(loader)
        .then((data) => {
          entries.set(cacheKey, { hasData: true, data });
          return data;
        })
        .catch((error) => {
          entries.delete(cacheKey);
          throw error;
        });
      entries.set(cacheKey, { promise });
      return promise;
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}

