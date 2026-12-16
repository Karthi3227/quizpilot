# Security

## Permission rationale

QuizPilot requests four permissions, with no host permissions. The manifest test and
`validate-manifest.mjs` both fail the build if anything else is added.

| Permission  | Why it is needed                                                                                             | What it does _not_ allow                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `storage`   | Saves the session and detected questions in `chrome.storage.session` so they survive service-worker restarts | No access to websites' storage or cookies                     |
| `sidePanel` | Shows the QuizPilot side panel                                                                               | —                                                             |
| `activeTab` | Temporary access to **the tab where you clicked the QuizPilot icon**, until that tab navigates               | No access to any other tab, and no background access to sites |
| `scripting` | Injects `content/content.js` into that tab when you press Start, and again after a reload                    | Works only where `activeTab` has granted access               |

**Optional, off by default:** access to `https://api.groq.com/*`. Chrome asks when you turn cloud AI
on, and turning it off removes it.

**Deliberately not requested:** `host_permissions` / `<all_urls>`, static `content_scripts`,
`tabs` (we only need tab ids, which need no permission), `cookies`, `webRequest`, `history`,
`identity`, `externally_connectable`. Because there are no host permissions, Chrome shows **no
"read and change data on websites" warning** at install.

## Security decisions

- **Strict CSP.** Extension pages use `script-src 'self'; object-src 'self'; connect-src 'self'
https://api.groq.com`, so they cannot contact any other site. No inline scripts, no
  remote scripts, no `eval`. ESLint forbids `eval`, `new Function` and implied eval. The validator
  rejects `unsafe-eval`, `unsafe-inline` and remote origins in the CSP, and remote resources in
  the built HTML.
- **No remote code.** Everything runs from the packaged extension. The only network request is
  to Groq, and only while you have cloud AI turned on.
- **Validated messages.** Every message is checked against an exact schema (`src/shared/messages.ts`).
  Unknown types and extra or wrongly typed fields are rejected. Messages are data only and never
  carry code, selectors or URLs.
- **Page text is untrusted.** Only visible text is read, never HTML. It is limited in length and
  count, validated in the page and again in the worker, and rendered by React as plain text.
- **Sender checks.** The service worker accepts session commands only from this extension's own
  pages (matching extension ID and origin, and not from a tab). Content scripts may only report
  detections, from the top frame of the session's tab while the session is active, and never get
  stored content back. Web pages and other extensions are refused. The content script only answers messages from its own extension.
- **Untrusted storage.** Stored state is validated before use (`parseSnapshot`). Corrupt data is
  discarded, not trusted.
- **Least-privilege content script.** It runs only after the user presses Start, only in the tab
  the user chose, and reads only the question and options on supported pages. It never changes the
  page or selects an option, and reads no cookies, storage or network traffic. It refuses duplicate attachment,
  and **Stop Session detaches it**: the observer and message listener are removed.
- **Clean shutdown.** Stop erases all question data, clears the session's tab link and detaches the page. Closing the tab
  stops the session. Navigating marks it disconnected, because the injected script is gone.
- **Storage isolation.** `chrome.storage.session` is readable only by trusted extension contexts
  by default (not content scripts), and Chrome clears it when the browser closes.
- **API key in memory only.** It is held by the open side panel and sent only to Groq, in a request
  header. It is never in Chrome storage, messages, logs or the page. This does not protect it from
  malware or from someone using your unlocked computer.
- **Limited sending.** One request at a time, only for the question being shown, with at most one
  automatic retry. Pause, Stop and turning it off cancel it.
- **Cloud replies are untrusted.** The format and option are checked, and the text is shown as plain
  text. Question text is sent as data with an instruction to ignore commands inside it.
- **No secrets.** No API keys, tokens or credentials exist in code or config. `.gitignore`
  excludes `.env*`, `*.pem` and `*.key`.
- **Dependencies.** Locked with `package-lock.json`. `npm install` reported 0 vulnerabilities at the
  time of setup. Run `npm audit` before releases.

## Current limitations

- `activeTab` access ends when the tab moves to another site. QuizPilot reconnects after a reload
  only if that access remains, and never gains access to a new site by itself.
- Sender checks rely on Chrome's `MessageSender` fields. Chrome provides these and pages cannot
  forge them, but they are not cryptographic authentication.
- A page can show any text it likes as a question. QuizPilot displays it but does not act on it.

## Reporting a vulnerability

Please open a private security advisory on the GitHub repository rather than a public issue.
