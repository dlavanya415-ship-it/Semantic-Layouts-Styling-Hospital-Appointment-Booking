/**
 * High-resolution performance timing tracker for directory fetch,
 * specialist filtering, and booking validation operations.
 */

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function normalizeOperationName(operation) {
  if (typeof operation !== 'string') {
    return 'unknown_operation';
  }
  const trimmed = operation.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 80) : 'unknown_operation';
}

function normalizeStatus(status) {
  return status === 'error' || status === 'fallback' ? status : 'ok';
}

function safeMeta(meta) {
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
    return {};
  }
  const cleaned = {};
  for (const [key, value] of Object.entries(meta)) {
    if (
      typeof value === 'string' ||
      (typeof value === 'number' && Number.isFinite(value)) ||
      typeof value === 'boolean'
    ) {
      cleaned[key] = typeof value === 'string' ? value.slice(0, 120) : value;
    }
  }
  return cleaned;
}

export function createPerformanceTracker({ maxEntries = 100 } = {}) {
  const limit = Number.isInteger(maxEntries) && maxEntries > 0 ? maxEntries : 100;
  const entries = [];
  const listeners = new Set();
  let counter = 0;

  function notify() {
    const snapshot = entries.slice();
    for (const listener of listeners) {
      try {
        listener(snapshot);
      } catch {
        // Listener errors must never crash instrumentation.
      }
    }
  }

  function record(operation, durationMs, status = 'ok', meta = {}) {
    const safeDuration =
      typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0
        ? Number(durationMs.toFixed(3))
        : 0;

    counter += 1;
    const entry = Object.freeze({
      id: `perf-${counter}`,
      operation: normalizeOperationName(operation),
      durationMs: safeDuration,
      status: normalizeStatus(status),
      timestamp: new Date().toISOString(),
      meta: Object.freeze(safeMeta(meta)),
    });

    entries.unshift(entry);
    if (entries.length > limit) {
      entries.length = limit;
    }
    notify();
    return entry;
  }

  function measureSync(operation, fn, meta = {}) {
    if (typeof fn !== 'function') {
      const entry = record(operation, 0, 'error', { ...safeMeta(meta), reason: 'Non-callable fn' });
      return { result: null, entry, error: new TypeError('Expected a function for measureSync') };
    }

    const start = nowMs();
    try {
      const result = fn();
      const elapsed = Math.max(0, nowMs() - start);
      const entry = record(operation, elapsed, 'ok', meta);
      return { result, entry, error: null };
    } catch (error) {
      const elapsed = Math.max(0, nowMs() - start);
      const entry = record(operation, elapsed, 'error', {
        ...safeMeta(meta),
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      return { result: null, entry, error };
    }
  }

  async function measureAsync(operation, asyncFn, meta = {}) {
    if (typeof asyncFn !== 'function') {
      const entry = record(operation, 0, 'error', { ...safeMeta(meta), reason: 'Non-callable asyncFn' });
      return { result: null, entry, error: new TypeError('Expected a function for measureAsync') };
    }

    const start = nowMs();
    try {
      const result = await asyncFn();
      const elapsed = Math.max(0, nowMs() - start);
      const derivedStatus =
        result && typeof result === 'object' && result.source === 'fallback' ? 'fallback' : 'ok';
      const entry = record(operation, elapsed, derivedStatus, meta);
      return { result, entry, error: null };
    } catch (error) {
      const elapsed = Math.max(0, nowMs() - start);
      const entry = record(operation, elapsed, 'error', {
        ...safeMeta(meta),
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      return { result: null, entry, error };
    }
  }

  function getEntries() {
    return entries.slice();
  }

  function getSummary() {
    const grouped = new Map();
    for (const entry of entries) {
      const current = grouped.get(entry.operation) || {
        operation: entry.operation,
        count: 0,
        totalMs: 0,
        minMs: Infinity,
        maxMs: 0,
        lastMs: entry.durationMs,
        lastStatus: entry.status,
      };
      current.count += 1;
      current.totalMs += entry.durationMs;
      if (entry.durationMs < current.minMs) current.minMs = entry.durationMs;
      if (entry.durationMs > current.maxMs) current.maxMs = entry.durationMs;
      grouped.set(entry.operation, current);
    }

    return Array.from(grouped.values()).map((item) => ({
      operation: item.operation,
      count: item.count,
      lastMs: Number(item.lastMs.toFixed(2)),
      avgMs: Number((item.totalMs / item.count).toFixed(2)),
      minMs: Number(item.minMs.toFixed(2)),
      maxMs: Number(item.maxMs.toFixed(2)),
      lastStatus: item.lastStatus,
    }));
  }

  function clear() {
    entries.length = 0;
    notify();
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    record,
    measureSync,
    measureAsync,
    getEntries,
    getSummary,
    clear,
    subscribe,
  };
}

export const performanceTracker = createPerformanceTracker();
