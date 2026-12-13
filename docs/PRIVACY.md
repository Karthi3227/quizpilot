# Privacy

This applies to QuizPilot AI **Phase 1 (version 0.1.0)**.

## Data collection policy

QuizPilot AI **collects no personal data**. In Phase 1 it does not:

- read the text, questions, answers or form fields of any web page;
- read page URLs, titles or browsing history;
- access cookies, passwords or credentials;
- use analytics, telemetry, crash reporting or tracking of any kind;
- require an account, sign-in or API key.

The only information the extension handles about a tab is Chrome's numeric **tab id**, used to
connect the session to the tab you chose and to notice when that tab closes or reloads.

## Local storage policy

| What                                                                                                                         | Where                                    | Lifetime                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Session snapshot: state, a random session id, tab id, connection status, start/pause/end timestamps, an error message if any | `chrome.storage.session`, on your device | Until the browser closes (Chrome clears session storage), or until replaced by the next session |
| Side panel activity list                                                                                                     | Memory of the open side panel only       | Until the panel closes                                                                          |

Nothing is written to `chrome.storage.local`, `chrome.storage.sync`, cookies or files. The session
snapshot is not readable by web pages or content scripts.

To clear it at any time, stop the session, or close the browser.

## External communication policy

QuizPilot AI **makes no network requests** in Phase 1. It has no server and loads no remote
scripts, fonts or images. All code ships inside the extension package, and the content security
policy blocks remote code.

## Future phases

Later phases may add question detection and an _optional_ cloud AI integration. Before any of
these ship, this policy will be updated to say exactly what is read, what (if anything) leaves the
device, and how to opt in or out. Cloud features are planned to be **off by default**.
