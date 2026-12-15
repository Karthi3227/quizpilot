/** Static, non-secret configuration shared by every extension context. */
export const EXTENSION_NAME = 'QuizPilot AI';

/** chrome.storage.session key holding the persisted session snapshot. */
export const SESSION_STORAGE_KEY = 'quizpilot.session';

/** chrome.storage.session key holding the current question and history. */
export const DETECTION_STORAGE_KEY = 'quizpilot.detection';

/** How long a sender waits for a reply before treating the receiver as gone. */
export const MESSAGE_TIMEOUT_MS = 5000;

/** UI refresh interval for the live session-duration clock. */
export const DURATION_TICK_MS = 1000;
