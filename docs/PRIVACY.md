# Privacy

This applies to QuizPilot AI **Phase 3 (version 0.3.0)**.

## Data collection policy

**What it reads:** while a session is active, the visible question and answer options on the session's
tab, and only on supported quiz pages (today, the local simulator). To recognise one it checks the
page's hostname and a marker in the page. This happens on your device.

Pausing or stopping ends reading. Nothing is read before you press **Start Session**.

QuizPilot AI **collects no personal data**. It does not:

- read other page content, form fields, names or the answers you choose;
- look for hidden content or answer keys;
- record page URLs, titles or browsing history;
- access cookies, passwords or credentials;
- use analytics, telemetry, crash reporting or tracking of any kind;
- require an account, sign-in or API key (cloud AI is optional and uses your own key).

The only tab information it stores is Chrome's numeric **tab id**, used to
connect the session to the tab you chose and to notice when that tab closes or reloads.

## Local storage policy

| What                                                                                                                         | Where                                    | Lifetime                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Session snapshot: state, a random session id, tab id, connection status, start/pause/end timestamps, an error message if any | `chrome.storage.session`, on your device | Until the browser closes (Chrome clears session storage), or until replaced by the next session                                 |
| Current question, its suggested answer, and up to 20 recent questions: text, options, times, a fingerprint                   | `chrome.storage.session`, on your device | **Until you press Stop**, the tab closes, a new session starts or the browser closes. You can also clear them in the side panel |
| Groq API key and Groq replies, if you use cloud AI                                                                           | Memory of the open side panel only       | Until the panel closes or you turn cloud AI off. Replies are also erased on Stop                                                |
| Side panel activity list                                                                                                     | Memory of the open side panel only       | Until the panel closes                                                                                                          |

Nothing is written to `chrome.storage.local`, `chrome.storage.sync`, cookies or files. The session
snapshot is not readable by web pages or content scripts.

To clear it at any time, stop the session, or close the browser.

## External communication policy

By default, QuizPilot AI **makes no network requests**, and suggested answers are worked out on your
device.

**Cloud AI is off until you turn it on.** Then, each time you click **Ask Cloud AI**, these go to Groq:
the question text, its options, a fixed instruction and your API key. Nothing else is sent, and nothing
is sent without that click. Groq states that it does not keep requests by default but may log them for
up to 30 days for reliability or abuse checks, and that you can opt out in its
[Data Controls](https://console.groq.com/settings/data-controls).

QuizPilot has no server and loads no remote
scripts, fonts or images. All code ships inside the extension package, and the content security
policy blocks remote code.

## Future phases

Later phases may change what is read or sent. Before any of
these ship, this policy will be updated to say exactly what is read, what (if anything) leaves the
device, and how to opt in or out. Cloud features are planned to be **off by default**.
