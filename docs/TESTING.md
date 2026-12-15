# Testing

## Test commands

```bash
npm test                    # all tests, single run
npm run test:watch          # watch mode
npx vitest run tests/unit   # one folder
npm run validate            # typecheck + lint + tests + build + manifest validation
```

## Test setup

- **Runner:** Vitest 5 with the jsdom environment (`vitest.config.ts`).
- **Chrome API:** `tests/setup/chromeMock.ts` is an in-memory stand-in for the `chrome.*` calls
  QuizPilot makes (runtime messaging, `storage.session`, `tabs`, `scripting`, `sidePanel`,
  `windows`). It is installed per test with `vi.stubGlobal` and removed afterwards.
- **Fake background:** `tests/setup/fakeBackground.ts` connects the mock's messaging to the _real_
  `SessionController` and message router, so UI tests cover click → request → state machine →
  broadcast → re-render end to end. Only page injection is faked.
- **UI:** Testing Library with `user-event`. Elements are found by accessible role and name, so
  the tests also check labelling.

## Coverage

| Area               | File                                      | Tests | What is covered                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ----------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session controller | `tests/unit/sessionController.test.ts`    | 35    | Initial state; start, activate, pause, resume, stop, fail; duration with and without pauses; invalid transitions; invalid tab ids; duplicate and concurrent starts; persistence order; restore of ACTIVE/PAUSED; interrupted STARTING → ERROR; corrupt or unreadable storage; failing saves; listeners, unsubscribe, dispose, throwing listener |
| Message validation | `tests/unit/messages.test.ts`             | 26    | Every valid request; unknown types, prototype keys, missing, wrong or extra fields, non-plain objects; broadcast, content and response validators                                                                                                                                                                                               |
| Messaging client   | `tests/unit/messaging.test.ts`            | 9     | Success and error replies; missing response; malformed response; retry on unreachable worker; `NO_RECEIVER`; other transport errors; timeout; broadcast filtering by sender and shape                                                                                                                                                           |
| Message router     | `tests/integration/messageRouter.test.ts` | 17    | Sender checks (other extension, content script, web URL, no URL); malformed messages; start → ACTIVE; blocked page → ERROR; duplicate start; stop while connecting; pause, resume, stop, status; invalid transition; side panel open and failure; internal errors                                                                               |
| Service worker     | `tests/integration/serviceWorker.test.ts` | 9     | Top-level listener registration; start with injection, handshake, persistence and broadcasts; **state restored after a simulated worker restart**; stop detaches the page; blocked page; tab closed → stopped; tab navigation → disconnected; content-script sender refused                                                                     |
| Content script     | `tests/integration/contentScript.test.ts` | 4     | Handshake; no duplicate listeners on re-injection; ignores other senders and unknown messages; detach removes the listener                                                                                                                                                                                                                      |
| Popup UI           | `tests/integration/popup.test.tsx`        | 9     | Inactive rendering with no fabricated data; Start sends `START_SESSION` with the active tab id; Stop; Pause/Resume; page-blocked error; unreachable background; broadcast updates; Open Side Panel; keyboard operation                                                                                                                          |
| Side panel UI      | `tests/integration/sidepanel.test.tsx`    | 3     | "No active practice session" and future-phase empty states; session start/stop with real activity entries; accessible settings toggle listing permissions                                                                                                                                                                                       |
| UI helpers         | `tests/unit/uiHelpers.test.ts`            | 10    | Duration formatting; website status text; activity descriptions                                                                                                                                                                                                                                                                                 |
| Manifest           | `tests/unit/manifest.test.ts`             | 5     | MV3; version matches `package.json`; exactly the four approved permissions and no site access; strict CSP; entry paths; icons exist                                                                                                                                                                                                             |

The built extension is also checked by `npm run validate:manifest` (`scripts/validate-manifest.mjs`):
MV3 shape, permission allow-list, no host permissions or static content scripts, safe CSP, every
referenced file present in `dist/`, no remote resources in the HTML pages, and a content script
with no ES-module syntax.

A code-coverage percentage tool is not installed in Phase 1. The table above is a functional
coverage map.

## Phase 1 test results

Recorded on 2026-12-15 (Windows 11, Node 22.22.0, npm 10.9.4) with `npm run validate`, exit code 0:

| Check                       | Result                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`         | ✅ passed, no errors                                                                                                  |
| `npm run lint`              | ✅ passed, no errors or warnings                                                                                      |
| `npm test`                  | ✅ 10 test files, **127 / 127 tests passed**                                                                          |
| `npm run build`             | ✅ succeeded (pages and worker, then content script)                                                                  |
| `npm run validate:manifest` | ✅ `Manifest valid: MV3, v0.1.0, permissions [storage, sidePanel, activeTab, scripting], 10 referenced files present` |

**Mutation check:** during development, the duplicate-start guard was deliberately broken, and 7
tests failed as expected. They passed again once it was restored.

**Visual check:** the built popup (idle, active, error) and side panel (with settings, at 360 px
width) were rendered in headless Chrome with a stubbed `chrome` API and inspected. This checked
layout only, not extension behaviour.

## Manual verification in Chrome (required)

Automated tests use a mocked Chrome API. These checks must be done in a real Chrome
profile after `npm run build`:

| #   | Step                                                                                    | Expected                                                                                              |
| --- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | `chrome://extensions/` → Developer mode → Load unpacked → `dist/`                       | Loads with no errors; no "Errors" button on the card                                                  |
| 2   | Check the permission details on the card                                                | Only storage, side panel, active tab and scripting. **No "Read and change data on websites" warning** |
| 3   | Open `https://example.com`, click the QuizPilot icon                                    | Popup shows _Inactive_ and "Waiting for supported practice environment"                               |
| 4   | Click **Start Session**                                                                 | Status _Active_, website "Connected to the session tab", duration counts up                           |
| 5   | Click **Open Side Panel**                                                               | Side panel opens on the right and shows the same session                                              |
| 6   | **Pause** in the side panel, wait, then **Resume**                                      | Duration freezes while paused; activity lists paused and resumed                                      |
| 7   | Close and reopen the popup                                                              | Same session and duration (state comes from the worker)                                               |
| 8   | Service worker → Inspect → close DevTools, wait about 30 s (worker stops), reopen popup | Session still _Active_, with the duration continuing correctly                                        |
| 9   | Reload the page                                                                         | Website status says the tab was reloaded and to restart the session                                   |
| 10  | **Stop Session**                                                                        | Status _Stopped_, duration frozen                                                                     |
| 11  | Open `chrome://extensions/` in a tab, click the icon, Start                             | _Error_ with an explanation that browser pages are blocked                                            |
| 12  | Start on a page, then close that tab                                                    | Session becomes _Stopped_                                                                             |

**Phase 1 result (2026-12-15, Chrome 159, Windows 11): all 12 steps passed.** They were run by a
one-off Puppeteer script against the real `dist/` build in a temporary profile, using real toolbar
activation, `https://example.com`, and a forced service-worker stop. It also confirmed that Start on
a tab without an `activeTab` grant explains what to do, and works after clicking the toolbar icon
there. The script is not part of this repository.

## Why there are no Playwright tests yet

Driving a real extension needs headed Chromium with `--load-extension`, which is slow and flaky on
CI, and in Phase 1 it would only repeat what the integration tests already cover. Browser-level
tests become worthwhile in Phase 2, when the content script reads real page structures.
