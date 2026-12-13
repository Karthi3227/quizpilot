# Architecture

This describes the Phase 1 architecture: what each part does, how they talk to each other, and
why it is built this way.

## Extension components

| Component      | Entry                                                                           | Runs in                         | Responsibility                                                                                    |
| -------------- | ------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Service worker | `src/background/service-worker.ts` → `background/service-worker.js` (ES module) | Background                      | Owns the session controller; routes messages; injects the content script; watches the session tab |
| Popup          | `src/popup/index.html` → `popup/index.html`                                     | Toolbar popup                   | Quick controls and status                                                                         |
| Side panel     | `src/sidepanel/index.html` → `sidepanel/index.html`                             | Chrome side panel               | Status, controls, question placeholder, activity, settings                                        |
| Content script | `src/content/content.ts` → `content/content.js` (IIFE)                          | The session tab, isolated world | Phase 1: answers the connection handshake only                                                    |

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

## Message communication

All message shapes and validators live in `src/shared/messages.ts`. Messages are plain data and
never carry code.

| Message                                                                 | Direction               | Payload                                                                 |
| ----------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------- |
| `START_SESSION`                                                         | UI → worker             | `tabId`                                                                 |
| `STOP_SESSION`, `PAUSE_SESSION`, `RESUME_SESSION`, `GET_SESSION_STATUS` | UI → worker             | none                                                                    |
| `OPEN_SIDE_PANEL`                                                       | UI → worker             | `windowId` (fallback path; the popup normally opens the panel directly) |
| `SESSION_STATE_CHANGED`                                                 | worker → UI (broadcast) | `snapshot`                                                              |
| `CONTENT_HANDSHAKE`, `CONTENT_DETACH`                                   | worker → content script | none                                                                    |

Every request gets a `SessionResponse`: `{ ok: true, snapshot }` or `{ ok: false, error: { code, message } }`.

**Validation.** Each message type has an exact field list. Unknown types, missing or wrongly typed
fields, extra fields and non-plain objects are all rejected. The router also checks the **sender**:
requests must come from this extension's own pages (matching extension ID and origin, and not from a
tab). Content scripts, other extensions and web pages are refused with `UNAUTHORIZED_SENDER`.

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

| API                                        | Used for                                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `chrome.runtime.onMessage` / `sendMessage` | Requests, replies and broadcasts                                                          |
| `chrome.storage.session`                   | Session snapshot (survives worker restarts, cleared when the browser closes)              |
| `chrome.scripting.executeScript`           | Injecting `content/content.js` into the session tab on Start                              |
| `chrome.tabs.sendMessage`                  | Handshake and detach messages to the content script                                       |
| `chrome.tabs.query`                        | Getting the active tab's **id** (no URL or title; the `tabs` permission is not requested) |
| `chrome.tabs.onRemoved` / `onUpdated`      | Stop the session if its tab closes; mark it disconnected if the tab reloads or navigates  |
| `chrome.sidePanel.open`                    | Opening the side panel from the popup                                                     |
| `chrome.windows.getCurrent`                | The window id that `sidePanel.open` needs                                                 |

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

## Extending in later phases

- Question detection belongs in `src/content/`, sending _validated_ data messages (new types in
  `messages.ts`) to the worker. Page data must be treated as untrusted.
- New session behaviour should go through the controller and `ALLOWED_TRANSITIONS`, with tests.
- Any new permission must be justified in `docs/SECURITY.md` and added to the allow-lists in
  `scripts/validate-manifest.mjs` and `tests/unit/manifest.test.ts`.
