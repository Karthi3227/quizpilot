import type { DetectionSnapshot, PageDetectionEvent } from '../session/detectionSession';
import type { SessionSnapshot } from '../session/sessionTypes';
import { MESSAGE_TIMEOUT_MS } from './constants';
import {
  isDetectionChangedMessage,
  isStateChangedMessage,
  parseDetectionResponse,
  parseSessionResponse,
  type DetectionMessage,
  type DetectionRequest,
  type RequestMessage,
  type SessionRequest,
} from './messages';
import {
  errorResponse,
  type DetectionResponse,
  type FailureResponse,
  type SessionResponse,
} from './types';

type Outgoing = RequestMessage | DetectionMessage;
type Parser<T> = (reply: unknown) => T | FailureResponse | null;

export interface SendOptions {
  timeoutMs?: number;
  /** Extra attempts when the service worker is not reachable yet. */
  retries?: number;
}

export const OUTDATED_BACKGROUND =
  'QuizPilot was updated but is still running the old version. Open chrome://extensions, click the reload icon on QuizPilot AI, then start the session again.';

const NO_RECEIVER_PATTERN =
  /Receiving end does not exist|Could not establish connection|Extension context invalidated/i;

/**
 * Sends a request to the service worker. Never throws: transport failures,
 * missing or malformed replies and timeouts all become error responses.
 */
async function exchange<T extends { readonly ok: true }>(
  message: Outgoing,
  parse: Parser<T>,
  { timeoutMs = MESSAGE_TIMEOUT_MS, retries = 1 }: SendOptions = {},
): Promise<T | FailureResponse> {
  for (let attempt = 0; ; attempt++) {
    const result = await sendOnce(message, parse, timeoutMs);
    // Our own messages are always valid, so the background must be an older
    // build: Chrome loads new pages from disk but keeps the old worker running.
    if (!result.ok && result.error.code === 'MALFORMED_MESSAGE') {
      return errorResponse('MALFORMED_MESSAGE', OUTDATED_BACKGROUND);
    }
    if (result.ok || result.error.code !== 'NO_RECEIVER' || attempt >= retries) return result;
  }
}

export const sendRequest = (
  message: SessionRequest,
  options?: SendOptions,
): Promise<SessionResponse> => exchange(message, parseSessionResponse, options);

export const sendDetectionRequest = (
  message: DetectionRequest,
  options?: SendOptions,
): Promise<DetectionResponse> => exchange(message, parseDetectionResponse, options);

/** Reports one detection event from the page to the service worker. */
export const sendDetectionEvent = (
  sessionId: string,
  event: PageDetectionEvent,
): Promise<DetectionResponse> =>
  exchange({ type: event.type, sessionId, event }, parseDetectionResponse);

async function sendOnce<T extends { readonly ok: true }>(
  message: Outgoing,
  parse: Parser<T>,
  timeoutMs: number,
): Promise<T | FailureResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<FailureResponse>((resolve) => {
    timer = setTimeout(
      () => resolve(errorResponse('TIMEOUT', 'The extension did not respond in time.')),
      timeoutMs,
    );
  });
  const request = (async (): Promise<T | FailureResponse> => {
    try {
      const reply: unknown = await chrome.runtime.sendMessage(message);
      if (reply === undefined) {
        return errorResponse('NO_RESPONSE', 'The extension background did not reply.');
      }
      return (
        parse(reply) ??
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

/** Receives broadcasts from this extension only. Returns an unsubscribe function. */
function onBroadcast(receive: (message: unknown) => void): () => void {
  const handler = (message: unknown, sender: chrome.runtime.MessageSender): undefined => {
    if (sender.id !== chrome.runtime.id) return;
    receive(message);
  };
  chrome.runtime.onMessage.addListener(handler);
  return () => chrome.runtime.onMessage.removeListener(handler);
}

export const onSessionStateChanged = (
  listener: (snapshot: SessionSnapshot) => void,
): (() => void) =>
  onBroadcast((message) => {
    if (isStateChangedMessage(message)) listener(message.snapshot);
  });

export const onDetectionChanged = (
  listener: (detection: DetectionSnapshot) => void,
): (() => void) =>
  onBroadcast((message) => {
    if (isDetectionChangedMessage(message)) listener(message.detection);
  });
