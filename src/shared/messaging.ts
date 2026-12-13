import type { SessionSnapshot } from '../session/sessionTypes';
import { MESSAGE_TIMEOUT_MS } from './constants';
import { isStateChangedMessage, parseSessionResponse, type RequestMessage } from './messages';
import { errorResponse, type SessionResponse } from './types';

export interface SendOptions {
  timeoutMs?: number;
  /** Extra attempts when the service worker is not reachable yet. */
  retries?: number;
}

const NO_RECEIVER_PATTERN =
  /Receiving end does not exist|Could not establish connection|Extension context invalidated/i;

/**
 * Sends a request to the service worker. Never throws: transport failures,
 * missing or malformed replies and timeouts all become error responses.
 */
export async function sendRequest(
  message: RequestMessage,
  { timeoutMs = MESSAGE_TIMEOUT_MS, retries = 1 }: SendOptions = {},
): Promise<SessionResponse> {
  for (let attempt = 0; ; attempt++) {
    const result = await sendOnce(message, timeoutMs);
    if (result.ok || result.error.code !== 'NO_RECEIVER' || attempt >= retries) return result;
  }
}

async function sendOnce(message: RequestMessage, timeoutMs: number): Promise<SessionResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SessionResponse>((resolve) => {
    timer = setTimeout(
      () => resolve(errorResponse('TIMEOUT', 'The extension did not respond in time.')),
      timeoutMs,
    );
  });
  const request = (async (): Promise<SessionResponse> => {
    try {
      const reply: unknown = await chrome.runtime.sendMessage(message);
      if (reply === undefined) {
        return errorResponse('NO_RESPONSE', 'The extension background did not reply.');
      }
      return (
        parseSessionResponse(reply) ??
        errorResponse('MALFORMED_RESPONSE', 'Received an invalid reply from the extension.')
      );
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      if (NO_RECEIVER_PATTERN.test(text)) {
        return errorResponse('NO_RECEIVER', 'The extension background is not reachable.');
      }
      return errorResponse('INTERNAL_ERROR', text);
    }
  })();
  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Subscribes to validated state broadcasts. Returns an unsubscribe function. */
export function onSessionStateChanged(listener: (snapshot: SessionSnapshot) => void): () => void {
  const handler = (message: unknown, sender: chrome.runtime.MessageSender): undefined => {
    if (sender.id !== chrome.runtime.id) return;
    if (isStateChangedMessage(message)) listener(message.snapshot);
  };
  chrome.runtime.onMessage.addListener(handler);
  return () => chrome.runtime.onMessage.removeListener(handler);
}
