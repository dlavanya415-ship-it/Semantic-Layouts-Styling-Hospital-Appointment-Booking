/**
 * Non-crashing structured diagnostic logger.
 * Safely serializes arbitrary errors, circular references, and unexpected types.
 */

const VALID_LEVELS = new Set(['info', 'warn', 'error']);

function sanitizeString(value, fallback = '', maxLen = 240) {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return fallback;
  }
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}…` : trimmed;
}

function safeSerializeContext(input, depth = 0, seen = new WeakSet()) {
  if (input === null || input === undefined) {
    return null;
  }
  if (typeof input === 'string') {
    return input.length > 240 ? `${input.slice(0, 240)}…` : input;
  }
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : String(input);
  }
  if (typeof input === 'boolean') {
    return input;
  }
  if (input instanceof Error) {
    return {
      name: input.name || 'Error',
      message: sanitizeString(input.message, 'Unknown error', 240),
    };
  }
  if (typeof input === 'function' || typeof input === 'symbol' || typeof input === 'bigint') {
    return String(input);
  }
  if (typeof input === 'object') {
    if (seen.has(input)) {
      return '[Circular]';
    }
    if (depth >= 3) {
      return '[Truncated]';
    }
    seen.add(input);
    if (Array.isArray(input)) {
      return input.slice(0, 10).map((item) => safeSerializeContext(item, depth + 1, seen));
    }
    const output = {};
    const entries = Object.entries(input).slice(0, 12);
    for (const [key, val] of entries) {
      output[String(key).slice(0, 60)] = safeSerializeContext(val, depth + 1, seen);
    }
    return output;
  }
  return String(input);
}

export function createDiagnosticLogger({ maxLogs = 80, mirrorToConsole = false } = {}) {
  const limit = Number.isInteger(maxLogs) && maxLogs > 0 ? maxLogs : 80;
  const logs = [];
  const listeners = new Set();
  let seq = 0;

  function notify() {
    const snapshot = logs.slice();
    for (const listener of listeners) {
      try {
        listener(snapshot);
      } catch {
        // Never allow observer exceptions to crash the application.
      }
    }
  }

  function log(level, payload = {}) {
    try {
      const normalizedLevel = VALID_LEVELS.has(level) ? level : 'info';
      const safePayload =
        payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : { message: String(payload) };

      seq += 1;
      const entry = Object.freeze({
        id: `diag-${seq}`,
        timestamp: new Date().toISOString(),
        level: normalizedLevel,
        code: sanitizeString(safePayload.code, 'CLINIC_EVENT', 64),
        source: sanitizeString(safePayload.source, 'system', 64),
        message: sanitizeString(safePayload.message, 'Diagnostic event recorded.', 240),
        context: safeSerializeContext(safePayload.context ?? null),
      });

      logs.unshift(entry);
      if (logs.length > limit) {
        logs.length = limit;
      }

      if (mirrorToConsole && typeof console !== 'undefined') {
        const method = normalizedLevel === 'error' ? 'error' : normalizedLevel === 'warn' ? 'warn' : 'info';
        if (typeof console[method] === 'function') {
          console[method](`[${entry.code}] ${entry.message}`, entry.context);
        }
      }

      notify();
      return entry;
    } catch {
      return null;
    }
  }

  return {
    log,
    info(payload) {
      return log('info', payload);
    },
    warn(payload) {
      return log('warn', payload);
    },
    error(payload) {
      return log('error', payload);
    },
    getLogs() {
      return logs.slice();
    },
    clear() {
      logs.length = 0;
      notify();
    },
    subscribe(listener) {
      if (typeof listener !== 'function') {
        return () => {};
      }
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const diagnosticLogger = createDiagnosticLogger();
