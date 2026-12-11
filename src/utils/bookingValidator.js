import { DEFAULT_CLINIC_CONFIG } from '../config/clinicConfig.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

/**
 * Formats a Date object as local YYYY-MM-DD.
 * @param {Date} date
 * @returns {string}
 */
export function toLocalDateString(date = new Date()) {
  const safeDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, '0');
  const day = String(safeDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds whole calendar days to a local YYYY-MM-DD date string.
 * @param {string} dateStr
 * @param {number} days
 * @returns {string}
 */
export function addDaysToDateString(dateStr, days) {
  const parsed = parseCalendarDateUTC(dateStr);
  if (parsed === null || !Number.isInteger(days)) {
    return toLocalDateString(new Date());
  }
  const shifted = new Date(parsed + days * 86400000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a strict YYYY-MM-DD calendar string into UTC midnight milliseconds.
 * Rejects impossible calendar dates like 2026-02-30.
 * @param {unknown} value
 * @returns {number | null}
 */
export function parseCalendarDateUTC(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  const match = DATE_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

/**
 * Formats an integer hour (0-23) as HH:00.
 * @param {number} hour
 * @returns {string}
 */
export function formatHourSlot(hour) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    return '--:--';
  }
  return `${String(hour).padStart(2, '0')}:00`;
}

/**
 * Normalizes an hour input to a finite integer, rejecting booleans, arrays, objects, floats, and NaN.
 * @param {unknown} rawHour
 * @returns {number | null}
 */
export function parseStrictHour(rawHour) {
  if (rawHour === null || rawHour === undefined || typeof rawHour === 'boolean') {
    return null;
  }
  if (Array.isArray(rawHour) || typeof rawHour === 'object') {
    return null;
  }

  let numeric;
  if (typeof rawHour === 'number') {
    numeric = rawHour;
  } else if (typeof rawHour === 'string') {
    const trimmed = rawHour.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const hhmmMatch = /^(\d{1,2}):00$/.exec(trimmed);
    if (hhmmMatch) {
      numeric = Number(hhmmMatch[1]);
    } else if (/^-?\d+$/.test(trimmed)) {
      numeric = Number(trimmed);
    } else {
      return null;
    }
  } else {
    return null;
  }

  if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) {
    return null;
  }
  return numeric;
}

/**
 * Validates booking input strictly against clinicConfig and optional specialist/existing bookings state.
 * @param {unknown} rawInput
 * @param {typeof DEFAULT_CLINIC_CONFIG} [config]
 * @param {{
 *   specialists?: Array<Record<string, unknown>>,
 *   existingBookings?: Array<Record<string, unknown>>,
 *   referenceDate?: string
 * }} [options]
 */
export function validateBookingInput(rawInput, config = DEFAULT_CLINIC_CONFIG, options = {}) {
  const safeConfig = isPlainObject(config) ? { ...DEFAULT_CLINIC_CONFIG, ...config } : DEFAULT_CLINIC_CONFIG;
  const safeOptions = isPlainObject(options) ? options : {};
  const specialists = Array.isArray(safeOptions.specialists) ? safeOptions.specialists : null;
  const existingBookings = Array.isArray(safeOptions.existingBookings) ? safeOptions.existingBookings : [];
  const referenceDateStr =
    typeof safeOptions.referenceDate === 'string' && parseCalendarDateUTC(safeOptions.referenceDate) !== null
      ? safeOptions.referenceDate.trim()
      : toLocalDateString(new Date());

  if (!isPlainObject(rawInput)) {
    return {
      valid: false,
      errors: { form: 'Booking payload must be a structured form object.' },
      sanitized: null,
    };
  }

  const errors = {};

  // 1. Patient Name
  let patientName = '';
  if (typeof rawInput.patientName !== 'string') {
    errors.patientName = 'Patient name must be text.';
  } else {
    patientName = rawInput.patientName.trim().replace(/\s+/g, ' ');
    if (patientName.length < 2) {
      errors.patientName = 'Enter the patient full name (at least 2 characters).';
    } else if (patientName.length > safeConfig.maxPatientNameLen) {
      errors.patientName = `Patient name must be ${safeConfig.maxPatientNameLen} characters or fewer.`;
    } else if (CONTROL_CHAR_PATTERN.test(patientName)) {
      errors.patientName = 'Patient name contains unsupported control characters.';
    }
  }

  // 2. Patient Email
  let patientEmail = '';
  if (typeof rawInput.patientEmail !== 'string') {
    errors.patientEmail = 'Email address must be text.';
  } else {
    patientEmail = rawInput.patientEmail.trim().toLowerCase();
    if (patientEmail.length === 0) {
      errors.patientEmail = 'Enter a valid email address for booking confirmation.';
    } else if (patientEmail.length > 254 || !EMAIL_PATTERN.test(patientEmail)) {
      errors.patientEmail = 'Enter a valid email address (for example, name@domain.com).';
    }
  }

  // 3. Patient Phone
  let patientPhone = '';
  if (typeof rawInput.patientPhone !== 'string') {
    errors.patientPhone = 'Phone number must be text.';
  } else {
    patientPhone = rawInput.patientPhone.trim();
    const digitsOnly = patientPhone.replace(/\D/g, '');
    if (patientPhone.length === 0) {
      errors.patientPhone = 'Enter a contact phone number.';
    } else if (!/^[+\d\s().-]+$/.test(patientPhone) || digitsOnly.length < 7 || digitsOnly.length > 15) {
      errors.patientPhone = 'Enter a valid phone number containing 7 to 15 digits.';
    }
  }

  // 4. Specialist & Department
  let specialistId = '';
  let department = '';
  let matchedSpecialist = null;

  if (typeof rawInput.specialistId !== 'string' || rawInput.specialistId.trim().length === 0) {
    errors.specialistId = 'Select a specialist for your appointment.';
  } else {
    specialistId = rawInput.specialistId.trim();
    if (specialists) {
      matchedSpecialist = specialists.find((item) => item && item.id === specialistId) || null;
      if (!matchedSpecialist) {
        errors.specialistId = 'Selected specialist was not found in the active directory.';
      }
    }
  }

  if (typeof rawInput.department !== 'string' || rawInput.department.trim().length === 0) {
    if (matchedSpecialist && typeof matchedSpecialist.department === 'string') {
      department = matchedSpecialist.department;
    } else {
      errors.department = 'Select a clinical department.';
    }
  } else {
    department = rawInput.department.trim();
    if (matchedSpecialist && matchedSpecialist.department !== department) {
      errors.department = `Specialist belongs to ${matchedSpecialist.department}, not ${department}.`;
    }
  }

  // 5. Appointment Date (strict calendar check + lead window)
  let appointmentDate = '';
  const refUtc = parseCalendarDateUTC(referenceDateStr);
  const inputUtc = parseCalendarDateUTC(rawInput.appointmentDate);

  if (typeof rawInput.appointmentDate !== 'string' || rawInput.appointmentDate.trim().length === 0) {
    errors.appointmentDate = 'Choose an appointment date.';
  } else if (inputUtc === null) {
    errors.appointmentDate = 'Enter a valid calendar date in YYYY-MM-DD format.';
  } else {
    appointmentDate = rawInput.appointmentDate.trim();
    const leadDays = Math.round((inputUtc - refUtc) / 86400000);
    if (leadDays < safeConfig.minLeadDays || leadDays > safeConfig.maxLeadDays) {
      errors.appointmentDate = `Date must be between ${safeConfig.minLeadDays} and ${safeConfig.maxLeadDays} days from today.`;
    }
  }

  // 6. Appointment Hour (strict integer + clinic window + slot conflict)
  const parsedHour = parseStrictHour(rawInput.appointmentHour);
  if (parsedHour === null) {
    errors.appointmentHour = 'Select a valid integer appointment hour.';
  } else if (parsedHour < safeConfig.bookingStartHour || parsedHour > safeConfig.bookingEndHour) {
    errors.appointmentHour = `Appointment hour must be between ${formatHourSlot(safeConfig.bookingStartHour)} and ${formatHourSlot(safeConfig.bookingEndHour)}.`;
  } else if (
    matchedSpecialist &&
    Array.isArray(matchedSpecialist.slotHours) &&
    matchedSpecialist.slotHours.length > 0 &&
    !matchedSpecialist.slotHours.includes(parsedHour)
  ) {
    errors.appointmentHour = `${matchedSpecialist.name} does not hold consultations at ${formatHourSlot(parsedHour)}.`;
  }

  // Slot double-booking check
  if (
    !errors.specialistId &&
    !errors.appointmentDate &&
    !errors.appointmentHour &&
    existingBookings.some(
      (booking) =>
        booking &&
        booking.specialistId === specialistId &&
        booking.appointmentDate === appointmentDate &&
        booking.appointmentHour === parsedHour
    )
  ) {
    errors.appointmentHour = `The ${formatHourSlot(parsedHour)} slot on ${appointmentDate} is already reserved for this specialist.`;
  }

  // 7. Clinical Notes (optional string, bounded length)
  let notes = '';
  if (rawInput.notes !== undefined) {
    if (typeof rawInput.notes !== 'string') {
      errors.notes = 'Visit notes must be plain text.';
    } else {
      notes = rawInput.notes.trim();
      if (notes.length > safeConfig.maxNotesLen) {
        errors.notes = `Visit notes must be ${safeConfig.maxNotesLen} characters or fewer.`;
      } else if (CONTROL_CHAR_PATTERN.test(notes.replace(/[\r\n\t]/g, ''))) {
        errors.notes = 'Visit notes contain unsupported control characters.';
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return {
      valid: false,
      errors,
      sanitized: null,
    };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      patientName,
      patientEmail,
      patientPhone,
      department,
      specialistId,
      specialistName: matchedSpecialist ? matchedSpecialist.name : specialistId,
      room: matchedSpecialist && typeof matchedSpecialist.room === 'string' ? matchedSpecialist.room : 'Main Pavilion',
      appointmentDate,
      appointmentHour: parsedHour,
      notes,
    },
  };
}
