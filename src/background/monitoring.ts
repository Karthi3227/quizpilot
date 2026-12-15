import type { DetectionSession } from '../session/detectionSession';
import type { SessionController } from '../session/sessionController';
import { isSessionRunning, type SessionSnapshot } from '../session/sessionTypes';
import { isDetectionMessage } from '../shared/messages';
import { errorResponse, type DetectionResponse } from '../shared/types';
import type { PageConnector } from './pageConnector';

export interface MonitoringDeps {
  controller: SessionController;
  detection: DetectionSession;
  ready: Promise<unknown>;
  connector: PageConnector;
  extensionId: string;
}

/**
 * Keeps page monitoring in step with the session: it runs only while the
 * session is ACTIVE and connected, and all question data goes when it ends.
 */
export function createMonitoring({
  controller,
  detection,
  ready,
  connector,
  extensionId,
}: MonitoringDeps) {
  const isMonitoring = (s: SessionSnapshot | null) =>
    s?.state === 'ACTIVE' && s.pageStatus === 'CONNECTED';

  async function begin(tabId: number, sessionId: string): Promise<void> {
    const started = await connector.startDetection(tabId, sessionId, detection.known);
    const now = controller.snapshot;
    if (!started && now.sessionId === sessionId && isMonitoring(now)) {
      await detection.apply({ type: 'DETECTION_ERROR' });
    }
  }

  let previous: SessionSnapshot | null = null;
  controller.subscribe((next) => {
    const before = previous;
    previous = next;
    // First notification after a worker restart: the page kept monitoring.
    if (!before && next.state === 'ACTIVE') return;

    if (next.state === 'STARTING' || !isSessionRunning(next.state)) {
      void detection.reset();
    } else if (isMonitoring(next) && !isMonitoring(before)) {
      if (next.tabId !== null && next.sessionId) void begin(next.tabId, next.sessionId);
    } else if (next.state === 'PAUSED' && before?.state === 'ACTIVE' && next.tabId !== null) {
      void connector.pauseDetection(next.tabId);
    }
  });

  return {
    /**
     * Accepts detection messages only, and only from the top frame of the
     * tab that the running session belongs to.
     */
    async handlePageMessage(
      message: unknown,
      sender: chrome.runtime.MessageSender,
    ): Promise<DetectionResponse> {
      if (sender.id !== extensionId || sender.tab === undefined || sender.frameId !== 0) {
        return errorResponse('UNAUTHORIZED_SENDER', 'Sender is not a monitored page.');
      }
      if (!isDetectionMessage(message)) {
        return errorResponse('UNAUTHORIZED_SENDER', 'Pages may only report detection results.');
      }
      await ready;
      const { state, tabId, sessionId } = controller.snapshot;
      if (state !== 'ACTIVE' || sender.tab.id !== tabId || message.sessionId !== sessionId) {
        return errorResponse('SESSION_INACTIVE', 'This page is not being monitored.');
      }
      await detection.apply(message.event);
      // Pages never receive stored content back.
      return { ok: true, detection: null };
    },

    /** After a reload, reconnects if Chrome still grants access to the tab. */
    async reconnect(tabId: number): Promise<void> {
      await ready;
      const before = controller.snapshot;
      if (before.tabId !== tabId || before.pageStatus !== 'DISCONNECTED') return;
      const result = await connector.connect(tabId);
      const now = controller.snapshot;
      if (now.sessionId !== before.sessionId || now.tabId !== tabId) {
        if (result.ok) await connector.disconnect(tabId);
        return;
      }
      if (result.ok) await controller.setPageStatus('CONNECTED');
    },
  };
}
