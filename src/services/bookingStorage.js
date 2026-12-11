/**
 * Resilient localStorage persistence for confirmed hospital appointments.
 */

const STORAGE_KEY = 'city_harbor_bookings_v1';

export function loadStoredBookings(storage = globalThis.localStorage, logger = null) {
  try {
    if (!storage || typeof storage.getItem !== 'function') {
      return [];
    }
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Stored bookings payload is not an array.');
    }
    return parsed.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.patientName === 'string' &&
        typeof item.specialistId === 'string' &&
        typeof item.appointmentDate === 'string' &&
        Number.isInteger(item.appointmentHour)
    );
  } catch (error) {
    if (logger && typeof logger.warn === 'function') {
      logger.warn({
        code: 'STORAGE_READ_RECOVERED',
        source: 'bookingStorage',
        message: 'Recovered from unreadable local booking cache; starting with an empty list.',
        context: { error },
      });
    }
    return [];
  }
}

export function saveStoredBookings(bookings, storage = globalThis.localStorage, logger = null) {
  try {
    if (!storage || typeof storage.setItem !== 'function') {
      return false;
    }
    const safeList = Array.isArray(bookings) ? bookings : [];
    storage.setItem(STORAGE_KEY, JSON.stringify(safeList));
    return true;
  } catch (error) {
    if (logger && typeof logger.warn === 'function') {
      logger.warn({
        code: 'STORAGE_WRITE_SKIPPED',
        source: 'bookingStorage',
        message: 'Unable to persist bookings to localStorage; keeping session state in memory.',
        context: { error },
      });
    }
    return false;
  }
}
