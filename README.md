# City Harbor Medical Center — Hospital Appointment Booking

A modular vanilla JavaScript, semantic HTML5, and CSS3 hospital appointment booking application powered by Vite and Vitest. Built with externalized configuration, resilient asynchronous directory loading, strict input validation, live performance timing instrumentation, and non-crashing structured diagnostic logging.

## Architecture & Design Notes

### Semantic HTML5 & Responsive CSS3 Layout
- **Landmarks**: Uses semantic `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`, and `<footer>` elements (`index.html`) with skip links and `aria-live` status regions.
- **Responsive Layout**: Combines Flexbox (top navigation bar, filter toolbar, form actions, card rows) and CSS Grid (hero split, 4-column clinic summary strip, `auto-fill` specialist directory grid, 2-column booking & diagnostics workspace).
- **Fluid Typography**: Uses CSS `clamp()` scaling across display headings, section titles, and body prose (`src/styles/clinic.css`), paired with `font-variant-numeric: tabular-nums` and `IBM Plex Mono` for vertically aligned schedules and timing tables.
- **Accessibility & Motion**: Enforces visible `:focus-visible` outlines, $\ge 44\text{px}$ interactive targets, non-color-only state labels (`[INFO]`, `[WARN]`, `[ERROR]`, `Fallback Active`), and `prefers-reduced-motion` compliance.

### Externalized Configuration (`src/config/clinicConfig.js`)
All 10 clinic settings are externalized in `.env` and `.env.example` and resolved through `resolveClinicConfig(import.meta.env)`:

| Environment Variable | Normalized Key | Default | Validation Rule |
| :--- | :--- | :--- | :--- |
| `VITE_HOSPITAL_NAME` | `hospitalName` | `"City Harbor Medical Center"` | Non-empty trimmed string ($\le 120$ chars) |
| `VITE_SPECIALISTS_ENDPOINT` | `specialistsEndpoint` | `"/specialists-seed.json"` | Safe relative path or `http(s)://` URL |
| `VITE_DEFAULT_DEPARTMENT` | `defaultDepartment` | `"All"` | Non-empty trimmed string ($\le 60$ chars) |
| `VITE_MAX_PATIENT_NAME_LEN` | `maxPatientNameLen` | `80` | Integer in `[10, 200]` |
| `VITE_MAX_NOTES_LEN` | `maxNotesLen` | `400` | Integer in `[20, 2000]` |
| `VITE_MIN_LEAD_DAYS` | `minLeadDays` | `0` | Integer in `[0, 365]` ($\le$ `maxLeadDays`) |
| `VITE_MAX_LEAD_DAYS` | `maxLeadDays` | `90` | Integer in `[1, 730]` ($\ge$ `minLeadDays`) |
| `VITE_BOOKING_START_HOUR` | `bookingStartHour` | `8` | Integer in `[0, 22]` ($<$ `bookingEndHour`) |
| `VITE_BOOKING_END_HOUR` | `bookingEndHour` | `18` | Integer in `[1, 23]` ($>$ `bookingStartHour`) |
| `VITE_TOAST_DURATION_MS` | `toastDurationMs` | `4200` | Integer in `[1000, 30000]` |

### Resilience, Validation & Diagnostics
- **Async Specialist Loading & Fallback (`src/services/specialistService.js`)**: Loads `public/specialists-seed.json` via `fetch`. Network failures, non-OK HTTP responses, malformed JSON, or empty/invalid arrays trigger structured error logging (`DIRECTORY_FALLBACK_ACTIVE`) and seamlessly switch to `FALLBACK_SPECIALISTS` without crashing.
- **Strict Validation (`src/utils/bookingValidator.js`)**: Rejects empty/whitespace strings, oversized inputs, impossible calendar dates (e.g., `2026-02-30`), out-of-range lead days/hours, slot double-bookings, and wrong JavaScript types (`null`, arrays, plain objects, booleans, `NaN`, `Infinity`, floats).
- **Non-Crashing Logger (`src/utils/diagnosticLogger.js`)**: Safely serializes `Error` instances, circular object references (`[Circular]`), oversized payloads, and listener exceptions without throwing.

## Measured Performance Timings

Measured with `src/utils/performanceTracker.js` across 20 consecutive runs of each instrumented operation against `public/specialists-seed.json` (8 specialists):

| Operation | Instrument Method | Runs | Min (ms) | Avg (ms) | Max (ms) | Last (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| `directory_fetch` | `measureAsync` | 20 | 0.04 | 0.10 | 0.67 | 0.04 |
| `specialist_filter` | `measureSync` | 20 | 0.01 | 0.03 | 0.26 | 0.01 |
| `booking_validation` | `measureSync` | 20 | 0.02 | 0.14 | 1.67 | 0.02 |

Live timing metrics are also continuously updated in the **System Timings** table in the application's `<aside>` diagnostics panel during user interactions.

## Local Development & Test Commands

```bash
# Install dependencies
npm install

# Start Vite development server on port 3000
npm run dev

# Run automated Vitest suite (unit + edge-case + jsdom integration tests)
npm test

# Watch mode for tests
npm run test:watch

# Type-check / lint
npm run lint

# Build production bundle to dist/
npm run build
```

## Continuous Integration

`.github/workflows/ci.yml` runs on every push and pull request (`npm ci`, `npm test`, `npm run lint`, and `npm run build`).
