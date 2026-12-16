# Development

## Setup requirements

| Tool    | Version                                                                  |
| ------- | ------------------------------------------------------------------------ |
| Node.js | ^22.13 or 24+ (developed on 22.22.0); required by Vitest 5 and ESLint 10 |
| npm     | 10+ (developed on 10.9.4)                                                |
| Chrome  | 116+ (needed for `chrome.sidePanel.open`)                                |
| Git     | any recent version                                                       |

## Installation

```bash
git clone https://github.com/Karthi3227/quizpilot.git
cd quizpilot
npm install
```

`npm install` follows `package-lock.json`. Use `npm ci` for a clean, exact install.

## Development commands

| Command                      | Purpose                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `npm run typecheck`          | `tsc` for app and tests (`tsconfig.json`) and build config (`tsconfig.node.json`) |
| `npm run lint`               | ESLint (typescript-eslint strict, React hooks rules, `no-eval`)                   |
| `npm test`                   | Vitest, single run                                                                |
| `npm run test:watch`         | Vitest, watch mode                                                                |
| `npm run simulator`          | Serve the quiz simulator on <http://127.0.0.1:5174>                               |
| `npm run test:e2e`           | Build, then test in real Chrome                                                   |
| `npm run benchmark`          | Build, then measure detection speed in real Chrome                                |
| `npm run benchmark:fallback` | Build, then measure the cloud fallback with a fake Groq                           |
| `npm run test:groq`          | Test the real Groq with your own key; run it in a normal terminal                 |
| `npm run format`             | Prettier, write                                                                   |
| `npm run format:check`       | Prettier, check only                                                              |
| `npm run icons`              | Regenerate `public/icons/*.png`                                                   |

## Build commands

| Command                     | Purpose                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------- |
| `npm run build`             | Type-check, build pages and service worker, then build the content script into `dist/` |
| `npm run validate:manifest` | Validate `dist/` (run after a build)                                                   |
| `npm run validate`          | typecheck → lint → test → build → validate:manifest. **Run before every commit.**      |

There is no watch build. Run `npm run build`, then click reload on the extension in
`chrome://extensions/`. Reopen the popup or side panel to pick up UI changes.

### Simulator and browser tests

The simulator is a separate development page and never part of `dist/`. Its scenarios live in
`simulator/scenarios.ts` and are shared by the page, the Vitest suite and the real-Chrome tests, so
a new scenario is tested everywhere. `test:e2e` and `benchmark` start their own copy on another port, so
yours can stay open. They open a visible Chrome window with a temporary profile. Set
`CHROME_PATH` if Chrome is not in its usual place.

### Debugging in Chrome

- **Service worker:** `chrome://extensions/` → QuizPilot AI → _Inspect views: service worker_.
- **Popup:** right-click the toolbar icon → _Inspect popup_.
- **Side panel:** right-click inside the panel → _Inspect_.
- **Stored state:** in the service worker console, run
  `chrome.storage.session.get(console.log)`.

Logs carry the `[QuizPilot][scope]` prefix. Debug-level logs appear only in development builds.

## Git workflow

| Branch           | Role                                                                   |
| ---------------- | ---------------------------------------------------------------------- |
| `main`           | Stable. Only receives reviewed merges from `develop`.                  |
| `develop`        | Integration branch. Phase work lands here.                             |
| `feature/<name>` | Optional, for larger changes; branch from and merge back to `develop`. |

Commit conventions ([Conventional Commits](https://www.conventionalcommits.org/)):
`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`. One logical change per commit, and only
after `npm run validate` passes.

**Authorship.** Commits are authored and committed by the human developer's own Git identity,
configured locally for this repository:

```bash
git config user.name "<your GitHub name>"
git config user.email "<your verified GitHub email or noreply address>"
git log -1 --format=fuller   # verify Author and Commit lines after committing
```

**Never commit** `node_modules/`, `dist/`, `.env*`, keys, browser profiles or other personal data.
`.gitignore` covers these. Check `git status` before every commit anyway.

### Release flow (per phase)

1. Finish the phase on `develop` with `npm run validate` green.
2. Run `npm run test:e2e`, and the manual checks in [TESTING.md](TESTING.md) for UI changes.
3. Update `PHASE_STATUS.md` and `CHANGELOG.md`.
4. Open a pull request from `develop` to `main` on GitHub and merge it after review.
