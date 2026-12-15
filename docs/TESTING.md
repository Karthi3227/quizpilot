# Testing

## Test commands

```bash
npm test                    # unit and integration tests
npm run test:watch          # watch mode
npx vitest run tests/unit   # one folder
npm run test:e2e            # real Chrome (opens a window)
npm run benchmark           # real-Chrome speed measurements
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

| Area               | File                                      | Tests | What is covered                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | ----------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Session controller | `tests/unit/sessionController.test.ts`    | 35    | Initial state; start, activate, pause, resume, stop, fail; duration with and without pauses; invalid transitions; invalid tab ids; duplicate and concurrent starts; persistence order; restore of ACTIVE/PAUSED; interrupted STARTING → ERROR; corrupt or unreadable storage; failing saves; listeners, unsubscribe, dispose, throwing listener                                                              |
| Message validation | `tests/unit/messages.test.ts`             | 26    | Every valid request; unknown types, prototype keys, missing, wrong or extra fields, non-plain objects; broadcast, content and response validators                                                                                                                                                                                                                                                            |
| Messaging client   | `tests/unit/messaging.test.ts`            | 9     | Success and error replies; missing response; malformed response; retry on unreachable worker; `NO_RECEIVER`; other transport errors; timeout; broadcast filtering by sender and shape                                                                                                                                                                                                                        |
| Message router     | `tests/integration/messageRouter.test.ts` | 17    | Sender checks (other extension, content script, web URL, no URL); malformed messages; start → ACTIVE; blocked page → ERROR; duplicate start; stop while connecting; pause, resume, stop, status; invalid transition; side panel open and failure; internal errors                                                                                                                                            |
| Service worker     | `tests/integration/serviceWorker.test.ts` | 21    | Top-level listener registration; start with injection, handshake, persistence and broadcasts; **state restored after a simulated worker restart**; stop detaches the page; blocked page; tab closed → stopped; tab navigation → disconnected; content-script session commands refused; page reports accepted only from the session tab, frame and session; stop erases stored questions; reload reconnection |
| Content script     | `tests/integration/contentScript.test.ts` | 14    | Handshake; no duplicate listeners on re-injection; ignores other senders and unknown messages; detach removes the listener; monitoring start, pause and stop; unsupported page; retry; replacing a stale copy                                                                                                                                                                                                |
| Popup UI           | `tests/integration/popup.test.tsx`        | 9     | Inactive rendering with no fabricated data; Start sends `START_SESSION` with the active tab id; Stop; Pause/Resume; page-blocked error; unreachable background; broadcast updates; Open Side Panel; keyboard operation                                                                                                                                                                                       |
| Side panel UI      | `tests/integration/sidepanel.test.tsx`    | 10    | Empty state; detection status, question, options, history and clearing; markup shown as text; clearing on stop; session start/stop with real activity entries; accessible settings toggle listing permissions                                                                                                                                                                                                |
| UI helpers         | `tests/unit/uiHelpers.test.ts`            | 10    | Duration formatting; website status text; activity descriptions                                                                                                                                                                                                                                                                                                                                              |
| Manifest           | `tests/unit/manifest.test.ts`             | 5     | MV3; version matches `package.json`; exactly the four approved permissions and no site access; strict CSP; entry paths; icons exist                                                                                                                                                                                                                                                                          |
| Page extraction    | `tests/integration/detection.test.ts`     | 36    | All 25 simulator scenarios through the real observer, adapter and detector; start and stop; unsupported pages; visible text only                                                                                                                                                                                                                                                                             |
| Question text      | `tests/unit/detectionText.test.ts`        | 38    | Normalizing, classifying, validating, fingerprints                                                                                                                                                                                                                                                                                                                                                           |
| Question detector  | `tests/unit/questionDetector.test.ts`     | 15    | Event order, duplicates, updates, invalid input, timeouts, stop                                                                                                                                                                                                                                                                                                                                              |

The built extension is also checked by `npm run validate:manifest` (`scripts/validate-manifest.mjs`):
MV3 shape, permission allow-list, no host permissions or static content scripts, safe CSP, every
referenced file present in `dist/`, no remote resources in the HTML pages, and a content script
with no ES-module syntax.

A code-coverage percentage tool is not installed. The table above is a functional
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

## Manual verification in Chrome

Most of these are now automated by `npm run test:e2e`. Use the list to check UI changes by hand:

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
| 9   | Reload the page                                                                         | Briefly disconnected, then connected again (Phase 1 required a restart)                               |
| 10  | **Stop Session**                                                                        | Status _Stopped_, duration frozen                                                                     |
| 11  | Open `chrome://extensions/` in a tab, click the icon, Start                             | _Error_ with an explanation that browser pages are blocked                                            |
| 12  | Start on a page, then close that tab                                                    | Session becomes _Stopped_                                                                             |

**Phase 1 result (2026-12-15, Chrome 159, Windows 11): all 12 steps passed.** They were run by a
one-off Puppeteer script against the real `dist/` build in a temporary profile, using real toolbar
activation, `https://example.com`, and a forced service-worker stop. It also confirmed that Start on
a tab without an `activeTab` grant explains what to do, and works after clicking the toolbar icon
there.

## Phase 2 test results

Recorded on 2026-12-15 (Windows 11, Node 22.22.0, Chrome 159.0.8154.58).

| Check              | Result                                                              |
| ------------------ | ------------------------------------------------------------------- |
| `npm run validate` | ✅ exit code 0, **245 / 245** unit and integration tests passed     |
| `npm run test:e2e` | ✅ **48 / 48** checks passed in real Chrome, including 25 scenarios |

`tests/e2e/run.mjs` uses the real `dist/` build, a temporary profile and `puppeteer-core`. It checks
every simulator scenario (exact event order, question and options in the side panel), that nothing is
read while paused or after Stop, that Stop erases stored questions, page reload, a forced worker stop,
an unsupported page (`https://example.com`, so it needs internet access), tab closing, and reloading the
extension while the page stays open.

**Not tested:** Mentimeter or any other quiz site, other browsers, and hidden or background tabs.

## Benchmarks (local simulator only)

`npm run benchmark`, 300 different questions rendered one at a time, on an Intel Core i5-11400H. Times
in milliseconds. These say nothing about speed on other websites.

| Measurement (ms)   | Samples | Min   | Median | P95   | P99   | Max   | Target | P95 in target |
| ------------------ | ------- | ----- | ------ | ----- | ----- | ----- | ------ | ------------- |
| mutationDetection  | 301     | 0.00  | 25.90  | 26.80 | 27.10 | 27.30 | < 50   | yes           |
| questionExtraction | 300     | 0.00  | 0.20   | 0.30  | 0.40  | 1.30  | < 100  | yes           |
| optionExtraction   | 300     | 0.00  | 0.10   | 0.30  | 0.50  | 0.80  | < 100  | yes           |
| normalization      | 300     | 0.00  | 0.10   | 0.20  | 0.20  | 1.00  | < 20   | yes           |
| endToEnd           | 300     | 25.30 | 26.30  | 27.30 | 27.80 | 28.60 | < 200  | yes           |
| pageToSidePanel    | 300     | 28.30 | 29.80  | 31.90 | 34.00 | 40.10 | none   | n/a           |

Extracted: 300, failed: 0, duplicates ignored: 0, not shown in panel: 0.

Detection deliberately waits 25 ms for page changes to settle, which is most of the total.
_pageToSidePanel_ runs from the page change until the question is in the side panel's DOM; it has no
target and compares clocks of two processes, so treat it as approximate.
