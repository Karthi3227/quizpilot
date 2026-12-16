# Architecture

This describes the architecture as of Phase 4: what each part does, how they talk to each other, and
why it is built this way.

## Extension components

| Component      | Entry                                                                           | Runs in                         | Responsibility                                                                                    |
| -------------- | ------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Service worker | `src/background/service-worker.ts` → `background/service-worker.js` (ES module) | Background                      | Owns the session controller; routes messages; injects the content script; watches the session tab |
| Popup          | `src/popup/index.html` → `popup/index.html`                                     | Toolbar popup                   | Quick controls and status                                                                         |
| Side panel     | `src/sidepanel/index.html` → `sidepanel/index.html`                             | Chrome side panel               | Status, controls, current question, history, activity, settings                                   |
| Content script | `src/content/content.ts` → `content/content.js` (IIFE)                          | The session tab, isolated world | Reads the question and options while the session is active                                        |

The **service worker is the single source of truth.** The popup and side panel never change
session state themselves. They send requests and show what the service worker reports.

## Session controller

`src/session/sessionController.ts` is a small state machine. It doesn't depend on React or call any
`chrome.*` API directly: storage is injected through the `SessionStore` interface, so the
controller can be tested on its own.

| From                           | Event                                  | To         |
| ------------------------------ | -------------------------------------- | ---------- |
| `IDLE`, `STOPPED`, `ERROR`     | `start(tabId)`                         | `STARTING` |
| `STARTING`                     | `activate()` (tab handshake succeeded) | `ACTIVE`   |
| `ACTIVE`                       | `pause()`                              | `PAUSED`   |
| `PAUSED`                       | `resume()`                             | `ACTIVE`   |
| `STARTING`, `ACTIVE`, `PAUSED` | `stop()`                               | `STOPPED`  |
| `STARTING`, `ACTIVE`, `PAUSED` | `fail(reason)`                         | `ERROR`    |

The same table, as code, is `ALLOWED_TRANSITIONS` in `src/session/sessionTypes.ts`. Rules:

- **No duplicate sessions.** `start()` is rejected with `ALREADY_RUNNING` while `STARTING`,
  `ACTIVE` or `PAUSED`. The check and the state change happen synchronously before any `await`, so
  of two concurrent starts exactly one succeeds.
- **Invalid transitions** (for example pausing when idle) return `INVALID_TRANSITION` and leave the
  state unchanged.
- **Durations come from timestamps** (`startedAt`, `pausedAt`, `totalPausedMs`, `endedAt`), never
  from running timers, so a restart cannot lose or distort time. `getSessionDurationMs()` excludes
  paused time.
- **Persistence:** every change is saved to `chrome.storage.session`, with writes queued so storage
  always ends on the latest snapshot. A failed save is logged, and the session keeps working in
  memory.
- **Restoration:** on worker start, `init()` loads and _validates_ the stored snapshot
  (`parseSnapshot`). Malformed data is discarded (→ `IDLE`). `ACTIVE`/`PAUSED` sessions are restored
  as they were. An interrupted `STARTING` session becomes `ERROR`, because the tab handshake cannot
  be resumed safely.
- **Listeners** are notified on every change and can unsubscribe. `dispose()` removes them all.

## Question detection

```
page change → PageObserver → adapter → normalize → classify → validate → duplicate check
            → message to worker → DetectionSession → broadcast → side panel
```

| Part                              | Responsibility                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| `content/observer.ts`             | One `MutationObserver`. Waits 25 ms for changes to settle, 100 ms at most                    |
| `content/adapters/`               | Knows which pages are supported and where their question and options are                     |
| `content/domExtractor.ts`         | Reads visible text only; hidden elements are skipped                                         |
| `detection/questionNormalizer.ts` | Whitespace, option labels, repeated and blank options                                        |
| `detection/questionClassifier.ts` | Is this multiple choice?                                                                     |
| `detection/questionValidator.ts`  | Length and count limits (`LIMITS` in `detectionTypes.ts`)                                    |
| `detection/duplicateDetector.ts`  | Fingerprints; keeps a question's id stable when it returns or is edited                      |
| `detection/questionDetector.ts`   | Detection state machine and its timers (300 ms before reporting a problem, 10 s for options) |
| `session/detectionSession.ts`     | Current question and up to 20 recent ones, in `storage.session`                              |
| `background/monitoring.ts`        | Runs monitoring only while the session is `ACTIVE` and connected; checks page messages       |

**Supported structure.** An adapter needs a container, a question element and option elements it can
identify reliably. Only `SimulatorAdapter` exists. Pages without an adapter are reported as
unsupported and not read. Add an adapter only after testing it on the real site.

