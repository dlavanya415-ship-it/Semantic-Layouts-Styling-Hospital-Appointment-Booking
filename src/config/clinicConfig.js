/**
 * Clinic configuration resolver & normalizer.
 * Resolves VITE_* environment variables from import.meta.env with strict validation
 * and safe fallbacks against empty, malformed, out-of-range, or wrong-typed inputs.
 */

export const DEFAULT_CLINIC_CONFIG = Object.freeze({
  hospitalName: 'City Harbor Medical Center',
  specialistsEndpoint: '/specialists-seed.json',
  defaultDepartment: 'All',
  maxPatientNameLen: 80,
  maxNotesLen: 400,
  minLeadDays: 0,
  maxLeadDays: 90,
  bookingStartHour: 8,
  bookingEndHour: 18,
  toastDurationMs: 4200,
});

const INTEGER_BOUNDS = Object.freeze({
  maxPatientNameLen: { min: 10, max: 200 },
  maxNotesLen: { min: 20, max: 2000 },
  minLeadDays: { min: 0, max: 365 },
  maxLeadDays: { min: 1, max: 730 },
  bookingStartHour: { min: 0, max: 22 },
  bookingEndHour: { min: 1, max: 23 },
  toastDurationMs: { min: 1000, max: 30000 },
});

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

function normalizeStringSetting(rawValue, fallback, maxLen = 160) {
  if (typeof rawValue !== 'string') {
    return fallback;
  }
  const trimmed = rawValue.trim();
  if (trimmed.length === 0 || trimmed.length > maxLen) {
    return fallback;
  }
  return trimmed;
}

function normalizeEndpointSetting(rawValue, fallback) {
  const candidate = normalizeStringSetting(rawValue, fallback, 512);
  if (
    candidate.startsWith('/') ||
    candidate.startsWith('./') ||
    candidate.startsWith('https://') ||
    candidate.startsWith('http://')
  ) {
    return candidate;
  }
  return fallback;
}

function normalizeBoundedInteger(rawValue, fallback, { min, max }) {
  if (rawValue === null || rawValue === undefined || typeof rawValue === 'boolean') {
    return fallback;
  }
  if (Array.isArray(rawValue) || (typeof rawValue === 'object')) {
    return fallback;
  }

  let parsed;
  if (typeof rawValue === 'number') {
    parsed = rawValue;
  } else if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (trimmed.length === 0 || !/^-?\d+$/.test(trimmed)) {
      return fallback;
    }
    parsed = Number(trimmed);
  } else {
    return fallback;
  }

  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return fallback;
  }
  if (parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

/**
 * Resolves and normalizes clinic configuration from an environment object.
 * @param {Record<string, unknown>} [envSource]
 * @returns {Readonly<typeof DEFAULT_CLINIC_CONFIG>}
 */
export function resolveClinicConfig(envSource = import.meta.env) {
  const env = isPlainObject(envSource) ? envSource : {};

  const hospitalName = normalizeStringSetting(
    env.VITE_HOSPITAL_NAME,
    DEFAULT_CLINIC_CONFIG.hospitalName,
    120
  );
  const specialistsEndpoint = normalizeEndpointSetting(
    env.VITE_SPECIALISTS_ENDPOINT,
    DEFAULT_CLINIC_CONFIG.specialistsEndpoint
  );
  const defaultDepartment = normalizeStringSetting(
    env.VITE_DEFAULT_DEPARTMENT,
    DEFAULT_CLINIC_CONFIG.defaultDepartment,
    60
  );

  const maxPatientNameLen = normalizeBoundedInteger(
    env.VITE_MAX_PATIENT_NAME_LEN,
    DEFAULT_CLINIC_CONFIG.maxPatientNameLen,
    INTEGER_BOUNDS.maxPatientNameLen
  );
  const maxNotesLen = normalizeBoundedInteger(
    env.VITE_MAX_NOTES_LEN,
    DEFAULT_CLINIC_CONFIG.maxNotesLen,
    INTEGER_BOUNDS.maxNotesLen
  );

  let minLeadDays = normalizeBoundedInteger(
    env.VITE_MIN_LEAD_DAYS,
    DEFAULT_CLINIC_CONFIG.minLeadDays,
    INTEGER_BOUNDS.minLeadDays
  );
  let maxLeadDays = normalizeBoundedInteger(
    env.VITE_MAX_LEAD_DAYS,
    DEFAULT_CLINIC_CONFIG.maxLeadDays,
    INTEGER_BOUNDS.maxLeadDays
  );
  if (maxLeadDays < minLeadDays) {
    minLeadDays = DEFAULT_CLINIC_CONFIG.minLeadDays;
    maxLeadDays = DEFAULT_CLINIC_CONFIG.maxLeadDays;
  }

  let bookingStartHour = normalizeBoundedInteger(
    env.VITE_BOOKING_START_HOUR,
    DEFAULT_CLINIC_CONFIG.bookingStartHour,
    INTEGER_BOUNDS.bookingStartHour
  );
  let bookingEndHour = normalizeBoundedInteger(
    env.VITE_BOOKING_END_HOUR,
    DEFAULT_CLINIC_CONFIG.bookingEndHour,
    INTEGER_BOUNDS.bookingEndHour
  );
  if (bookingEndHour <= bookingStartHour) {
    bookingStartHour = DEFAULT_CLINIC_CONFIG.bookingStartHour;
    bookingEndHour = DEFAULT_CLINIC_CONFIG.bookingEndHour;
  }

  const toastDurationMs = normalizeBoundedInteger(
    env.VITE_TOAST_DURATION_MS,
    DEFAULT_CLINIC_CONFIG.toastDurationMs,
    INTEGER_BOUNDS.toastDurationMs
  );

  return Object.freeze({
    hospitalName,
    specialistsEndpoint,
    defaultDepartment,
    maxPatientNameLen,
    maxNotesLen,
    minLeadDays,
    maxLeadDays,
    bookingStartHour,
    bookingEndHour,
    toastDurationMs,
  });
}

export const clinicConfig = resolveClinicConfig();
