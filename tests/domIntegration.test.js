import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveClinicConfig } from '../src/config/clinicConfig.js';
import { createPerformanceTracker } from '../src/utils/performanceTracker.js';
import { createDiagnosticLogger } from '../src/utils/diagnosticLogger.js';
import { addDaysToDateString, toLocalDateString } from '../src/utils/bookingValidator.js';
import { mountHospitalApp } from '../src/ui/clinicApp.js';

const indexHtmlPath = path.resolve(process.cwd(), 'index.html');
const indexHtmlContent = fs.readFileSync(indexHtmlPath, 'utf-8');
const seedJson = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/specialists-seed.json'), 'utf-8')
);

describe('Hospital Appointment Booking DOM integration', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = indexHtmlContent;
    window.localStorage.clear();
  });

  it('renders semantic HTML5 landmarks and completes filter + booking + fallback recovery flows', async () => {
    ['header', 'nav', 'main', 'section', 'article', 'aside', 'footer'].forEach((tag) => {
      if (tag !== 'article') {
        expect(document.querySelector(tag)).not.toBeNull();
      }
    });

    const config = resolveClinicConfig({
      VITE_HOSPITAL_NAME: 'Test Harbor Clinic',
      VITE_SPECIALISTS_ENDPOINT: '/specialists-seed.json',
      VITE_DEFAULT_DEPARTMENT: 'All',
    });
    const tracker = createPerformanceTracker();
    const logger = createDiagnosticLogger();

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => seedJson,
    }));

    const app = mountHospitalApp({
      doc: document,
      config,
      tracker,
      logger,
      storage: window.localStorage,
      fetchImpl: fetchMock,
    });

    await app.readyPromise;

    // Specialist <article> cards rendered
    const cards = document.querySelectorAll('#specialists-grid article.specialist-card');
    expect(cards.length).toBe(seedJson.length);

    // Filter by search input
    const searchInput = document.getElementById('specialist-search');
    searchInput.value = 'Cardiology';
    searchInput.dispatchEvent(new Event('input'));
    expect(document.querySelectorAll('#specialists-grid article.specialist-card').length).toBe(2);

    // Submit invalid empty form first -> shows inline validation errors without crashing
    const form = document.getElementById('booking-form');
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(document.getElementById('form-error-summary').hidden).toBe(false);

    // Fill valid fields and submit
    document.getElementById('patient-name').value = 'Liam Chen';
    document.getElementById('patient-email').value = 'liam.chen@example.com';
    document.getElementById('patient-phone').value = '+1 555 820 4411';
    document.getElementById('booking-date').value = addDaysToDateString(toLocalDateString(), 2);
    document.getElementById('booking-notes').value = 'Routine checkup';

    form.dispatchEvent(new Event('submit', { cancelable: true }));

    const bookingArticles = document.querySelectorAll('#confirmed-bookings-list article.booking-item');
    expect(bookingArticles.length).toBe(1);
    expect(bookingArticles[0].textContent).toContain('Liam Chen');

    // Performance timings table should include directory_fetch, specialist_filter, booking_validation
    const timingsText = document.getElementById('timings-tbody').textContent;
    expect(timingsText).toContain('directory_fetch');
    expect(timingsText).toContain('specialist_filter');
    expect(timingsText).toContain('booking_validation');

    // Simulate fallback via diagnostic button
    document.getElementById('simulate-fallback-btn').click();
    await new Promise((r) => setTimeout(r, 20));
    expect(document.getElementById('metric-directory-source').textContent).toBe('Fallback Active');
    expect(document.getElementById('directory-notice').hidden).toBe(false);

    app.destroy();
  });
});
