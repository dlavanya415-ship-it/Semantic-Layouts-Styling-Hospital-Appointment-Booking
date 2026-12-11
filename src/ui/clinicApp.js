import { clinicConfig } from '../config/clinicConfig.js';
import { performanceTracker } from '../utils/performanceTracker.js';
import { diagnosticLogger } from '../utils/diagnosticLogger.js';
import {
  addDaysToDateString,
  formatHourSlot,
  toLocalDateString,
  validateBookingInput,
} from '../utils/bookingValidator.js';
import {
  extractDepartments,
  filterSpecialists,
  loadSpecialists,
} from '../services/specialistService.js';
import { loadStoredBookings, saveStoredBookings } from '../services/bookingStorage.js';

/**
 * Safely creates text elements without raw HTML interpolation.
 */
function createEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

export function mountHospitalApp({
  doc = document,
  config = clinicConfig,
  tracker = performanceTracker,
  logger = diagnosticLogger,
  storage = typeof window !== 'undefined' ? window.localStorage : undefined,
  fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : undefined,
} = {}) {
  const state = {
    specialists: [],
    filteredSpecialists: [],
    departments: [],
    selectedDepartment: config.defaultDepartment || 'All',
    searchQuery: '',
    selectedSpecialistId: '',
    directorySource: 'loading',
    directoryError: null,
    bookings: loadStoredBookings(storage, logger),
    toastTimer: null,
  };

  // Cache key DOM nodes
  const els = {
    hospitalNameNodes: doc.querySelectorAll('[data-hospital-name]'),
    clinicHoursNodes: doc.querySelectorAll('[data-clinic-hours]'),
    leadWindowLabel: doc.querySelector('[data-lead-window-label]'),
    footerPolicy: doc.querySelector('[data-footer-policy]'),
    metricDepartments: doc.getElementById('metric-departments'),
    metricSpecialists: doc.getElementById('metric-specialists'),
    metricHours: doc.getElementById('metric-hours'),
    metricDirectorySource: doc.getElementById('metric-directory-source'),
    directoryCount: doc.getElementById('directory-count'),
    departmentTabs: doc.getElementById('department-tabs'),
    searchInput: doc.getElementById('specialist-search'),
    resetFiltersBtn: doc.getElementById('reset-filters-btn'),
    directoryNotice: doc.getElementById('directory-notice'),
    specialistsGrid: doc.getElementById('specialists-grid'),
    selectedSpecialistName: doc.getElementById('selected-specialist-name'),
    selectedSpecialistMeta: doc.getElementById('selected-specialist-meta'),
    bookingForm: doc.getElementById('booking-form'),
    formErrorSummary: doc.getElementById('form-error-summary'),
    patientNameInput: doc.getElementById('patient-name'),
    patientNameCounter: doc.getElementById('patient-name-counter'),
    patientEmailInput: doc.getElementById('patient-email'),
    patientPhoneInput: doc.getElementById('patient-phone'),
    bookingDepartmentSelect: doc.getElementById('booking-department'),
    bookingSpecialistSelect: doc.getElementById('booking-specialist'),
    bookingDateInput: doc.getElementById('booking-date'),
    bookingHourSelect: doc.getElementById('booking-hour'),
    bookingNotesInput: doc.getElementById('booking-notes'),
    notesCounter: doc.getElementById('notes-counter'),
    clearFormBtn: doc.getElementById('clear-form-btn'),
    bookingsCount: doc.getElementById('bookings-count'),
    confirmedBookingsList: doc.getElementById('confirmed-bookings-list'),
    timingsTbody: doc.getElementById('timings-tbody'),
    diagnosticsLogList: doc.getElementById('diagnostics-log-list'),
    reloadDirectoryBtn: doc.getElementById('reload-directory-btn'),
    simulateFallbackBtn: doc.getElementById('simulate-fallback-btn'),
    clearLogsBtn: doc.getElementById('clear-logs-btn'),
    toastRegion: doc.getElementById('toast-region'),
  };

  function setupImageFallbacks() {
    const images = doc.querySelectorAll('[data-fallback-img]');
    images.forEach((img) => {
      img.addEventListener('error', () => {
        img.setAttribute('hidden', '');
        const fallback = img.parentElement ? img.parentElement.querySelector('.media-fallback') : null;
        if (fallback) {
          fallback.removeAttribute('hidden');
        }
      });
    });
  }

  function applyConfigToShell() {
    const hoursLabel = `${formatHourSlot(config.bookingStartHour)}–${formatHourSlot(config.bookingEndHour)}`;
    const spacedHoursLabel = `${formatHourSlot(config.bookingStartHour)} – ${formatHourSlot(config.bookingEndHour)}`;

    doc.title = `${config.hospitalName} — Appointment Booking`;
    els.hospitalNameNodes.forEach((node) => {
      node.textContent = config.hospitalName;
    });
    els.clinicHoursNodes.forEach((node) => {
      node.textContent = hoursLabel;
    });
    if (els.metricHours) els.metricHours.textContent = spacedHoursLabel;
    if (els.leadWindowLabel) {
      els.leadWindowLabel.textContent = `${config.minLeadDays} to ${config.maxLeadDays} Day Booking Window`;
    }
    if (els.footerPolicy) {
      els.footerPolicy.textContent = `Lead window: ${config.minLeadDays}–${config.maxLeadDays} days · Max patient name: ${config.maxPatientNameLen} chars`;
    }

    if (els.patientNameInput) {
      els.patientNameInput.maxLength = config.maxPatientNameLen;
    }
    if (els.bookingNotesInput) {
      els.bookingNotesInput.maxLength = config.maxNotesLen;
    }
    updateCharacterCounters();

    const todayStr = toLocalDateString(new Date());
    const minDate = addDaysToDateString(todayStr, config.minLeadDays);
    const maxDate = addDaysToDateString(todayStr, config.maxLeadDays);
    if (els.bookingDateInput) {
      els.bookingDateInput.min = minDate;
      els.bookingDateInput.max = maxDate;
      if (!els.bookingDateInput.value) {
        els.bookingDateInput.value = addDaysToDateString(todayStr, Math.max(1, config.minLeadDays));
      }
    }
  }

  function updateCharacterCounters() {
    if (els.patientNameCounter && els.patientNameInput) {
      els.patientNameCounter.textContent = `${els.patientNameInput.value.length} / ${config.maxPatientNameLen}`;
    }
    if (els.notesCounter && els.bookingNotesInput) {
      els.notesCounter.textContent = `${els.bookingNotesInput.value.length} / ${config.maxNotesLen}`;
    }
  }

  function showToast(message, variant = 'success') {
    if (!els.toastRegion) return;
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    els.toastRegion.replaceChildren();

    const toast = createEl('div', `toast toast-${variant}`);
    const label = createEl('span', '', message);
    const closeBtn = createEl('button', 'btn-inline', 'Dismiss');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => {
      toast.remove();
    });

    toast.append(label, closeBtn);
    els.toastRegion.appendChild(toast);

    state.toastTimer = setTimeout(() => {
      toast.remove();
    }, config.toastDurationMs);
  }

  function renderLoadingSkeletons() {
    if (!els.specialistsGrid) return;
    els.specialistsGrid.replaceChildren();
    for (let i = 0; i < 6; i += 1) {
      els.specialistsGrid.appendChild(createEl('div', 'skeleton-card'));
    }
  }

  function renderDepartmentTabs() {
    if (!els.departmentTabs) return;
    els.departmentTabs.replaceChildren();

    const tabNames = ['All', ...state.departments];
    tabNames.forEach((dept) => {
      const btn = createEl('button', 'dept-tab', dept);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      const isSelected = dept.toLowerCase() === state.selectedDepartment.toLowerCase();
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      btn.addEventListener('click', () => {
        state.selectedDepartment = dept;
        applyDirectoryFilter();
        renderDepartmentTabs();
      });
      els.departmentTabs.appendChild(btn);
    });
  }

  function renderSummaryMetrics() {
    if (els.metricDepartments) {
      els.metricDepartments.textContent = String(state.departments.length);
    }
    if (els.metricSpecialists) {
      els.metricSpecialists.textContent = String(state.specialists.length);
    }
    if (els.metricDirectorySource) {
      if (state.directorySource === 'remote') {
        els.metricDirectorySource.textContent = 'Live Seed JSON';
      } else if (state.directorySource === 'fallback') {
        els.metricDirectorySource.textContent = 'Fallback Active';
      } else {
        els.metricDirectorySource.textContent = 'Loading…';
      }
    }

    if (els.directoryNotice) {
      if (state.directorySource === 'fallback') {
        els.directoryNotice.textContent = `Fallback Active: Remote directory could not be loaded (${state.directoryError || 'network error'}). Showing bundled clinical specialists.`;
        els.directoryNotice.removeAttribute('hidden');
      } else {
        els.directoryNotice.setAttribute('hidden', '');
      }
    }
  }

  function renderSpecialistsGrid() {
    if (!els.specialistsGrid) return;
    els.specialistsGrid.replaceChildren();

    if (els.directoryCount) {
      const count = state.filteredSpecialists.length;
      els.directoryCount.textContent = `${count} ${count === 1 ? 'specialist' : 'specialists'} shown`;
    }

    if (state.filteredSpecialists.length === 0) {
      const empty = createEl('div', 'empty-state');
      empty.appendChild(createEl('h3', 'empty-state-title', 'No specialists match this filter'));
      empty.appendChild(
        createEl(
          'p',
          'empty-state-desc',
          'Try clearing the search query or selecting All departments.'
        )
      );
      const resetBtn = createEl('button', 'btn btn-secondary', 'Show All Specialists');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => {
        resetFilters();
      });
      empty.appendChild(resetBtn);
      els.specialistsGrid.appendChild(empty);
      return;
    }

    state.filteredSpecialists.forEach((specialist) => {
      const isSelected = specialist.id === state.selectedSpecialistId;
      const card = createEl('article', `specialist-card${isSelected ? ' is-selected' : ''}`);

      const top = createEl('div');
      top.appendChild(createEl('p', 'card-kicker', `${specialist.department} · ${specialist.room}`));

      const heading = createEl('h3', 'card-title', `${specialist.name} `);
      heading.appendChild(createEl('span', 'card-credentials', specialist.credentials));
      top.appendChild(heading);

      top.appendChild(createEl('p', 'card-subspecialty', specialist.subspecialty));

      const metaList = createEl('div', 'card-meta-list');

      const rowExp = createEl('div', 'card-meta-row');
      rowExp.append(
        createEl('span', 'card-meta-label', 'Experience'),
        createEl('span', 'tabular-nums', `${specialist.experienceYears} years · ${specialist.consultationMinutes} min visit`)
      );

      const rowLang = createEl('div', 'card-meta-row');
      rowLang.append(
        createEl('span', 'card-meta-label', 'Languages'),
        createEl('span', '', specialist.languages.join(', '))
      );

      const validHours = specialist.slotHours.filter(
        (h) => h >= config.bookingStartHour && h <= config.bookingEndHour
      );
      const rowHours = createEl('div', 'card-meta-row');
      rowHours.append(
        createEl('span', 'card-meta-label', 'Open Hours'),
        createEl(
          'span',
          'tabular-nums',
          validHours.length > 0
            ? validHours.map((h) => formatHourSlot(h)).join(' · ')
            : 'By clinic hours'
        )
      );

      metaList.append(rowExp, rowLang, rowHours);

      const actions = createEl('div', 'card-actions');
      actions.appendChild(createEl('span', 'card-next-slot', `Next: ${specialist.nextAvailableLabel}`));

      const selectBtn = createEl(
        'button',
        `btn ${isSelected ? 'btn-secondary' : 'btn-primary'}`,
        isSelected ? 'Selected' : 'Select Specialist'
      );
      selectBtn.type = 'button';
      selectBtn.addEventListener('click', () => {
        selectSpecialistForBooking(specialist.id, { scrollToForm: true });
      });

      actions.appendChild(selectBtn);
      card.append(top, metaList, actions);
      els.specialistsGrid.appendChild(card);
    });
  }

  function populateFormSelects() {
    if (!els.bookingDepartmentSelect || !els.bookingSpecialistSelect) return;

    const currentDept = els.bookingDepartmentSelect.value;
    els.bookingDepartmentSelect.replaceChildren();
    const deptPlaceholder = createEl('option', '', 'Select department');
    deptPlaceholder.value = '';
    els.bookingDepartmentSelect.appendChild(deptPlaceholder);

    state.departments.forEach((dept) => {
      const opt = createEl('option', '', dept);
      opt.value = dept;
      els.bookingDepartmentSelect.appendChild(opt);
    });

    if (currentDept && state.departments.includes(currentDept)) {
      els.bookingDepartmentSelect.value = currentDept;
    }

    syncSpecialistDropdown();
    syncHourDropdown();
  }

  function syncSpecialistDropdown() {
    if (!els.bookingSpecialistSelect || !els.bookingDepartmentSelect) return;
    const deptFilter = els.bookingDepartmentSelect.value;
    const candidates = deptFilter
      ? state.specialists.filter((s) => s.department === deptFilter)
      : state.specialists;

    els.bookingSpecialistSelect.replaceChildren();
    const placeholder = createEl('option', '', 'Select specialist');
    placeholder.value = '';
    els.bookingSpecialistSelect.appendChild(placeholder);

    candidates.forEach((spec) => {
      const opt = createEl('option', '', `${spec.name} (${spec.department})`);
      opt.value = spec.id;
      els.bookingSpecialistSelect.appendChild(opt);
    });

    if (state.selectedSpecialistId && candidates.some((c) => c.id === state.selectedSpecialistId)) {
      els.bookingSpecialistSelect.value = state.selectedSpecialistId;
    } else if (candidates.length === 1) {
      state.selectedSpecialistId = candidates[0].id;
      els.bookingSpecialistSelect.value = candidates[0].id;
    } else if (!candidates.some((c) => c.id === state.selectedSpecialistId)) {
      state.selectedSpecialistId = '';
    }

    updateSelectedSpecialistBanner();
    syncHourDropdown();
  }

  function syncHourDropdown() {
    if (!els.bookingHourSelect) return;
    const previousHour = els.bookingHourSelect.value;
    const selectedSpec = state.specialists.find((s) => s.id === state.selectedSpecialistId) || null;

    els.bookingHourSelect.replaceChildren();
    const placeholder = createEl('option', '', 'Select hour');
    placeholder.value = '';
    els.bookingHourSelect.appendChild(placeholder);

    const allowedHours = [];
    for (let h = config.bookingStartHour; h <= config.bookingEndHour; h += 1) {
      if (!selectedSpec || selectedSpec.slotHours.includes(h)) {
        allowedHours.push(h);
      }
    }

    allowedHours.forEach((hour) => {
      const opt = createEl('option', '', `${formatHourSlot(hour)} (${hour < 12 ? 'Morning' : 'Afternoon'})`);
      opt.value = String(hour);
      els.bookingHourSelect.appendChild(opt);
    });

    if (previousHour && allowedHours.includes(Number(previousHour))) {
      els.bookingHourSelect.value = previousHour;
    } else if (allowedHours.length > 0) {
      els.bookingHourSelect.value = String(allowedHours[0]);
    }
  }

  function updateSelectedSpecialistBanner() {
    if (!els.selectedSpecialistName || !els.selectedSpecialistMeta) return;
    const spec = state.specialists.find((s) => s.id === state.selectedSpecialistId);
    if (!spec) {
      els.selectedSpecialistName.textContent = 'Choose a specialist from the directory or dropdown';
      els.selectedSpecialistMeta.textContent = '';
      return;
    }
    els.selectedSpecialistName.textContent = `${spec.name}, ${spec.credentials}`;
    els.selectedSpecialistMeta.textContent = `${spec.department} · ${spec.room} · ${spec.consultationMinutes} min consultation`;
  }

  function selectSpecialistForBooking(specialistId, { scrollToForm = false } = {}) {
    const spec = state.specialists.find((s) => s.id === specialistId);
    if (!spec) return;

    state.selectedSpecialistId = spec.id;
    if (els.bookingDepartmentSelect) {
      els.bookingDepartmentSelect.value = spec.department;
    }
    syncSpecialistDropdown();
    if (els.bookingSpecialistSelect) {
      els.bookingSpecialistSelect.value = spec.id;
    }
    updateSelectedSpecialistBanner();
    syncHourDropdown();
    renderSpecialistsGrid();
    clearFieldError('specialistId');
    clearFieldError('department');

    if (scrollToForm && els.bookingForm) {
      els.bookingForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (els.patientNameInput) {
        els.patientNameInput.focus({ preventScroll: true });
      }
    }
  }

  function applyDirectoryFilter() {
    const measured = tracker.measureSync(
      'specialist_filter',
      () =>
        filterSpecialists(state.specialists, {
          department: state.selectedDepartment,
          searchQuery: state.searchQuery,
        }),
      { department: state.selectedDepartment, hasQuery: state.searchQuery.length > 0 }
    );
    state.filteredSpecialists = Array.isArray(measured.result) ? measured.result : [];
    renderSpecialistsGrid();
  }

  function resetFilters() {
    const defaultDept = state.departments.includes(config.defaultDepartment)
      ? config.defaultDepartment
      : 'All';
    state.selectedDepartment = defaultDept;
    state.searchQuery = '';
    if (els.searchInput) {
      els.searchInput.value = '';
    }
    applyDirectoryFilter();
    renderDepartmentTabs();
  }

  function clearFieldError(fieldKey) {
    const errorEl = doc.getElementById(`error-${fieldKey}`);
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.setAttribute('hidden', '');
    }
    const inputMap = {
      patientName: els.patientNameInput,
      patientEmail: els.patientEmailInput,
      patientPhone: els.patientPhoneInput,
      department: els.bookingDepartmentSelect,
      specialistId: els.bookingSpecialistSelect,
      appointmentDate: els.bookingDateInput,
      appointmentHour: els.bookingHourSelect,
      notes: els.bookingNotesInput,
    };
    const inputEl = inputMap[fieldKey];
    if (inputEl) {
      inputEl.classList.remove('is-invalid');
      inputEl.removeAttribute('aria-invalid');
    }
  }

  function clearAllFormErrors() {
    [
      'patientName',
      'patientEmail',
      'patientPhone',
      'department',
      'specialistId',
      'appointmentDate',
      'appointmentHour',
      'notes',
    ].forEach(clearFieldError);
    if (els.formErrorSummary) {
      els.formErrorSummary.textContent = '';
      els.formErrorSummary.setAttribute('hidden', '');
    }
  }

  function renderValidationErrors(errors) {
    clearAllFormErrors();
    const inputMap = {
      patientName: els.patientNameInput,
      patientEmail: els.patientEmailInput,
      patientPhone: els.patientPhoneInput,
      department: els.bookingDepartmentSelect,
      specialistId: els.bookingSpecialistSelect,
      appointmentDate: els.bookingDateInput,
      appointmentHour: els.bookingHourSelect,
      notes: els.bookingNotesInput,
    };

    const entries = Object.entries(errors);
    entries.forEach(([fieldKey, message]) => {
      const errorEl = doc.getElementById(`error-${fieldKey}`);
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.removeAttribute('hidden');
      }
      const inputEl = inputMap[fieldKey];
      if (inputEl) {
        inputEl.classList.add('is-invalid');
        inputEl.setAttribute('aria-invalid', 'true');
      }
    });

    if (els.formErrorSummary && entries.length > 0) {
      els.formErrorSummary.textContent = `Please resolve ${entries.length} validation ${
        entries.length === 1 ? 'issue' : 'issues'
      } before confirming your appointment.`;
      els.formErrorSummary.removeAttribute('hidden');
    }
  }

  function renderConfirmedBookings() {
    if (!els.confirmedBookingsList) return;
    els.confirmedBookingsList.replaceChildren();

    if (els.bookingsCount) {
      els.bookingsCount.textContent = `${state.bookings.length} scheduled`;
    }

    if (state.bookings.length === 0) {
      const empty = createEl('div', 'empty-state');
      empty.appendChild(createEl('h3', 'empty-state-title', 'No appointments scheduled yet'));
      empty.appendChild(
        createEl(
          'p',
          'empty-state-desc',
          'Complete the booking form above to confirm a consultation slot.'
        )
      );
      els.confirmedBookingsList.appendChild(empty);
      return;
    }

    state.bookings.forEach((booking) => {
      const item = createEl('article', 'booking-item');
      const main = createEl('div', 'booking-item-main');

      main.appendChild(
        createEl('span', 'booking-item-ref', `Confirmed · Ref ${booking.id}`)
      );
      main.appendChild(
        createEl(
          'h3',
          'booking-item-title',
          `${booking.specialistName} · ${booking.department}`
        )
      );
      main.appendChild(
        createEl(
          'p',
          'booking-item-meta tabular-nums',
          `${booking.appointmentDate} at ${formatHourSlot(booking.appointmentHour)} · ${booking.room} · Patient: ${booking.patientName}`
        )
      );
      if (booking.notes) {
        main.appendChild(createEl('p', 'booking-item-notes', `Notes: ${booking.notes}`));
      }

      const cancelBtn = createEl('button', 'btn-inline', 'Cancel');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', () => {
        state.bookings = state.bookings.filter((b) => b.id !== booking.id);
        saveStoredBookings(state.bookings, storage, logger);
        renderConfirmedBookings();
        logger.info({
          code: 'BOOKING_CANCELLED',
          source: 'bookingForm',
          message: `Cancelled appointment ${booking.id} for ${booking.patientName}.`,
          context: { bookingId: booking.id },
        });
        showToast(`Cancelled appointment ${booking.id}.`, 'warn');
      });

      item.append(main, cancelBtn);
      els.confirmedBookingsList.appendChild(item);
    });
  }

  function renderTimingsTable(entries = tracker.getEntries()) {
    if (!els.timingsTbody) return;
    const summary = tracker.getSummary();
    els.timingsTbody.replaceChildren();

    if (summary.length === 0 || entries.length === 0) {
      const row = createEl('tr');
      const cell = createEl('td', 'empty-cell', 'Waiting for measurements…');
      cell.colSpan = 4;
      row.appendChild(cell);
      els.timingsTbody.appendChild(row);
      return;
    }

    summary.forEach((rowStats) => {
      const tr = createEl('tr');
      const opCell = createEl('td', '', rowStats.operation);
      const lastCell = createEl('td', 'num-col', `${rowStats.lastMs.toFixed(2)} ms`);
      const avgCell = createEl('td', 'num-col', `${rowStats.avgMs.toFixed(2)} ms`);
      const countCell = createEl('td', 'num-col', String(rowStats.count));
      tr.append(opCell, lastCell, avgCell, countCell);
      els.timingsTbody.appendChild(tr);
    });
  }

  function renderDiagnosticsLogs(logs = logger.getLogs()) {
    if (!els.diagnosticsLogList) return;
    els.diagnosticsLogList.replaceChildren();

    if (logs.length === 0) {
      const empty = createEl('li', 'log-entry');
      empty.appendChild(createEl('p', 'log-message', 'No diagnostic events recorded yet.'));
      els.diagnosticsLogList.appendChild(empty);
      return;
    }

    logs.slice(0, 20).forEach((entry) => {
      const li = createEl('li', 'log-entry');
      const head = createEl('div', 'log-entry-head');
      const levelSpan = createEl(
        'span',
        `log-level-${entry.level}`,
        `[${entry.level.toUpperCase()}] ${entry.code}`
      );
      const timeText = entry.timestamp.slice(11, 19);
      const timeSpan = createEl('span', 'log-time tabular-nums', timeText);
      head.append(levelSpan, timeSpan);

      const msg = createEl('p', 'log-message', entry.message);
      li.append(head, msg);
      els.diagnosticsLogList.appendChild(li);
    });
  }

  async function refreshDirectory({ endpoint = config.specialistsEndpoint, customFetch = fetchImpl } = {}) {
    renderLoadingSkeletons();
    const outcome = await loadSpecialists({
      endpoint,
      fetchImpl: customFetch,
      tracker,
      logger,
    });

    state.specialists = outcome.specialists;
    state.directorySource = outcome.source;
    state.directoryError = outcome.error;
    state.departments = extractDepartments(outcome.specialists);

    if (
      state.selectedDepartment !== 'All' &&
      !state.departments.some((d) => d.toLowerCase() === state.selectedDepartment.toLowerCase())
    ) {
      state.selectedDepartment = 'All';
    }

    renderSummaryMetrics();
    renderDepartmentTabs();
    applyDirectoryFilter();
    populateFormSelects();

    if (!state.selectedSpecialistId && state.specialists.length > 0) {
      selectSpecialistForBooking(state.specialists[0].id, { scrollToForm: false });
    }
  }

  function handleBookingSubmit(event) {
    event.preventDefault();
    if (!els.bookingForm) return;

    const payload = {
      patientName: els.patientNameInput ? els.patientNameInput.value : '',
      patientEmail: els.patientEmailInput ? els.patientEmailInput.value : '',
      patientPhone: els.patientPhoneInput ? els.patientPhoneInput.value : '',
      department: els.bookingDepartmentSelect ? els.bookingDepartmentSelect.value : '',
      specialistId: els.bookingSpecialistSelect ? els.bookingSpecialistSelect.value : '',
      appointmentDate: els.bookingDateInput ? els.bookingDateInput.value : '',
      appointmentHour: els.bookingHourSelect ? els.bookingHourSelect.value : '',
      notes: els.bookingNotesInput ? els.bookingNotesInput.value : '',
    };

    const measured = tracker.measureSync(
      'booking_validation',
      () =>
        validateBookingInput(payload, config, {
          specialists: state.specialists,
          existingBookings: state.bookings,
        }),
      { department: payload.department || 'unset' }
    );

    const validation = measured.result;
    if (!validation || !validation.valid) {
      const errors = validation ? validation.errors : { form: 'Validation failed unexpectedly.' };
      renderValidationErrors(errors);
      logger.warn({
        code: 'BOOKING_VALIDATION_FAILED',
        source: 'bookingForm',
        message: `Blocked invalid booking submission (${Object.keys(errors).join(', ')}).`,
        context: { fields: Object.keys(errors) },
      });
      showToast('Please correct the highlighted booking fields.', 'error');
      return;
    }

    clearAllFormErrors();
    const refId = `CH-${String(Date.now()).slice(-6)}`;
    const newBooking = {
      id: refId,
      createdAt: new Date().toISOString(),
      ...validation.sanitized,
    };

    state.bookings = [newBooking, ...state.bookings];
    saveStoredBookings(state.bookings, storage, logger);
    renderConfirmedBookings();

    logger.info({
      code: 'BOOKING_CONFIRMED',
      source: 'bookingForm',
      message: `Confirmed ${refId} with ${newBooking.specialistName} on ${newBooking.appointmentDate} at ${formatHourSlot(newBooking.appointmentHour)}.`,
      context: { bookingId: refId, specialistId: newBooking.specialistId },
    });

    if (els.patientNameInput) els.patientNameInput.value = '';
    if (els.patientEmailInput) els.patientEmailInput.value = '';
    if (els.patientPhoneInput) els.patientPhoneInput.value = '';
    if (els.bookingNotesInput) els.bookingNotesInput.value = '';
    updateCharacterCounters();

    showToast(
      `Appointment ${refId} confirmed with ${newBooking.specialistName} on ${newBooking.appointmentDate} at ${formatHourSlot(newBooking.appointmentHour)}.`,
      'success'
    );
  }

  function wireEvents() {
    if (els.searchInput) {
      els.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        applyDirectoryFilter();
      });
    }

    if (els.resetFiltersBtn) {
      els.resetFiltersBtn.addEventListener('click', () => {
        resetFilters();
      });
    }

    if (els.bookingDepartmentSelect) {
      els.bookingDepartmentSelect.addEventListener('change', () => {
        state.selectedSpecialistId = '';
        syncSpecialistDropdown();
        clearFieldError('department');
      });
    }

    if (els.bookingSpecialistSelect) {
      els.bookingSpecialistSelect.addEventListener('change', (e) => {
        const chosenId = e.target.value;
        state.selectedSpecialistId = chosenId;
        if (chosenId) {
          selectSpecialistForBooking(chosenId, { scrollToForm: false });
        } else {
          updateSelectedSpecialistBanner();
          syncHourDropdown();
          renderSpecialistsGrid();
        }
        clearFieldError('specialistId');
      });
    }

    if (els.patientNameInput) {
      els.patientNameInput.addEventListener('input', () => {
        updateCharacterCounters();
        clearFieldError('patientName');
      });
    }

    if (els.patientEmailInput) {
      els.patientEmailInput.addEventListener('input', () => clearFieldError('patientEmail'));
    }

    if (els.patientPhoneInput) {
      els.patientPhoneInput.addEventListener('input', () => clearFieldError('patientPhone'));
    }

    if (els.bookingDateInput) {
      els.bookingDateInput.addEventListener('change', () => clearFieldError('appointmentDate'));
    }

    if (els.bookingHourSelect) {
      els.bookingHourSelect.addEventListener('change', () => clearFieldError('appointmentHour'));
    }

    if (els.bookingNotesInput) {
      els.bookingNotesInput.addEventListener('input', () => {
        updateCharacterCounters();
        clearFieldError('notes');
      });
    }

    if (els.bookingForm) {
      els.bookingForm.addEventListener('submit', handleBookingSubmit);
    }

    if (els.clearFormBtn) {
      els.clearFormBtn.addEventListener('click', () => {
        if (els.patientNameInput) els.patientNameInput.value = '';
        if (els.patientEmailInput) els.patientEmailInput.value = '';
        if (els.patientPhoneInput) els.patientPhoneInput.value = '';
        if (els.bookingNotesInput) els.bookingNotesInput.value = '';
        clearAllFormErrors();
        updateCharacterCounters();
      });
    }

    if (els.reloadDirectoryBtn) {
      els.reloadDirectoryBtn.addEventListener('click', () => {
        refreshDirectory();
      });
    }

    if (els.simulateFallbackBtn) {
      els.simulateFallbackBtn.addEventListener('click', () => {
        refreshDirectory({
          endpoint: '/non-existent-directory.json',
          customFetch: async () => {
            throw new Error('Simulated network outage (HTTP 503)');
          },
        });
        showToast('Simulated directory outage; fallback specialists activated.', 'warn');
      });
    }

    if (els.clearLogsBtn) {
      els.clearLogsBtn.addEventListener('click', () => {
        logger.clear();
      });
    }
  }

  // Subscribe live UI panels to tracker & logger updates
  const unsubTracker = tracker.subscribe((entries) => {
    renderTimingsTable(entries);
  });
  const unsubLogger = logger.subscribe((logs) => {
    renderDiagnosticsLogs(logs);
  });

  setupImageFallbacks();
  applyConfigToShell();
  wireEvents();
  renderConfirmedBookings();
  renderTimingsTable();
  renderDiagnosticsLogs();

  const readyPromise = refreshDirectory();

  return {
    state,
    readyPromise,
    refreshDirectory,
    selectSpecialistForBooking,
    destroy() {
      unsubTracker();
      unsubLogger();
      if (state.toastTimer) clearTimeout(state.toastTimer);
    },
  };
}
