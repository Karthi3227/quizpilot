import type { ExtractedQuestion } from '../detection/detectionTypes';
import { MESSAGE_TIMEOUT_MS } from '../shared/constants';
import { isContentReply, type ContentMessage } from '../shared/messages';
import { withTimeout } from '../utils/withTimeout';

export const CONTENT_SCRIPT_FILE = 'content/content.js';

export type ConnectResult = { ok: true } | { ok: false; message: string };

/** Connects the session to a tab and controls monitoring there. */
export interface PageConnector {
  connect(tabId: number): Promise<ConnectResult>;
  /** @returns false if the page did not confirm. */
  startDetection(
    tabId: number,
    sessionId: string,
    known: readonly ExtractedQuestion[],
  ): Promise<boolean>;
  pauseDetection(tabId: number): Promise<boolean>;
  disconnect(tabId: number): Promise<void>;
}

export const PAGE_RESTRICTED =
  'Chrome does not let extensions run on this page (for example chrome:// pages, new tabs and the Web Store). ' +
  'Switch to a normal website and start again.';

export const PAGE_NEEDS_GRANT =
  'QuizPilot does not have access to this tab yet. Click the QuizPilot toolbar icon while on this tab, then press Start Session.';

/**
 * Chrome reports a missing activeTab grant as "Cannot access contents of the
 * page/url ... must request permission"; anything else is a page no extension
 * may touch.
 */
function accessErrorMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return /must request permission/i.test(text) ? PAGE_NEEDS_GRANT : PAGE_RESTRICTED;
}

export const PAGE_NO_HANDSHAKE =
  'The page did not respond to QuizPilot. Reload the page and try again.';

/**
 * Uses activeTab + scripting: injection only works on a tab where the user
 * invoked the extension, so no host permissions are needed.
 */
export function createChromePageConnector(): PageConnector {
  const send = (tabId: number, message: ContentMessage): Promise<unknown> =>
    chrome.tabs.sendMessage(tabId, message);

  async function confirmed(tabId: number, message: ContentMessage): Promise<boolean> {
    try {
      const reply = await withTimeout(send(tabId, message), MESSAGE_TIMEOUT_MS, 'page timeout');
      return isContentReply(reply) && reply.ready;
    } catch {
      return false; // Tab closed, navigated or never connected.
    }
  }

  return {
    async connect(tabId) {
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT_FILE] });
      } catch (err) {
        return { ok: false, message: accessErrorMessage(err) };
      }
      return (await confirmed(tabId, { type: 'CONTENT_HANDSHAKE' }))
        ? { ok: true }
        : { ok: false, message: PAGE_NO_HANDSHAKE };
    },

    startDetection: (tabId, sessionId, known) =>
      confirmed(tabId, { type: 'CONTENT_START_DETECTION', sessionId, known }),

    pauseDetection: (tabId) => confirmed(tabId, { type: 'CONTENT_PAUSE_DETECTION' }),

    async disconnect(tabId) {
      await confirmed(tabId, { type: 'CONTENT_DETACH' });
    },
  };
}
