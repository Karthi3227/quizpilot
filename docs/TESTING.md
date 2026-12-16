# Testing

## Test commands

```bash
npm test                    # unit and integration tests
npm run test:watch          # watch mode
npx vitest run tests/unit   # one folder
npm run test:e2e            # real Chrome (opens a window)
npm run benchmark           # real-Chrome speed measurements
npm run benchmark:answers   # answer accuracy on the tuning questions
npm run benchmark:fallback  # cloud fallback speed, with a fake Groq
npm run test:groq           # the real Groq, with your own key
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

| Area                      | File                                      | Tests | What is covered                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ----------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Session controller        | `tests/unit/sessionController.test.ts`    | 35    | Initial state; start, activate, pause, resume, stop, fail; duration with and without pauses; invalid transitions; invalid tab ids; duplicate and concurrent starts; persistence order; restore of ACTIVE/PAUSED; interrupted STARTING → ERROR; corrupt or unreadable storage; failing saves; listeners, unsubscribe, dispose, throwing listener                                                              |
| Message validation        | `tests/unit/messages.test.ts`             | 26    | Every valid request; unknown types, prototype keys, missing, wrong or extra fields, non-plain objects; broadcast, content and response validators                                                                                                                                                                                                                                                            |
| Messaging client          | `tests/unit/messaging.test.ts`            | 10    | Success and error replies; missing response; malformed response; retry on unreachable worker; `NO_RECEIVER`; other transport errors; timeout; broadcast filtering by sender and shape                                                                                                                                                                                                                        |
| Message router            | `tests/integration/messageRouter.test.ts` | 17    | Sender checks (other extension, content script, web URL, no URL); malformed messages; start → ACTIVE; blocked page → ERROR; duplicate start; stop while connecting; pause, resume, stop, status; invalid transition; side panel open and failure; internal errors                                                                                                                                            |
| Service worker            | `tests/integration/serviceWorker.test.ts` | 21    | Top-level listener registration; start with injection, handshake, persistence and broadcasts; **state restored after a simulated worker restart**; stop detaches the page; blocked page; tab closed → stopped; tab navigation → disconnected; content-script session commands refused; page reports accepted only from the session tab, frame and session; stop erases stored questions; reload reconnection |
| Content script            | `tests/integration/contentScript.test.ts` | 14    | Handshake; no duplicate listeners on re-injection; ignores other senders and unknown messages; detach removes the listener; monitoring start, pause and stop; unsupported page; retry; replacing a stale copy                                                                                                                                                                                                |
| Popup UI                  | `tests/integration/popup.test.tsx`        | 9     | Inactive rendering with no fabricated data; Start sends `START_SESSION` with the active tab id; Stop; Pause/Resume; page-blocked error; unreachable background; broadcast updates; Open Side Panel; keyboard operation                                                                                                                                                                                       |
| Side panel UI             | `tests/integration/sidepanel.test.tsx`    | 10    | Empty state; detection status, question, options, history and clearing; markup shown as text; clearing on stop; session start/stop with real activity entries; accessible settings toggle listing permissions                                                                                                                                                                                                |
| UI helpers                | `tests/unit/uiHelpers.test.ts`            | 10    | Duration formatting; website status text; activity descriptions                                                                                                                                                                                                                                                                                                                                              |
| Manifest                  | `tests/unit/manifest.test.ts`             | 5     | MV3; version matches `package.json`; exactly the four approved permissions and no site access; strict CSP; entry paths; icons exist                                                                                                                                                                                                                                                                          |
| Page extraction           | `tests/integration/detection.test.ts`     | 36    | All 25 simulator scenarios through the real observer, adapter and detector; start and stop; unsupported pages; visible text only                                                                                                                                                                                                                                                                             |
| Question text             | `tests/unit/detectionText.test.ts`        | 38    | Normalizing, classifying, validating, fingerprints                                                                                                                                                                                                                                                                                                                                                           |
| Question detector         | `tests/unit/questionDetector.test.ts`     | 15    | Event order, duplicates, updates, invalid input, timeouts, stop                                                                                                                                                                                                                                                                                                                                              |
| Numerical solvers         | `tests/unit/solvers.test.ts`              | 50    | Hand-worked answers for every solver; unused numbers, missing inputs and ties give no result                                                                                                                                                                                                                                                                                                                 |
| Answer engine             | `tests/unit/engine.test.ts`               | 24    | Method choice, uncertain and unresolved questions, option order, answer format validation                                                                                                                                                                                                                                                                                                                    |
| Knowledge and dataset     | `tests/unit/knowledge.test.ts`            | 21    | Complete entries, unique names, search, locked split, recalculated answers, calibration                                                                                                                                                                                                                                                                                                                      |
| Groq client               | `tests/unit/groq.test.ts`                 | 20    | What is sent, reply validation, errors, timeout and cancelling, with a mock server                                                                                                                                                                                                                                                                                                                           |
| Cloud fallback            | `tests/unit/fallback.test.ts`             | 22    | When Groq is asked; saved replies, cancelling, pause, stop, rate limits, rejected key                                                                                                                                                                                                                                                                                                                        |
| Answers in the side panel | `tests/integration/answers.test.tsx`      | 26    | Local answers, opt-in, key handling, late replies, clearing on stop                                                                                                                                                                                                                                                                                                                                          |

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
| `npm run validate` | ✅ exit code 0, **246 / 246** unit and integration tests passed     |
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

## Phase 3 test results

Recorded on 2026-12-16 (Windows 11, Node 22.22.0, Chrome 159.0.8154.58).

| Check                       | Result                                                            |
| --------------------------- | ----------------------------------------------------------------- |
| `npm run validate`          | ✅ exit code 0, **377 / 377** unit and integration tests passed   |
| `tests/e2e/run.mjs`         | ✅ **48 / 48** Phase 1 and 2 checks passed, four runs in a row    |
| `tests/e2e/answers.mjs`     | ✅ **19 / 19** answer and cloud checks passed                     |
| `scripts/check-sources.mjs` | ✅ 183 cited pages open; all 339 concepts are named on their page |

**In Phase 3, Groq was tested only against a fake server** ([real results](#testing-the-real-groq)). The real service, Chrome's real permission
dialog and real answer quality have not been tested.

## Answer benchmark

`tests/benchmarks/dataset/` holds 134 questions: 120 with an answer (15 for each of the 8 subjects)
and 14 that cannot be answered. They are original and cite a source. The split was made by a hash of
the question text before any tuning, and a test fails if the held-out file changes or shares a
question with the tuning file. Numerical answers are recalculated in a test without the solvers.

The engine was frozen (commit `3c6b759`) before the held-out questions were first scored.

| Measure                          | Tuning                              | **Held-out**                        |
| -------------------------------- | ----------------------------------- | ----------------------------------- |
| Right                            | 43 of 56 (76.8%)                    | **51 of 64 (79.7%)**                |
| Wrong                            | 0 (0.0%)                            | **2 (3.1%)**                        |
| Not answered                     | 13 (23.2%)                          | **11 (17.2%)**                      |
| Right when it suggests an answer | 43 of 43 (100.0%)                   | **51 of 53 (96.2%)**                |
| Unanswerable questions left open | 6 of 7                              | **7 of 7**                          |
| Retrieval alone                  | 31: first match 24, within three 29 | 39: first match 32, within three 34 |

Held-out results in detail:

| Subject                 | Questions | Right | Wrong | Not answered |
| ----------------------- | --------- | ----- | ----- | ------------ |
| AI fundamentals         | 8         | 4     | 0     | 4            |
| Computer Vision         | 8         | 8     | 0     | 0            |
| Data Science            | 8         | 6     | 1     | 1            |
| Deep Learning           | 8         | 7     | 0     | 1            |
| Generative AI and LLMs  | 8         | 5     | 1     | 2            |
| Machine Learning        | 8         | 7     | 0     | 1            |
| NLP                     | 8         | 7     | 0     | 1            |
| Python and ML libraries | 8         | 7     | 0     | 1            |

| Method           | Questions | Right | Wrong | Not answered |
| ---------------- | --------- | ----- | ----- | ------------ |
| KNOWLEDGE:fair   | 16        | 15    | 1     | 0            |
| KNOWLEDGE:strong | 24        | 23    | 1     | 0            |
| NUMERICAL:exact  | 8         | 8     | 0     | 0            |
| RULE:exact       | 5         | 5     | 0     | 0            |

| Confidence group | Predicted from tuning | Measured on held-out |
| ---------------- | --------------------- | -------------------- |
| KNOWLEDGE:fair   | 8 of 8                | 15 of 16             |
| KNOWLEDGE:strong | 21 of 22              | 23 of 24             |
| NUMERICAL:exact  | 9 of 9                | 8 of 8               |
| RULE:exact       | 5 of 5                | 5 of 5               |

**How far to trust this**

- The same author wrote the questions and the knowledge base, so real quizzes will probably score
  lower.
- Answers are **awaiting human review**. The source check shows that a page covers the concept, not
  that each statement is correct.
- The groups are small, so confidence is a rough estimate. It is shown as (right + 1) / (total + 2)
  from the tuning questions, and as "Not enough data" below five results.
- Explanations were checked for being present and tied to evidence. Nobody has rated their quality.

## Answer speed

`npm run benchmark` sends all 134 questions through the page, worker and side panel. In Chrome the
answers match the results above. `localAnswer` is the time spent on the answer itself; the other rows
include Phase 2 detection. Cloud times are under [Phase 4](#phase-4-test-results).

| Measurement (ms)   | Samples | Min   | Median | P95   | P99   | Max   | Target | P95 in target |
| ------------------ | ------- | ----- | ------ | ----- | ----- | ----- | ------ | ------------- |
| mutationDetection  | 301     | 0.10  | 25.70  | 26.70 | 27.00 | 27.20 | < 50   | yes           |
| questionExtraction | 300     | 0.00  | 0.10   | 0.20  | 0.20  | 1.20  | < 100  | yes           |
| optionExtraction   | 300     | 0.00  | 0.10   | 0.20  | 0.30  | 0.40  | < 100  | yes           |
| normalization      | 300     | 0.00  | 0.00   | 0.10  | 0.20  | 0.90  | < 20   | yes           |
| endToEnd           | 300     | 25.20 | 25.90  | 27.00 | 27.20 | 29.50 | < 200  | yes           |
| pageToSidePanel    | 300     | 28.50 | 29.70  | 31.50 | 32.90 | 70.10 | none   | n/a           |
| localAnswer        | 134     | 0.10  | 1.20   | 1.90  | 2.20  | 2.60  | none   | n/a           |

## Phase 4 test results

Recorded on 2026-12-16 (Windows 11, Node 22.22.0, Chrome 159.0.8154.58).

| Check                   | Result                                                              |
| ----------------------- | ------------------------------------------------------------------- |
| `npm run validate`      | ✅ exit code 0, **409 / 409** unit and integration tests passed     |
| `tests/e2e/run.mjs`     | ✅ **48 / 48** detection and session checks passed                  |
| `tests/e2e/answers.mjs` | ✅ **35 / 35** answer and fallback checks passed, six runs in a row |

One earlier run of `answers.mjs` failed because a button was not found. It did not happen again in 15
repeats, 7 of them under heavy load. The likely cause is the test's button lookup, which did not look
again on a still page. It now does, but the cause was not proven.

**These tests use a fake Groq** and do not test Chrome's permission dialog. The real service was tested
separately, [below](#testing-the-real-groq).

### Fallback speed with a fake Groq

`npm run benchmark:fallback` sends all 134 benchmark questions through real Chrome. The fake Groq always
replies after 500 ms. Of the rest, 250 ms is the planned wait for the question to settle. **The real
service will take a different time.**

| Page change → answer visible (ms)            | Samples | Median | P95   | P99   |
| -------------------------------------------- | ------- | ------ | ----- | ----- |
| Reliable local answer                        | 97      | 29.3   | 31.0  | 32.0  |
| Groq fallback, including the fake reply time | 37      | 797.3  | 811.9 | 850.6 |
| Saved Groq answer                            | 37      | 29.0   | 30.2  | 30.4  |

- Questions that needed Groq: 37 of 134 (27.6%). Real quizzes may need it more often.
- In a repeat pass over those 37 questions, all 37 used their saved answer and nothing was sent.

### Testing the real Groq

Run `npm run test:groq` in a normal terminal and type your key at the hidden prompt. It sends the 37
questions that the local engine leaves open, one every 7 seconds, and prints accuracy and speed. It uses
at least 37 requests of your daily limit.

The project owner ran it once on 2026-12-16 (`openai/gpt-oss-120b`). All 37 requests succeeded.

| Questions the local engine left open | Right        | Wrong      | Not sure |
| ------------------------------------ | ------------ | ---------- | -------- |
| Tuning, answerable (13)              | 13           | 0          | 0        |
| Held-out, answerable (11)            | 10           | 1          | 0        |
| Unanswerable, both sets (13)         | 10 left open | 3 answered | –        |

- **The one mistake:** "Which Word2Vec architecture predicts context words from a target word?" Groq
  said CBOW; the answer is Skip-gram.
- **The 3 answered "unanswerable" questions** are general knowledge outside QuizPilot's subjects (a
  world cup winner, a planet and a capital). The benchmark expects them to be left open, so they count
  against Groq, but its answers were factually correct.
- **Groq's time:** median 642 ms, P95 944 ms, max 1008 ms, measured in Node without the 250 ms wait.

**Local engine and Groq together**, adding these results to the local ones above: 61 of 64 held-out
questions right (95.3%) and 3 wrong, against 51 right, 2 wrong and 11 open without Groq.

This is one run on few questions, and the same author wrote the questions and the knowledge base. Groq
may answer differently another time, so its answers still show no percentage.

## Mentimeter

`tests/integration/mentimeter.test.ts` and `tests/e2e/mentimeter.mjs` use a copy of the visible structure
of a real slide, recorded from the project owner's own quiz on 2026-12-16. They check that an open
question is neither shown, stored nor sent, and that it is answered after it closes. The browser test
needs Node 22.18 or newer.
