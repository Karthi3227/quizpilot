/**
 * Content script. Injected on demand (activeTab + scripting) when a session
 * starts. Phase 1 only answers the handshake: it does not read, modify or
 * send any page content.
 */
import { isContentMessage, type ContentReply } from '../shared/messages';

declare global {
  interface Window {
    __quizpilotContentAttached?: boolean;
  }
}

function attach(): void {
  // Re-injection (e.g. a second session on the same page) must not stack listeners.
  if (window.__quizpilotContentAttached) return;
  window.__quizpilotContentAttached = true;

  const listener = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (reply: ContentReply) => void,
  ): undefined => {
    // Only the extension itself may talk to this script; pages cannot reach it.
    if (sender.id !== chrome.runtime.id || !isContentMessage(message)) return;

    if (message.type === 'CONTENT_HANDSHAKE') {
      sendResponse({ ok: true, ready: true });
      return;
    }
    chrome.runtime.onMessage.removeListener(listener);
    window.__quizpilotContentAttached = false;
    sendResponse({ ok: true, ready: false });
  };

  chrome.runtime.onMessage.addListener(listener);
}

attach();
