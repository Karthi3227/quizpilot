# Security

## Permission rationale

QuizPilot requests four permissions, with no host permissions. The manifest test and
`validate-manifest.mjs` both fail the build if anything else is added.

| Permission  | Why it is needed                                                                               | What it does _not_ allow                                      |
| ----------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `storage`   | Saves the session snapshot in `chrome.storage.session` so it survives service-worker restarts  | No access to websites' storage or cookies                     |
| `sidePanel` | Shows the QuizPilot side panel                                                                 | —                                                             |
| `activeTab` | Temporary access to **the tab where you clicked the QuizPilot icon**, until that tab navigates | No access to any other tab, and no background access to sites |
| `scripting` | Injects `content/content.js` into that tab when you press Start                                | Works only where `activeTab` has granted access               |

**Deliberately not requested:** `host_permissions` / `<all_urls>`, static `content_scripts`,
`tabs` (we only need tab ids, which need no permission), `cookies`, `webRequest`, `history`,
`identity`, `externally_connectable`. Because there are no host permissions, Chrome shows **no
"read and change data on websites" warning** at install.

## Security decisions

- **Strict CSP.** Extension pages use `script-src 'self'; object-src 'self'`. No inline scripts, no
  remote scripts, no `eval`. ESLint forbids `eval`, `new Function` and implied eval. The validator
  rejects `unsafe-eval`, `unsafe-inline` and remote origins in the CSP, and remote resources in
  the built HTML.
- **No remote code.** Everything runs from the packaged extension. There are no network requests
  at all in Phase 1.
- **Validated messages.** Every message is checked against an exact schema (`src/shared/messages.ts`).
  Unknown types and extra or wrongly typed fields are rejected. Messages are data only and never
  carry code, selectors or URLs.
- **Sender checks.** The service worker accepts session commands only from this extension's own
  pages (matching extension ID and origin, and not from a tab). Content scripts, web pages and
  other extensions are refused. The content script only answers messages from its own extension.
- **Untrusted storage.** Stored state is validated before use (`parseSnapshot`). Corrupt data is
  discarded, not trusted.
- **Least-privilege content script.** It runs only after the user presses Start, only in the tab
  the user chose, and in Phase 1 it reads nothing from the page. It refuses duplicate attachment,
  and **Stop Session detaches it** by removing its message listener.
- **Clean shutdown.** Stop clears the session's tab link and detaches the page. Closing the tab
  stops the session. Navigating marks it disconnected, because the injected script is gone.
- **Storage isolation.** `chrome.storage.session` is readable only by trusted extension contexts
  by default (not content scripts), and Chrome clears it when the browser closes.
- **No secrets.** No API keys, tokens or credentials exist in code or config. `.gitignore`
  excludes `.env*`, `*.pem` and `*.key`.
- **Dependencies.** Locked with `package-lock.json`. `npm install` reported 0 vulnerabilities at the
  time of setup. Run `npm audit` before releases.

## Current limitations

- `activeTab` access ends when the tab navigates, so a session must be restarted after a reload.
  This is intended: QuizPilot never keeps access to a site in the background.
- Sender checks rely on Chrome's `MessageSender` fields. Chrome provides these and pages cannot
  forge them, but they are not cryptographic authentication.
- Phase 1 has no automated test that runs inside real Chrome. Browser behaviour is checked
  manually (see [TESTING.md](TESTING.md)).
- Future phases that read page content **must** treat all page data as untrusted input: validate
  and size-limit it, never inject it as HTML, and never execute it.

## Reporting a vulnerability

Please open a private security advisory on the GitHub repository rather than a public issue.
