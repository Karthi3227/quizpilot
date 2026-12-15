/**
 * Content script. Injected on demand (activeTab + scripting) when the user
 * starts a session. While the session is active it reads the visible question
 * and options on supported quiz pages. It never changes the page, selects an
 * answer, or reads cookies, storage or network traffic.
 */
import type { ExtractedQuestion } from '../detection/detectionTypes';
import type { PageDetectionEvent } from '../session/detectionSession';
import { isContentMessage, type ContentReply } from '../shared/messages';
import { sendDetectionEvent } from '../shared/messaging';
import { findAdapter } from './adapters';
import { DetectionRunner } from './detectionRunner';

interface AttachedScript {
  isAlive: () => boolean;
  detach: () => void;
}
declare global {
  interface Window {
    __quizpilotContent?: AttachedScript | undefined;
  }
}

const SEND_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

/** False once the extension was reloaded or removed while the page stayed open. */
function isExtensionAlive(): boolean {
  try {
    return Boolean(chrome.runtime.id);
  } catch {
    return false;
  }
}

function attach(): void {
  let runner: DetectionRunner | null = null;
  let queue: Promise<void> = Promise.resolve();

  const stopMonitoring = () => {
    runner?.stop();
    runner = null;
  };

  async function deliver(
    event: PageDetectionEvent,
    sessionId: string,
    isCurrent: () => boolean,
  ): Promise<void> {
    for (let attempt = 1; isCurrent(); attempt++) {
      const result = isExtensionAlive() ? await sendDetectionEvent(sessionId, event) : null;
      if (result?.ok || !isCurrent()) return;
      const rejected =
        result?.error.code === 'SESSION_INACTIVE' || result?.error.code === 'UNAUTHORIZED_SENDER';
      // Nobody is listening any more: never keep watching unseen.
      if (!result || rejected) return stopMonitoring();
      if (attempt === SEND_ATTEMPTS) return;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }

  function startMonitoring(sessionId: string, known: readonly ExtractedQuestion[]): void {
    stopMonitoring();
    const adapter = findAdapter(document);
    const report = (event: PageDetectionEvent, isCurrent: () => boolean) => {
      queue = queue.then(() => deliver(event, sessionId, isCurrent));
    };
    if (!adapter) {
      report({ type: 'DETECTION_STATUS_CHANGED', state: 'IDLE', source: null }, () => !runner);
      return;
    }
    const run: DetectionRunner = new DetectionRunner({
      adapter,
      known,
      emit: (event) =>
        report(
          event.type === 'DETECTION_STATUS_CHANGED' ? { ...event, source: adapter.source } : event,
          () => runner === run,
        ),
    });
    runner = run;
    run.start();
  }

  const listener = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (reply: ContentReply) => void,
  ): undefined => {
    // Only the extension itself may talk to this script; pages cannot reach it.
    if (sender.id !== chrome.runtime.id || !isContentMessage(message)) return;
    switch (message.type) {
      case 'CONTENT_HANDSHAKE':
        break;
      case 'CONTENT_START_DETECTION':
        startMonitoring(message.sessionId, message.known);
        break;
      case 'CONTENT_PAUSE_DETECTION':
        stopMonitoring();
        break;
      case 'CONTENT_GET_METRICS':
        sendResponse({ ok: true, ready: true, metrics: runner?.metrics.summary() ?? null });
        return;
      case 'CONTENT_DETACH':
        detach();
        sendResponse({ ok: true, ready: false });
        return;
    }
    sendResponse({ ok: true, ready: true });
  };

  function detach(): void {
    stopMonitoring();
    if (isExtensionAlive()) chrome.runtime.onMessage.removeListener(listener);
    window.__quizpilotContent = undefined;
  }

  window.__quizpilotContent = { isAlive: isExtensionAlive, detach };
  chrome.runtime.onMessage.addListener(listener);
}

// Re-injection must not stack listeners, but a copy left over from before an
// extension reload can no longer communicate and has to be replaced.
const existing = window.__quizpilotContent;
if (!existing?.isAlive()) {
  existing?.detach();
  attach();
}
