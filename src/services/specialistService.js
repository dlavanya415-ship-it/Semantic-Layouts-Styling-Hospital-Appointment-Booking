/**
 * Specialist directory loader, schema sanitizer, and resilient filter engine.
 */

export const FALLBACK_SPECIALISTS = Object.freeze([
  {
    id: 'spec-card-01',
    name: 'Dr. Elena Vance',
    credentials: 'MD, FACC',
    department: 'Cardiology',
    subspecialty: 'Preventive Cardiology & Echocardiography',
    experienceYears: 14,
    languages: ['English', 'Spanish'],
    room: 'Pavilion B · Suite 402',
    availableDays: ['Mon', 'Tue', 'Wed', 'Fri'],
    slotHours: [8, 9, 10, 11, 14, 15, 16],
    consultationMinutes: 30,
    nextAvailableLabel: 'Tomorrow, 09:00',
  },
  {
    id: 'spec-neur-01',
    name: 'Dr. Priya Nair',
    credentials: 'MD, FAAN',
    department: 'Neurology',
    subspecialty: 'Migraine, Neuropathy & Sleep Disorders',
    experienceYears: 12,
    languages: ['English', 'Hindi'],
    room: 'East Wing · Suite 218',
    availableDays: ['Tue', 'Wed', 'Thu', 'Sat'],
    slotHours: [8, 10, 11, 13, 15, 17],
    consultationMinutes: 40,
    nextAvailableLabel: 'Today, 15:00',
  },
  {
    id: 'spec-orth-01',
    name: 'Dr. Daniel Okafor',
    credentials: 'MD, FAAOS',
    department: 'Orthopedics',
    subspecialty: 'Sports Joint Reconstruction & Spine Care',
    experienceYears: 15,
    languages: ['English', 'French'],
    room: 'Surgical Pavilion · Suite 115',
    availableDays: ['Mon', 'Tue', 'Thu', 'Fri'],
    slotHours: [8, 9, 11, 14, 15, 18],
    consultationMinutes: 30,
    nextAvailableLabel: 'Tomorrow, 08:00',
  },
  {
    id: 'spec-peds-01',
    name: 'Dr. Hannah Lindqvist',
    credentials: 'MD, FAAP',
    department: 'Pediatrics',
    subspecialty: 'Adolescent & Developmental Medicine',
    experienceYears: 11,
    languages: ['English', 'Swedish'],
    room: 'North Wing · Suite 104',
    availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    slotHours: [8, 9, 10, 12, 14, 16, 17],
    consultationMinutes: 30,
    nextAvailableLabel: 'Today, 14:00',
  },
  {
    id: 'spec-imed-01',
    name: 'Dr. Clara Morales',
    credentials: 'MD, FACP',
    department: 'Internal Medicine',
    subspecialty: 'Complex Diagnostics & Preventive Care',
    experienceYears: 16,
    languages: ['English', 'Spanish'],
    room: 'Main Pavilion · Suite 205',
    availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    slotHours: [8, 9, 10, 13, 14, 15, 16, 17],
    consultationMinutes: 35,
    nextAvailableLabel: 'Today, 16:00',
  },
]);

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

