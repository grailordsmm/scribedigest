type Entry<T> = { data?: T; storedAt: number; expiresAt: number; pending?: Promise<T> };

export function createReportCache<T>(maxEntries = 128) {
  const entries = new Map<string, Entry<T>>();

  return async function cached(key: string, ttl: number, refresh: boolean, load: () => Promise<T>) {
    const now = Date.now();
    const prior = entries.get(key);
    if (prior?.pending) return prior.pending;
    if (prior?.data && prior.expiresAt > now && (!refresh || now - prior.storedAt < 30_000)) {
      entries.delete(key);
      entries.set(key, prior);
      return prior.data;
    }
    const entry: Entry<T> = prior ?? { storedAt: 0, expiresAt: 0 };
    entry.pending = Promise.resolve().then(load).then(data => {
      entry.data = data;
      entry.storedAt = Date.now();
      entry.expiresAt = entry.storedAt + ttl;
      return data;
    }).finally(() => {
      delete entry.pending;
      if (entry.data === undefined) entries.delete(key);
    });
    entries.delete(key);
    entries.set(key, entry);
    if (entries.size > maxEntries) {
      for (const [oldKey, oldEntry] of entries) {
        if (oldKey !== key && !oldEntry.pending) entries.delete(oldKey);
        if (entries.size <= maxEntries) break;
      }
    }
    return entry.pending;
  };
}
