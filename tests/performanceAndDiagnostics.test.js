import { describe, expect, it } from 'vitest';
import { createPerformanceTracker } from '../src/utils/performanceTracker.js';
import { createDiagnosticLogger } from '../src/utils/diagnosticLogger.js';

describe('performanceTracker', () => {
  it('measures sync and async operations accurately and summarizes timings', async () => {
    const tracker = createPerformanceTracker();

    const syncOut = tracker.measureSync('specialist_filter', () => [1, 2, 3], { dept: 'All' });
    expect(syncOut.result).toEqual([1, 2, 3]);
    expect(syncOut.error).toBeNull();
    expect(syncOut.entry.durationMs).toBeGreaterThanOrEqual(0);

    const asyncOut = await tracker.measureAsync('directory_fetch', async () => {
      await new Promise((r) => setTimeout(r, 8));
      return { source: 'remote' };
    });
    expect(asyncOut.result).toEqual({ source: 'remote' });
    expect(asyncOut.entry.durationMs).toBeGreaterThanOrEqual(0);

    const summary = tracker.getSummary();
    expect(summary).toHaveLength(2);
    expect(summary.map((s) => s.operation)).toContain('specialist_filter');
    expect(summary.map((s) => s.operation)).toContain('directory_fetch');
  });

  it('handles thrown errors, wrong-typed durations, and non-callable functions without crashing', async () => {
    const tracker = createPerformanceTracker();

    const badSync = tracker.measureSync('bad_sync', null);
    expect(badSync.error).toBeInstanceOf(TypeError);
    expect(badSync.entry.status).toBe('error');

    const badAsync = await tracker.measureAsync('bad_async', () => {
      throw new Error('Boom');
    });
    expect(badAsync.error).toBeInstanceOf(Error);
    expect(badAsync.entry.status).toBe('error');

    const malformed = tracker.record(null, NaN, 'unknown', ['not-an-object']);
    expect(malformed.operation).toBe('unknown_operation');
    expect(malformed.durationMs).toBe(0);
    expect(malformed.status).toBe('ok');
    expect(malformed.meta).toEqual({});
  });
});

describe('diagnosticLogger', () => {
  it('logs structured events and never crashes on circular references or wrong types', () => {
    const logger = createDiagnosticLogger();
    const circular = { name: 'node' };
    circular.self = circular;

    const e1 = logger.error({
      code: 'TEST_CIRCULAR',
      source: 'unitTest',
      message: 'Handling circular payload',
      context: { circular, err: new Error('Sample failure'), huge: 'Z'.repeat(1000) },
    });

    expect(e1.level).toBe('error');
    expect(e1.context.circular.self).toBe('[Circular]');
    expect(e1.context.err.message).toBe('Sample failure');

    // Wrong-typed payloads and hostile subscriber must not throw
    logger.subscribe(() => {
      throw new Error('Listener failure');
    });

    expect(() => logger.log('weird-level', null)).not.toThrow();
    expect(() => logger.warn(['array-payload'])).not.toThrow();
    expect(() => logger.info(NaN)).not.toThrow();
    expect(logger.getLogs().length).toBeGreaterThanOrEqual(4);
  });
});