function sanitizeSpecialistRecord(raw) {
  if (!isPlainObject(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const department = typeof raw.department === 'string' ? raw.department.trim() : '';

  if (!id || !name || !department) {
    return null;
  }

  const slotHours = Array.isArray(raw.slotHours)
    ? raw.slotHours.filter((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23)
    : [9, 10, 11, 14, 15, 16];

  return {
    id,
    name,
    credentials: typeof raw.credentials === 'string' && raw.credentials.trim() ? raw.credentials.trim() : 'MD',
    department,
    subspecialty:
      typeof raw.subspecialty === 'string' && raw.subspecialty.trim()
        ? raw.subspecialty.trim()
        : `${department} Consultation`,
    experienceYears:
      Number.isInteger(raw.experienceYears) && raw.experienceYears >= 0 ? raw.experienceYears : 5,
    languages: Array.isArray(raw.languages)
      ? raw.languages.filter((lang) => typeof lang === 'string' && lang.trim().length > 0).map((l) => l.trim())
      : ['English'],
    room: typeof raw.room === 'string' && raw.room.trim() ? raw.room.trim() : 'Main Pavilion',
    availableDays: Array.isArray(raw.availableDays)
      ? raw.availableDays.filter((day) => typeof day === 'string' && day.trim().length > 0).map((d) => d.trim())
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    slotHours: slotHours.length > 0 ? slotHours : [9, 10, 11, 14, 15, 16],
    consultationMinutes:
      Number.isInteger(raw.consultationMinutes) && raw.consultationMinutes > 0 ? raw.consultationMinutes : 30,
    nextAvailableLabel:
      typeof raw.nextAvailableLabel === 'string' && raw.nextAvailableLabel.trim()
        ? raw.nextAvailableLabel.trim()
        : 'Next business day',
  };
}

/**
 * Extracts unique sorted department names from a specialist list.
 * @param {unknown} specialists
 * @returns {string[]}
 */
export function extractDepartments(specialists) {
  if (!Array.isArray(specialists)) {
    return [];
  }
  const set = new Set();
  for (const item of specialists) {
    if (item && typeof item.department === 'string' && item.department.trim()) {
      set.add(item.department.trim());
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Filters specialists safely by department and search query.
 * @param {unknown} specialists
 * @param {unknown} criteria
 */
export function filterSpecialists(specialists, criteria = {}) {
  if (!Array.isArray(specialists)) {
    return [];
  }

  const safeCriteria = isPlainObject(criteria) ? criteria : {};
  const rawDepartment = typeof safeCriteria.department === 'string' ? safeCriteria.department.trim() : 'All';
  const normalizedDepartment = rawDepartment.length === 0 ? 'All' : rawDepartment;

  const rawQuery = typeof safeCriteria.searchQuery === 'string' ? safeCriteria.searchQuery.trim() : '';
  const query = rawQuery.slice(0, 120).toLowerCase();

  return specialists.filter((specialist) => {
    if (!specialist || typeof specialist !== 'object') {
      return false;
    }

    const matchesDepartment =
      normalizedDepartment.toLowerCase() === 'all' ||
      String(specialist.department || '').toLowerCase() === normalizedDepartment.toLowerCase();

    if (!matchesDepartment) {
      return false;
    }

    if (!query) {
      return true;
    }

    const haystack = [
      specialist.name,
      specialist.credentials,
      specialist.department,
      specialist.subspecialty,
      specialist.room,
      Array.isArray(specialist.languages) ? specialist.languages.join(' ') : '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

/**
 * Asynchronously loads specialists from the configured endpoint with safe fallback handling.
 * @param {{
 *   endpoint?: string,
 *   fetchImpl?: typeof fetch,
 *   tracker?: { measureAsync: Function },
 *   logger?: { info: Function, warn: Function, error: Function }
 * }} [options]
 */
export async function loadSpecialists(options = {}) {
  const safeOptions = isPlainObject(options) ? options : {};
  const endpoint =
    typeof safeOptions.endpoint === 'string' && safeOptions.endpoint.trim().length > 0
      ? safeOptions.endpoint.trim()
      : '/specialists-seed.json';
  const fetchImpl = typeof safeOptions.fetchImpl === 'function' ? safeOptions.fetchImpl : globalThis.fetch;
  const tracker = safeOptions.tracker;
  const logger = safeOptions.logger;

  const runFetch = async () => {
    if (typeof fetchImpl !== 'function') {
      throw new Error('Fetch API is unavailable in this environment.');
    }

    const response = await fetchImpl(endpoint, {
      headers: { Accept: 'application/json' },
    });

    if (!response || !response.ok) {
      const statusCode = response && typeof response.status === 'number' ? response.status : 'NO_STATUS';
      throw new Error(`Directory request failed with HTTP ${statusCode}`);
    }

    const payload = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error('Specialist directory payload must be a JSON array.');
    }

    const sanitized = payload.map(sanitizeSpecialistRecord).filter(Boolean);
    if (sanitized.length === 0) {
      throw new Error('Specialist directory returned zero valid specialist entries.');
    }

    return {
      specialists: sanitized,
      source: 'remote',
      error: null,
    };
  };

  const execute = async () => {
    try {
      const result = await runFetch();
      if (logger && typeof logger.info === 'function') {
        logger.info({
          code: 'DIRECTORY_LOADED',
          source: 'specialistService',
          message: `Loaded ${result.specialists.length} specialists from ${endpoint}.`,
          context: { endpoint, count: result.specialists.length },
        });
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown directory loading failure';
      if (logger && typeof logger.error === 'function') {
        logger.error({
          code: 'DIRECTORY_FALLBACK_ACTIVE',
          source: 'specialistService',
          message: `Failed to load remote specialist directory; switched to bundled fallback (${message}).`,
          context: { endpoint, error },
        });
      }
      return {
        specialists: FALLBACK_SPECIALISTS.map((item) => ({ ...item })),
        source: 'fallback',
        error: message,
      };
    }
  };

  if (tracker && typeof tracker.measureAsync === 'function') {
    const measured = await tracker.measureAsync('directory_fetch', execute, { endpoint });
    return {
      ...measured.result,
      timing: measured.entry,
    };
  }

  const result = await execute();
  return {
    ...result,
    timing: null,
  };
}
