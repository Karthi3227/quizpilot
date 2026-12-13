/**
 * Background service worker. Wires the session controller to Chrome APIs.
 *
 * MV3 workers are stopped when idle and restarted on the next event, so all
 * listeners are registered synchronously at top level and all state lives in
 * chrome.storage.session (restored by controller.init()).
 */
import { SessionController } from '../session/sessionController';
import { createChromeSessionStore } from '../session/sessionStorage';
import type { SessionSnapshot } from '../session/sessionTypes';
import type { StateChangedMessage } from '../shared/messages';
import { createLogger } from '../utils/logger';
import { createMessageRouter } from './messageRouter';
import { createChromePageConnector } from './pageConnector';

const log = createLogger('background');

const controller = new SessionController({ store: createChromeSessionStore(), logger: log });
const ready = controller.init().catch((err: unknown) => log.error('session restore failed', err));

function broadcast(snapshot: SessionSnapshot): void {
  const message: StateChangedMessage = { type: 'SESSION_STATE_CHANGED', snapshot };
  // Rejects when no popup/side panel is open; that is expected.
  chrome.runtime.sendMessage(message).catch(() => undefined);
}
controller.subscribe(broadcast);

const route = createMessageRouter({
  controller,
  ready,
  connector: createChromePageConnector(),
  openSidePanel: (windowId) => chrome.sidePanel.open({ windowId }),
  extensionId: chrome.runtime.id,
  extensionOrigin: chrome.runtime.getURL(''),
  logger: log,
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  void route(message, sender).then(sendResponse);
  return true; // keep the channel open for the async reply
});

// The session's tab closed: stop the session so nothing is left dangling.
chrome.tabs.onRemoved.addListener((tabId) => {
  void ready.then(async () => {
    const { tabId: sessionTab, state } = controller.snapshot;
    if (sessionTab === tabId && (state === 'ACTIVE' || state === 'PAUSED')) {
      await controller.stop();
    }
  });
});

// The session's tab navigated or reloaded: the injected script is gone.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status !== 'loading') return;
  void ready.then(async () => {
    const { tabId: sessionTab, state } = controller.snapshot;
    if (sessionTab === tabId && (state === 'ACTIVE' || state === 'PAUSED')) {
      await controller.setPageStatus('DISCONNECTED');
    }
  });
});

chrome.runtime.onInstalled.addListener(({ reason }) => log.info('installed', reason));
