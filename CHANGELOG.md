# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.5.0] — Mentimeter quiz slides

### Added

- Reading of timed "choose an answer" quiz slides on `menti.com`, using visible text only. The suggestion appears after the options close, not while the question can still be answered.
- Real-Chrome tests on a local copy of the slide's structure.

## [0.4.0] — Phase 4: Automatic cloud fallback

### Added

- While cloud AI is on, questions without a reliable local answer go to Groq automatically.
- Saved replies, one request at a time, cancelling on a new question, Pause or Stop, one limited retry, and waiting out rate limits.
- Answer status line, **Retry Groq** after a failure, and **Check with Groq** on local answers.
- Fallback benchmark with a fake Groq (`npm run benchmark:fallback`) and a test of the real one (`npm run test:groq`).

### Changed

- **Turning cloud AI on now allows automatic sending.** Before, each question needed a click on **Ask Cloud AI**, which is gone.

### Tested

- The real Groq service, once, on the 37 benchmark questions the local engine leaves open: 23 of 24 answerable questions right.

## [0.3.0] — Phase 3: Hybrid intelligence

### Added

- Local answer engine: numerical solvers, rules, and a 339-concept knowledge base with sources.
- Side panel answers with explanation, method, measured confidence, time and evidence, and honest "Not sure" and "No local answer" states.
- Optional cloud AI through Groq: off by default, one click per question, key kept in memory only.
- Benchmark of 134 questions with a locked held-out set, answer scoring (`npm run benchmark:answers`) and a source checker.

### Changed

- New optional host permission for `https://api.groq.com/*`, and a CSP that blocks all other sites.
- Browser tests no longer fail when another window covers the test window.

### Not included

- Testing with the real Groq service, and human review of the benchmark answers.

## [0.2.0] — Phase 2: Question detection

### Added

- Question detection: page observer, adapter interface, visible-text extraction, normalization, classification, validation and duplicate detection.
- Local quiz simulator with 25 scenarios (`npm run simulator`).
- Side panel: detection status, current question with options and extraction details, up to 20 recent questions, and separate clear buttons.
- Validated detection messages between the page, service worker and side panel.
- Automatic reconnection after a page reload when Chrome still grants access.
- Real-Chrome tests (`npm run test:e2e`) and benchmarks (`npm run benchmark`), using `puppeteer-core` as a development dependency.

### Changed

- Stop Session now also clears the current question and history.
- Privacy and UI wording now says what is read, and when.
- The content script is replaced correctly when the extension was reloaded while the page stayed open.

### Fixed

- After an update without reloading the extension, the side panel now says to reload it instead of showing "Unrecognized or malformed message".

### Not included

- Mentimeter support: not built or tested yet.

## [0.1.0] — Phase 1: Foundation

### Added

- Repository initialized with `.gitignore`, `.gitattributes`, MIT license, README, phase tracker and changelog.
- Tooling: React 19, TypeScript 6 (strict), Vite 8, Tailwind CSS 4, ESLint 10 (typescript-eslint, react-hooks, no-eval rules), Prettier, Vitest 5 with jsdom and Testing Library.
- Shared constants and a scoped logger (`src/shared/constants.ts`, `src/utils/logger.ts`).
- Manifest V3 (`manifest.json`) with minimal permissions: `storage`, `sidePanel`, `activeTab`, `scripting`; no host permissions, no static content scripts.
- Vite multi-entry build (popup, side panel, module service worker) plus a separate IIFE build for the on-demand content script.
- Dependency-free icon generator (`scripts/generate-icons.mjs`) and generated icons.
- Build validator (`scripts/validate-manifest.mjs`): MV3 shape, permission allow-list, CSP, referenced files, import-free content script.
- Session controller (`src/session/`): UI-independent state machine (IDLE, STARTING, ACTIVE, PAUSED, STOPPED, ERROR), duplicate-start protection, timestamp-based duration, `chrome.storage.session` persistence and safe restoration after service-worker restarts.
- Typed messaging (`src/shared/messages.ts`, `messaging.ts`): strict runtime validation, sender checks, timeouts, single retry, and typed error codes for missing, malformed or unreachable replies.
- Service worker router, on-demand page connector (activeTab + scripting) and a handshake-only content script that reads no page content.
- 99 unit and integration tests for the controller, messaging, router, service worker and content script.
- Popup: brand header, session status badge, live duration, website status, Start / Pause-Resume / Stop controls wired to the service worker, Open Side Panel (called within the user gesture), and a clear Phase 1 notice.
- Shared UI components (`StatusBadge`, `Button` with variants, `SessionCard`, `SessionControls`, `EmptyState`, `SectionHeader`, `ActivityIndicator`, `AppHeader`, `ErrorBanner`) and hooks (`useSession`, `useDuration`, `useOpenSidePanel`).
- Side panel: session card and controls, "Current question" placeholder with honest empty states, activity list of state changes observed while open, and a settings view listing permissions and their purpose.
- UI tests for the popup and side panel, run against the real controller and router through a mocked Chrome API: rendering, Start, Stop, Pause/Resume, error display, broadcasts, Open Side Panel, keyboard operation, empty states, activity and settings. Plus manifest and UI helper tests (126 tests in total).

### Fixed

- Side panel activity no longer drops quick intermediate transitions (e.g. "Session starting") when React batches updates.
- Documentation: README, `docs/ARCHITECTURE.md`, `DEVELOPMENT.md`, `TESTING.md` (with recorded Phase 1 results and a manual Chrome checklist), `SECURITY.md`, `PRIVACY.md`, and a full acceptance-criteria tracker in `PHASE_STATUS.md`.
- `package.json` `engines`: Node `^22.13.0 || >=24.0.0` (the minimum required by Vitest 5 and ESLint 10).
- GitHub remote `origin` (https://github.com/Karthi3227/quizpilot); `main` and `develop` pushed.
- Access errors now distinguish a tab that still needs a toolbar-icon click from a page Chrome blocks for all extensions, instead of calling both "not supported".
- All 12 real-Chrome verification steps passed on Chrome 159.
