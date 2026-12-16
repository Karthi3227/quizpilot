/**
 * Background service worker. Wires the session controller to Chrome APIs.
 *
 * MV3 workers are stopped when idle and restarted on the next event, so all
 * listeners are registered synchronously at top level and all state lives in
 * chrome.storage.session (restored by controller.init()).
 */
import { AnswerEngine } from '../intelligence/engine';
import { DetectionSession, type DetectionSnapshot } from '../session/detectionSession';
import { SessionController } from '../session/sessionController';
import { createChromeSessionStore } from '../session/sessionStorage';
import { DETECTION_STORAGE_KEY } from '../shared/constants';
import type { DetectionChangedMessage, StateChangedMessage } from '../shared/messages';
import { createLogger } from '../utils/logger';
import { createMessageRouter } from './messageRouter';
import { createMonitoring } from './monitoring';
import { createChromePageConnector } from './pageConnector';

const log = createLogger('background');

const controller = new SessionController({ store: createChromeSessionStore(), logger: log });
const detection = new DetectionSession(
  createChromeSessionStore<DetectionSnapshot>(DETECTION_STORAGE_KEY),
  (err) => log.error('failed to persist detection state', err),
  new AnswerEngine(),
);
const connector = createChromePageConnector();
// Question data first: restoring the session may need to clear it.
const ready = detection
  .init()
  .catch((err: unknown) => log.error('detection restore failed', err))
  .then(() => controller.init())
  .catch((err: unknown) => log.error('session restore failed', err));

function broadcast(message: StateChangedMessage | DetectionChangedMessage): void {
  // Rejects when no popup/side panel is open; that is expected.
  chrome.runtime.sendMessage(message).catch(() => undefined);
}
controller.subscribe((snapshot) => broadcast({ type: 'SESSION_STATE_CHANGED', snapshot }));
detection.subscribe((snapshot) =>
  broadcast({ type: 'DETECTION_SNAPSHOT_CHANGED', detection: snapshot }),
);

const monitoring = createMonitoring({
  controller,
  detection,
  ready,
  connector,
  extensionId: chrome.runtime.id,
});

const route = createMessageRouter({
  controller,
  detection,
  ready,
  connector,
  openSidePanel: (windowId) => chrome.sidePanel.open({ windowId }),
  extensionId: chrome.runtime.id,
  extensionOrigin: chrome.runtime.getURL(''),
  logger: log,
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const handle = sender.tab ? monitoring.handlePageMessage : route;
  void handle(message, sender).then(sendResponse);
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

// The session's tab navigated or reloaded: the injected script is gone. Once
// loaded, reconnect if the user's grant still covers the page.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'complete') void monitoring.reconnect(tabId);
  if (changeInfo.status !== 'loading') return;
  void ready.then(async () => {
    const { tabId: sessionTab, state } = controller.snapshot;
    if (sessionTab === tabId && (state === 'ACTIVE' || state === 'PAUSED')) {
      await controller.setPageStatus('DISCONNECTED');
    }
  });
});

chrome.runtime.onInstalled.addListener(({ reason }) => log.info('installed', reason));
