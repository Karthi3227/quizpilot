/**
 * Connects the chrome mock's runtime messaging to a real SessionController and
 * message router, so UI tests exercise the full request → state → broadcast path.
 */
import { vi } from 'vitest';
import { createMonitoring } from '../../src/background/monitoring';
import { createMessageRouter } from '../../src/background/messageRouter';
import type { ConnectResult, PageConnector } from '../../src/background/pageConnector';
import { AnswerEngine } from '../../src/intelligence/engine';
import { DetectionSession } from '../../src/session/detectionSession';
import { SessionController } from '../../src/session/sessionController';
import type { SessionSnapshot } from '../../src/session/sessionTypes';
import { EXTENSION_ID, EXTENSION_ORIGIN, POPUP_SENDER, type ChromeMock } from './chromeMock';

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

export function installFakeBackground(
  chromeMock: ChromeMock,
  connectResult: ConnectResult = { ok: true },
) {
  let saved: SessionSnapshot | undefined;
  const controller = new SessionController({
    store: { load: async () => saved, save: async (s) => void (saved = s) },
    logger,
  });
  const detection = new DetectionSession(
    { load: async () => undefined, save: async () => undefined },
    undefined,
    new AnswerEngine(),
  );
  const connector = {
    connect: vi.fn<PageConnector['connect']>(async () => connectResult),
    startDetection: vi.fn<PageConnector['startDetection']>(async () => true),
    pauseDetection: vi.fn<PageConnector['pauseDetection']>(async () => true),
    disconnect: vi.fn<PageConnector['disconnect']>(async () => undefined),
  };
  const ready = controller.init();
  createMonitoring({ controller, detection, ready, connector, extensionId: EXTENSION_ID });
  const route = createMessageRouter({
    controller,
    detection,
    ready,
    connector,
    openSidePanel: async () => undefined,
    extensionId: EXTENSION_ID,
    extensionOrigin: EXTENSION_ORIGIN,
    logger,
  });

  controller.subscribe((snapshot) => {
    chromeMock.runtime.onMessage.emit(
      { type: 'SESSION_STATE_CHANGED', snapshot },
      { id: EXTENSION_ID },
      () => undefined,
    );
  });
  detection.subscribe((snapshot) => {
    chromeMock.runtime.onMessage.emit(
      { type: 'DETECTION_SNAPSHOT_CHANGED', detection: snapshot },
      { id: EXTENSION_ID },
      () => undefined,
    );
  });
  chromeMock.runtime.sendMessage.mockImplementation((message) => route(message, POPUP_SENDER));

  return { controller, connector, detection };
}
