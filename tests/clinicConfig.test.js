import { describe, expect, it } from 'vitest';
import { DEFAULT_CLINIC_CONFIG, resolveClinicConfig } from '../src/config/clinicConfig.js';

describe('resolveClinicConfig', () => {
  it('resolves valid externalized VITE_* environment variables', () => {
    const cfg = resolveClinicConfig({
      VITE_HOSPITAL_NAME: '  St. Jude Regional Pavilion  ',
      VITE_SPECIALISTS_ENDPOINT: 'https://api.example.org/specialists.json',
      VITE_DEFAULT_DEPARTMENT: 'Cardiology',
      VITE_MAX_PATIENT_NAME_LEN: '100',
      VITE_MAX_NOTES_LEN: '500',
      VITE_MIN_LEAD_DAYS: '1',
      VITE_MAX_LEAD_DAYS: '60',
      VITE_BOOKING_START_HOUR: '7',
      VITE_BOOKING_END_HOUR: '19',
      VITE_TOAST_DURATION_MS: '5500',
    });

    expect(cfg).toEqual({
      hospitalName: 'St. Jude Regional Pavilion',
      specialistsEndpoint: 'https://api.example.org/specialists.json',
      defaultDepartment: 'Cardiology',
      maxPatientNameLen: 100,
      maxNotesLen: 500,
      minLeadDays: 1,
      maxLeadDays: 60,
      bookingStartHour: 7,
      bookingEndHour: 19,
      toastDurationMs: 5500,
    });
    expect(Object.isFrozen(cfg)).toBe(true);
  });

  it('falls back safely when envSource itself is wrong-typed or null', () => {
    expect(resolveClinicConfig(null)).toEqual(DEFAULT_CLINIC_CONFIG);
    expect(resolveClinicConfig(undefined)).toEqual(DEFAULT_CLINIC_CONFIG);
    expect(resolveClinicConfig([])).toEqual(DEFAULT_CLINIC_CONFIG);
    expect(resolveClinicConfig('invalid')).toEqual(DEFAULT_CLINIC_CONFIG);
    expect(resolveClinicConfig(true)).toEqual(DEFAULT_CLINIC_CONFIG);
    expect(resolveClinicConfig(NaN)).toEqual(DEFAULT_CLINIC_CONFIG);
  });

  it('rejects empty, whitespace, oversized, and unsafe string settings', () => {
    const cfg = resolveClinicConfig({
      VITE_HOSPITAL_NAME: '   ',
      VITE_SPECIALISTS_ENDPOINT: 'javascript:alert(1)',
      VITE_DEFAULT_DEPARTMENT: 'X'.repeat(200),
    });

    expect(cfg.hospitalName).toBe(DEFAULT_CLINIC_CONFIG.hospitalName);
    expect(cfg.specialistsEndpoint).toBe(DEFAULT_CLINIC_CONFIG.specialistsEndpoint);
    expect(cfg.defaultDepartment).toBe(DEFAULT_CLINIC_CONFIG.defaultDepartment);
  });

  it('rejects wrong types, NaN, booleans, arrays, objects, and non-integers for numeric settings', () => {
    const cfg = resolveClinicConfig({
      VITE_MAX_PATIENT_NAME_LEN: null,
      VITE_MAX_NOTES_LEN: ['400'],
      VITE_MIN_LEAD_DAYS: { value: 2 },
      VITE_MAX_LEAD_DAYS: true,
      VITE_BOOKING_START_HOUR: NaN,
      VITE_BOOKING_END_HOUR: '14.5',
      VITE_TOAST_DURATION_MS: Infinity,
    });

    expect(cfg).toEqual(DEFAULT_CLINIC_CONFIG);
  });

  it('normalizes out-of-range and inverted min/max bounds safely', () => {
    const outOfRange = resolveClinicConfig({
      VITE_MAX_PATIENT_NAME_LEN: '3',
      VITE_MAX_NOTES_LEN: '999999',
      VITE_MIN_LEAD_DAYS: '-5',
      VITE_MAX_LEAD_DAYS: '10000',
      VITE_BOOKING_START_HOUR: '25',
      VITE_BOOKING_END_HOUR: '-1',
      VITE_TOAST_DURATION_MS: '50',
    });
    expect(outOfRange).toEqual(DEFAULT_CLINIC_CONFIG);

    const inverted = resolveClinicConfig({
      VITE_MIN_LEAD_DAYS: '30',
      VITE_MAX_LEAD_DAYS: '10',
      VITE_BOOKING_START_HOUR: '18',
      VITE_BOOKING_END_HOUR: '9',
    });
    expect(inverted.minLeadDays).toBe(DEFAULT_CLINIC_CONFIG.minLeadDays);
    expect(inverted.maxLeadDays).toBe(DEFAULT_CLINIC_CONFIG.maxLeadDays);
    expect(inverted.bookingStartHour).toBe(DEFAULT_CLINIC_CONFIG.bookingStartHour);
    expect(inverted.bookingEndHour).toBe(DEFAULT_CLINIC_CONFIG.bookingEndHour);
  });
});