**Lifecycle.** Start and Resume begin monitoring; Pause and Stop disconnect the observer. Stop,
closing the tab, or a new session erases the question data. After a worker restart the page keeps
monitoring, and its next message wakes the worker. After a page reload the worker injects the script
again and passes it the known questions, so history has no repeats. If the extension itself is
reloaded, the old script stops and a new one replaces it.

### Timed questions (Mentimeter)

An adapter with `isTimed` marks a site that scores speed. `DetectionRunner` then keeps an open question
inside the page and reports only the state `QUESTION_OPEN`. The question is reported, and answered, once
its options have been gone for 500 ms (`CLOSE_SETTLE_MS`). It stays until the next question opens. The
side panel and Groq therefore never receive a question that can still be answered.

## Answer engine

```
QUESTION_READY → DetectionSession → AnswerEngine → question and answer saved and broadcast together
                                     1. numerical solver   (solvers/)
                                     2. rules              (rules.ts)
                                     3. local knowledge    (retrieval.ts, knowledge/)
side panel → is the local answer reliable? → no → Groq     (cloud/fallback.ts, cloud/groq.ts)
```

The first method that can settle the question answers it. Everything local runs in the service worker.

- **Numerical solvers** answer only if every number in the question was used and exactly one option
  equals the result.
- **Rules** handle abbreviations and "which is / is not a …". They conclude only if every other option
  is known.
- **Knowledge** compares the question and options with concept descriptions, weighting rare words more.
  Synonyms, spelling variants and abbreviations count as the same word. It is keyword search, not a
  language model. The best option must clearly lead (`THRESHOLDS` in `engine.ts`).
- **Results:** `SUGGESTED`, `UNCERTAIN` (evidence, but no clear choice), `UNRESOLVED` (nothing
  relevant) or `ERROR`.
- **Confidence** comes from `calibration.json`: how often that method and strength was right on the
  tuning questions. A test fails if the file no longer matches the engine.
- **No stale answers:** the answer is part of the detection snapshot and is replaced together with its
  question. Cloud replies are stored by question fingerprint. Results are cached and erased on stop.

### Automatic cloud fallback

The side panel calls Groq itself, so the key never crosses to another part of the extension.
`CloudFallback` (`cloud/fallback.ts`) holds the key and decides what is sent:

- **Reliable** means a suggested option whose measured confidence is at least 80%
  (`MIN_LOCAL_CONFIDENCE`), from at least 5 tuning questions. Today every kind of local suggestion
  passes, so Groq gets the questions left uncertain, unresolved or failed.
- **When:** only with a key, a complete question, and a session that is active and connected. It waits
  250 ms (`SETTLE_MS`) so options that appear one by one cost one request.
- **One at a time:** a newer question, Pause, Stop or turning it off cancels the request, and a late
  reply is ignored. Replies are stored by question fingerprint, which covers the text and options.
- **Saved replies:** a returning question uses its saved reply. Stop and a new session erase them.
- **Failures:** one retry after 1 s if Groq cannot be reached, sends an unreadable reply or has a
  server error. After a rate limit it retries once if Groq asks for 10 s or less; otherwise automatic
  requests wait until the limit ends. 20 s in total. A wrong key or an invalid reply is not retried.
- **Reply checks:** it must match a fixed format and name an existing option, or `UNSURE`, which is
  shown as "Not sure". No percentage is shown, because none has been measured.

**Adding knowledge:** add a line to a file in `knowledge/`, run `node scripts/check-sources.mjs`, then
`node tests/benchmarks/intelligence.mjs --calibrate`. Do not change the engine because of held-out
results; write new held-out questions once these have been used for decisions.

## Message communication

All message shapes and validators live in `src/shared/messages.ts`. Messages are plain data and
never carry code.

| Message                                                                                                                      | Direction                             | Payload                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------- |
| `START_SESSION`                                                                                                              | UI → worker                           | `tabId`                                                                 |
| `STOP_SESSION`, `PAUSE_SESSION`, `RESUME_SESSION`, `GET_SESSION_STATUS`                                                      | UI → worker                           | none                                                                    |
| `OPEN_SIDE_PANEL`                                                                                                            | UI → worker                           | `windowId` (fallback path; the popup normally opens the panel directly) |
| `GET_CURRENT_QUESTION`, `CLEAR_CURRENT_QUESTION`, `CLEAR_QUESTION_HISTORY`                                                   | UI → worker                           | none                                                                    |
| `QUESTION_DETECTED`, `QUESTION_READY`, `QUESTION_UPDATED`, `QUESTION_INVALID`, `DETECTION_ERROR`, `DETECTION_STATUS_CHANGED` | content script → worker               | `sessionId`, `event`                                                    |
| `DETECTION_SNAPSHOT_CHANGED`                                                                                                 | worker → UI (broadcast)               | `detection`                                                             |
| `CONTENT_START_DETECTION`                                                                                                    | worker → content script               | `sessionId`, `known` questions                                          |
| `CONTENT_PAUSE_DETECTION`, `CONTENT_GET_METRICS`                                                                             | worker or side panel → content script | none                                                                    |
| `SESSION_STATE_CHANGED`                                                                                                      | worker → UI (broadcast)               | `snapshot`                                                              |
| `CONTENT_HANDSHAKE`, `CONTENT_DETACH`                                                                                        | worker → content script               | none                                                                    |

