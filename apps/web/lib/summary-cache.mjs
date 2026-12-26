// Shared only within a server instance. The caller supplies the persistent success cache.
export function createSummaryReader(read, now = Date.now) {
  const inFlight = new Map();
  const retryAt = new Map();
  return async function readSummary(key, doc) {
    if (inFlight.has(key)) return inFlight.get(key);
    if (retryAt.get(key) > now() || inFlight.size >= 6) return null;
    retryAt.delete(key);
    const promise = Promise.resolve()
      .then(() => read(key, doc))
      .catch((error) => {
        retryAt.set(key, now() + 60000);
        throw error;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  };
}
