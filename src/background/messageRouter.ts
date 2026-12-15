import type { DetectionSession } from '../session/detectionSession';
import type { SessionController } from '../session/sessionController';
import type { TransitionResult } from '../session/sessionTypes';
import { isRequestMessage, type RequestMessage } from '../shared/messages';
import { errorResponse, type DetectionResponse, type SessionResponse } from '../shared/types';
import type { Logger } from '../utils/logger';
import type { PageConnector } from './pageConnector';

export interface RouterDeps {
  controller: SessionController;
  detection: DetectionSession;
  /** Resolves once persisted state has been restored. */
  ready: Promise<unknown>;
  connector: PageConnector;
  openSidePanel: (windowId: number) => Promise<void>;
  extensionId: string;
  /** chrome.runtime.getURL(''), e.g. chrome-extension://<id>/ */
  extensionOrigin: string;
  logger: Logger;
}

export type MessageRouter = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
) => Promise<SessionResponse | DetectionResponse>;

function toResponse(result: TransitionResult): SessionResponse {
  return result.ok ? { ok: true, snapshot: result.snapshot } : { ok: false, error: result.error };
}

/**
 * Validates and dispatches requests from the extension's own pages. Requests
 * from content scripts, other extensions or web pages are refused.
 */
export function createMessageRouter(deps: RouterDeps): MessageRouter {
  const { controller, connector, detection, logger } = deps;

  const isTrustedSender = (sender: chrome.runtime.MessageSender): boolean =>
    sender.id === deps.extensionId &&
    sender.tab === undefined &&
    typeof sender.url === 'string' &&
    sender.url.startsWith(deps.extensionOrigin);

  async function startSession(tabId: number): Promise<SessionResponse> {
    const started = await controller.start(tabId);
    if (!started.ok) return toResponse(started);
    const { sessionId } = started.snapshot;

    const connection = await connector.connect(tabId);
    const current = controller.snapshot;
    if (current.sessionId !== sessionId || current.state !== 'STARTING') {
      // Stopped (or replaced) while connecting: undo the injection, report reality.
      if (connection.ok) await connector.disconnect(tabId);
      return { ok: true, snapshot: current };
    }
    if (connection.ok) return toResponse(await controller.activate());

    await controller.fail(connection.message, 'UNSUPPORTED');
    return errorResponse('PAGE_UNSUPPORTED', connection.message);
  }

  async function dispatch(message: RequestMessage): Promise<SessionResponse | DetectionResponse> {
    switch (message.type) {
      case 'START_SESSION':
        return startSession(message.tabId);
      case 'STOP_SESSION': {
        const { tabId } = controller.snapshot;
        const result = await controller.stop();
        if (result.ok && tabId !== null) await connector.disconnect(tabId);
        return toResponse(result);
      }
      case 'PAUSE_SESSION':
        return toResponse(await controller.pause());
      case 'RESUME_SESSION':
        return toResponse(await controller.resume());
      case 'GET_SESSION_STATUS':
        return { ok: true, snapshot: controller.snapshot };
      case 'GET_CURRENT_QUESTION':
        return { ok: true, detection: detection.snapshot };
      case 'CLEAR_CURRENT_QUESTION':
        await detection.clearCurrent();
        return { ok: true, detection: detection.snapshot };
      case 'CLEAR_QUESTION_HISTORY':
        await detection.clearHistory();
        return { ok: true, detection: detection.snapshot };
      case 'OPEN_SIDE_PANEL':
        try {
          await deps.openSidePanel(message.windowId);
          return { ok: true, snapshot: controller.snapshot };
        } catch (err) {
          logger.warn('side panel open failed', err);
          return errorResponse('SIDE_PANEL_FAILED', 'Chrome could not open the side panel.');
        }
    }
  }

  return async (message, sender) => {
    if (!isTrustedSender(sender)) {
      return errorResponse('UNAUTHORIZED_SENDER', 'Sender is not a QuizPilot extension page.');
    }
    if (!isRequestMessage(message)) {
      return errorResponse('MALFORMED_MESSAGE', 'Unrecognized or malformed message.');
    }
    try {
      await deps.ready;
      return await dispatch(message);
    } catch (err) {
      logger.error('request failed', message.type, err);
      return errorResponse('INTERNAL_ERROR', 'Unexpected error while handling the request.');
    }
  };
}