Question requests get a `DetectionResponse`; content scripts only ever get `detection: null` back.
Session requests get a `SessionResponse`: `{ ok: true, snapshot }` or `{ ok: false, error: { code, message } }`.

**Validation.** Each message type has an exact field list. Unknown types, missing or wrongly typed
fields, extra fields and non-plain objects are all rejected. The router also checks the **sender**:
requests must come from this extension's own pages (matching extension ID and origin, and not from a
tab). Content scripts may only send detection messages, and only from the top frame of the session's
tab, with the current session id, while the session is `ACTIVE`. Everything else is refused.

**Failure handling** (`src/shared/messaging.ts`). `sendRequest()` never throws:

| Situation                                             | Result                        |
| ----------------------------------------------------- | ----------------------------- |
| Worker not reachable ("Receiving end does not exist") | one retry, then `NO_RECEIVER` |
| Reply is `undefined`                                  | `NO_RESPONSE`                 |
| Reply fails validation                                | `MALFORMED_RESPONSE`          |
| No reply within 5 s                                   | `TIMEOUT`                     |

**Service-worker restarts.** Chrome stops idle MV3 workers. All listeners are registered
synchronously at top level, so an incoming message wakes the worker. The router awaits
`controller.init()` before handling anything, so restored state is always in place first.

## Browser APIs

| API                                        | Used for                                                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `chrome.runtime.onMessage` / `sendMessage` | Requests, replies and broadcasts                                                                                 |
| `chrome.storage.session`                   | Session and detection snapshots (survive worker restarts, cleared when the browser closes)                       |
| `chrome.scripting.executeScript`           | Injecting `content/content.js` into the session tab on Start                                                     |
| `chrome.tabs.sendMessage`                  | Handshake and detach messages to the content script                                                              |
| `chrome.tabs.query`                        | Getting the active tab's **id** (no URL or title; the `tabs` permission is not requested)                        |
| `chrome.tabs.onRemoved` / `onUpdated`      | Stop the session if its tab closes; mark it disconnected while the tab reloads, then reconnect if access remains |
| `chrome.permissions`                       | Asking for, checking and removing access to Groq                                                                 |
| `chrome.sidePanel.open`                    | Opening the side panel from the popup                                                                            |
| `chrome.windows.getCurrent`                | The window id that `sidePanel.open` needs                                                                        |

`chrome.sidePanel.open()` only works during a user gesture. The popup therefore fetches the window
id when it opens and calls `open()` synchronously inside the click handler.

## Data flow: Start Session

```
Popup                Service worker                     Session tab
  │ tabs.query → tabId    │                                  │
  │── START_SESSION ─────▶│ validate sender + message        │
  │                       │ controller.start()   → STARTING ─┼─▶ broadcast
  │                       │ scripting.executeScript ────────▶│ content.js attaches
  │                       │ tabs.sendMessage(HANDSHAKE) ────▶│
  │                       │◀──────────────── { ok, ready } ──│
  │                       │ controller.activate() → ACTIVE ──┼─▶ broadcast
  │◀── { ok, snapshot } ──│ (state saved to storage.session) │
```

If injection fails (for example on a `chrome://` page, or a tab without an `activeTab` grant), the
session moves to `ERROR` with an explanation, and the reply is `PAGE_UNSUPPORTED`. If the user stops
the session while it is still connecting, the stop wins and the page is detached.

**Stop Session** moves the controller to `STOPPED`, clears the tab link, and sends `CONTENT_DETACH`
so the content script removes its listener.

## Build

`vite.config.ts` builds the two HTML pages and the module service worker in one pass. Shared code
is split into chunks, which a module worker may import. The content script is built separately by
`vite.content.config.ts` as one self-contained IIFE, because scripts injected with `executeScript`
cannot use `import`. `scripts/validate-manifest.mjs` checks this and the rest of `dist/` after every
build.

## Extending

- Page data must be treated as untrusted. Site support belongs in `src/content/adapters/`.
- New session behaviour should go through the controller and `ALLOWED_TRANSITIONS`, with tests.
- Any new permission must be justified in `docs/SECURITY.md` and added to the allow-lists in
  `scripts/validate-manifest.mjs` and `tests/unit/manifest.test.ts`.
