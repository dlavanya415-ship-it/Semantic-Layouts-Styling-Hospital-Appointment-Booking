import { describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_SPECIALISTS,
  extractDepartments,
  filterSpecialists,
  loadSpecialists,
} from '../src/services/specialistService.js';
import { createPerformanceTracker } from '../src/utils/performanceTracker.js';
import { createDiagnosticLogger } from '../src/utils/diagnosticLogger.js';

describe('specialistService', () => {
  it('loads remote specialists asynchronously and records performance timing', async () => {
    const tracker = createPerformanceTracker();
    const logger = createDiagnosticLogger();
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [
        {
          id: 'spec-1',
          name: 'Dr. Ada Lovelace',
          department: 'Cardiology',
          subspecialty: 'Arrhythmia',
          slotHours: [9, 10, 11],
        },
      ],
    }));

    const result = await loadSpecialists({
      endpoint: '/specialists-seed.json',
      fetchImpl: mockFetch,
      tracker,
      logger,
    });

    expect(result.source).toBe('remote');
    expect(result.error).toBeNull();
    expect(result.specialists).toHaveLength(1);
    expect(result.specialists[0].name).toBe('Dr. Ada Lovelace');
    expect(tracker.getSummary()[0].operation).toBe('directory_fetch');
    expect(logger.getLogs()[0].code).toBe('DIRECTORY_LOADED');
  });

  it('falls back gracefully on network errors, HTTP failures, and malformed JSON', async () => {
    const scenarios = [
      async () => {
        throw new Error('Network offline');
      },
      async () => ({ ok: false, status: 503, json: async () => [] }),
      async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token < in JSON');
        },
      }),
      async () => ({ ok: true, status: 200, json: async () => ({ unexpected: 'object' }) }),
      async () => ({ ok: true, status: 200, json: async () => [] }),
    ];

    for (const fakeFetch of scenarios) {
      const tracker = createPerformanceTracker();
      const logger = createDiagnosticLogger();
      const result = await loadSpecialists({
        endpoint: '/broken.json',
        fetchImpl: fakeFetch,
        tracker,
        logger,
      });

      expect(result.source).toBe('fallback');
      expect(result.specialists.length).toBe(FALLBACK_SPECIALISTS.length);
      expect(typeof result.error).toBe('string');
      expect(logger.getLogs()[0].level).toBe('error');
      expect(logger.getLogs()[0].code).toBe('DIRECTORY_FALLBACK_ACTIVE');
      expect(tracker.getEntries()[0].status).toBe('fallback');
    }
  });

  it('filters specialists safely across normal and edge-case inputs', () => {
    const sample = FALLBACK_SPECIALISTS;

    expect(filterSpecialists(sample, { department: 'Cardiology' })).toHaveLength(1);
    expect(filterSpecialists(sample, { department: 'All', searchQuery: '  spanish ' })).toHaveLength(2);
    expect(filterSpecialists(sample, { department: '   ', searchQuery: '' })).toHaveLength(
      sample.length
    );

    // Wrong types and oversized queries must never throw
    expect(filterSpecialists(null, {})).toEqual([]);
    expect(filterSpecialists({}, { department: 'All' })).toEqual([]);
    expect(filterSpecialists(123, null)).toEqual([]);
    expect(filterSpecialists(sample, null)).toHaveLength(sample.length);
    expect(filterSpecialists(sample, [])).toHaveLength(sample.length);
    expect(filterSpecialists(sample, { department: 99, searchQuery: true })).toHaveLength(
      sample.length
    );
    expect(filterSpecialists(sample, { department: 'All', searchQuery: 'x'.repeat(20000) })).toEqual(
      []
    );
  });

  it('extractDepartments handles non-array inputs safely', () => {
    expect(extractDepartments(null)).toEqual([]);
    expect(extractDepartments({})).toEqual([]);
    expect(extractDepartments(FALLBACK_SPECIALISTS)).toContain('Cardiology');
  });
});
