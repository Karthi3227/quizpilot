import { MESSAGE_TIMEOUT_MS } from '../shared/constants';
import { isContentReply, type ContentMessage } from '../shared/messages';
import { withTimeout } from '../utils/withTimeout';

export const CONTENT_SCRIPT_FILE = 'content/content.js';

export type ConnectResult = { ok: true } | { ok: false; message: string };

/** Connects the session to a tab. Phase 1: inject + handshake only. */
export interface PageConnector {
  connect(tabId: number): Promise<ConnectResult>;
  disconnect(tabId: number): Promise<void>;
}

export const PAGE_ACCESS_DENIED =
  'QuizPilot cannot access this page. Browser pages (chrome://, the Web Store) are always blocked. ' +
  'On a normal page, click the QuizPilot toolbar icon on that page first so Chrome grants access, then start again.';

export const PAGE_NO_HANDSHAKE =
  'The page did not respond to QuizPilot. Reload the page and try again.';

/**
 * Uses activeTab + scripting: injection only works on a tab where the user
 * invoked the extension, so no host permissions are needed.
 */
export function createChromePageConnector(): PageConnector {
  const send = (tabId: number, message: ContentMessage): Promise<unknown> =>
    chrome.tabs.sendMessage(tabId, message);

  return {
    async connect(tabId) {
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT_FILE] });
      } catch {
        return { ok: false, message: PAGE_ACCESS_DENIED };
      }
      try {
        const reply = await withTimeout(
          send(tabId, { type: 'CONTENT_HANDSHAKE' }),
          MESSAGE_TIMEOUT_MS,
          'handshake timeout',
        );
        return isContentReply(reply) && reply.ready
          ? { ok: true }
          : { ok: false, message: PAGE_NO_HANDSHAKE };
      } catch {
        return { ok: false, message: PAGE_NO_HANDSHAKE };
      }
    },

    async disconnect(tabId) {
      try {
        await withTimeout(
          send(tabId, { type: 'CONTENT_DETACH' }),
          MESSAGE_TIMEOUT_MS,
          'detach timeout',
        );
      } catch {
        // Tab closed, navigated or never connected: nothing left to clean up.
      }
    },
  };
}
