import { describe, expect, it } from 'vitest';
import { resolveClinicConfig } from '../src/config/clinicConfig.js';
import { FALLBACK_SPECIALISTS } from '../src/services/specialistService.js';
import {
  addDaysToDateString,
  parseCalendarDateUTC,
  parseStrictHour,
  validateBookingInput,
} from '../src/utils/bookingValidator.js';

const TEST_CONFIG = resolveClinicConfig({
  VITE_MAX_PATIENT_NAME_LEN: '40',
  VITE_MAX_NOTES_LEN: '120',
  VITE_MIN_LEAD_DAYS: '1',
  VITE_MAX_LEAD_DAYS: '30',
  VITE_BOOKING_START_HOUR: '8',
  VITE_BOOKING_END_HOUR: '18',
});

const REF_DATE = '2026-12-10';
const VALID_DATE = addDaysToDateString(REF_DATE, 2);

function makeValidPayload(overrides = {}) {
  return {
    patientName: '  Maya   Alvarez  ',
    patientEmail: '  Maya.Alvarez@Example.com ',
    patientPhone: '+1 (555) 234-8910',
    department: 'Cardiology',
    specialistId: 'spec-card-01',
    appointmentDate: VALID_DATE,
    appointmentHour: '10',
    notes: '  Annual cardiology follow-up.  ',
    ...overrides,
  };
}

describe('validateBookingInput', () => {
  it('accepts and normalizes a valid booking payload', () => {
    const res = validateBookingInput(makeValidPayload(), TEST_CONFIG, {
      specialists: FALLBACK_SPECIALISTS,
      referenceDate: REF_DATE,
    });

    expect(res.valid).toBe(true);
    expect(res.errors).toEqual({});
    expect(res.sanitized).toEqual({
      patientName: 'Maya Alvarez',
      patientEmail: 'maya.alvarez@example.com',
      patientPhone: '+1 (555) 234-8910',
      department: 'Cardiology',
      specialistId: 'spec-card-01',
      specialistName: 'Dr. Elena Vance',
      room: 'Pavilion B · Suite 402',
      appointmentDate: VALID_DATE,
      appointmentHour: 10,
      notes: 'Annual cardiology follow-up.',
    });
  });

  it('rejects empty and whitespace-only inputs across required fields', () => {
    const res = validateBookingInput(
      makeValidPayload({
        patientName: '   ',
        patientEmail: '\t\n ',
        patientPhone: '   ',
        department: '',
        specialistId: '  ',
        appointmentDate: '   ',
        appointmentHour: '   ',
      }),
      TEST_CONFIG,
      { specialists: FALLBACK_SPECIALISTS, referenceDate: REF_DATE }
    );

    expect(res.valid).toBe(false);
    expect(res.errors.patientName).toBeDefined();
    expect(res.errors.patientEmail).toBeDefined();
    expect(res.errors.patientPhone).toBeDefined();
    expect(res.errors.department).toBeDefined();
    expect(res.errors.specialistId).toBeDefined();
    expect(res.errors.appointmentDate).toBeDefined();
    expect(res.errors.appointmentHour).toBeDefined();
  });

  it('rejects oversized strings and out-of-range dates/hours', () => {
    const res = validateBookingInput(
      makeValidPayload({
        patientName: 'A'.repeat(200),
        patientEmail: `${'x'.repeat(250)}@example.com`,
        patientPhone: '12345678901234567890',
        appointmentDate: addDaysToDateString(REF_DATE, 45),
        appointmentHour: 22,
        notes: 'N'.repeat(1000),
      }),
      TEST_CONFIG,
      { specialists: FALLBACK_SPECIALISTS, referenceDate: REF_DATE }
    );

    expect(res.valid).toBe(false);
    expect(res.errors.patientName).toMatch(/40/);
    expect(res.errors.patientEmail).toBeDefined();
    expect(res.errors.patientPhone).toBeDefined();
    expect(res.errors.appointmentDate).toMatch(/between 1 and 30/);
    expect(res.errors.appointmentHour).toMatch(/between 08:00 and 18:00/);
    expect(res.errors.notes).toMatch(/120/);
  });

  it('rejects impossible calendar dates and lead days below minimum', () => {
    expect(parseCalendarDateUTC('2026-02-30')).toBeNull();
    expect(parseCalendarDateUTC('2026-13-01')).toBeNull();

    const res = validateBookingInput(
      makeValidPayload({
        appointmentDate: REF_DATE, // 0 lead days when minLeadDays is 1
      }),
      TEST_CONFIG,
      { specialists: FALLBACK_SPECIALISTS, referenceDate: REF_DATE }
    );
    expect(res.valid).toBe(false);
    expect(res.errors.appointmentDate).toBeDefined();
  });

  it('rejects wrong types (null, arrays, plain objects, booleans, NaN, non-integers) safely', () => {
    expect(validateBookingInput(null, TEST_CONFIG).valid).toBe(false);
    expect(validateBookingInput([], TEST_CONFIG).valid).toBe(false);
    expect(validateBookingInput('string', TEST_CONFIG).valid).toBe(false);
    expect(validateBookingInput(true, TEST_CONFIG).valid).toBe(false);
    expect(validateBookingInput(NaN, TEST_CONFIG).valid).toBe(false);

    expect(parseStrictHour(null)).toBeNull();
    expect(parseStrictHour(true)).toBeNull();
    expect(parseStrictHour(false)).toBeNull();
    expect(parseStrictHour([10])).toBeNull();
    expect(parseStrictHour({ hour: 10 })).toBeNull();
    expect(parseStrictHour(NaN)).toBeNull();
    expect(parseStrictHour(Infinity)).toBeNull();
    expect(parseStrictHour(9.5)).toBeNull();

    const wrongFieldTypes = validateBookingInput(
      {
        patientName: ['Maya'],
        patientEmail: { email: 'a@b.com' },
        patientPhone: 5551234567,
        department: null,
        specialistId: false,
        appointmentDate: 20261212,
        appointmentHour: 9.5,
        notes: { text: 'hello' },
      },
      TEST_CONFIG,
      { specialists: FALLBACK_SPECIALISTS, referenceDate: REF_DATE }
    );

    expect(wrongFieldTypes.valid).toBe(false);
    expect(wrongFieldTypes.errors.patientName).toBeDefined();
    expect(wrongFieldTypes.errors.patientEmail).toBeDefined();
    expect(wrongFieldTypes.errors.patientPhone).toBeDefined();
    expect(wrongFieldTypes.errors.department).toBeDefined();
    expect(wrongFieldTypes.errors.specialistId).toBeDefined();
    expect(wrongFieldTypes.errors.appointmentDate).toBeDefined();
    expect(wrongFieldTypes.errors.appointmentHour).toBeDefined();
    expect(wrongFieldTypes.errors.notes).toBeDefined();
  });

  it('prevents double-booking the same specialist date and hour', () => {
    const res = validateBookingInput(makeValidPayload(), TEST_CONFIG, {
      specialists: FALLBACK_SPECIALISTS,
      referenceDate: REF_DATE,
      existingBookings: [
        {
          id: 'CH-100001',
          specialistId: 'spec-card-01',
          appointmentDate: VALID_DATE,
          appointmentHour: 10,
        },
      ],
    });

    expect(res.valid).toBe(false);
    expect(res.errors.appointmentHour).toMatch(/already reserved/);
  });
});
