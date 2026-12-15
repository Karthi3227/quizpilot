import { describe, expect, it, vi } from 'vitest';
import { createMessageRouter, type RouterDeps } from '../../src/background/messageRouter';
import type { ConnectResult, PageConnector } from '../../src/background/pageConnector';
import { DetectionSession } from '../../src/session/detectionSession';
import { SessionController } from '../../src/session/sessionController';
import type { SessionSnapshot } from '../../src/session/sessionTypes';
import { EXTENSION_ID, EXTENSION_ORIGIN, POPUP_SENDER } from '../setup/chromeMock';

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

function setup(connectResult: ConnectResult = { ok: true }) {
  let saved: SessionSnapshot | undefined;
  const controller = new SessionController({
    store: { load: async () => saved, save: async (s) => void (saved = s) },
    logger,
  });
  const detection = new DetectionSession({
    load: async () => undefined,
    save: async () => undefined,
  });
  const connector = {
    connect: vi.fn<PageConnector['connect']>(async () => connectResult),
    startDetection: vi.fn<PageConnector['startDetection']>(async () => true),
    pauseDetection: vi.fn<PageConnector['pauseDetection']>(async () => true),
    disconnect: vi.fn<PageConnector['disconnect']>(async () => undefined),
  };
  const openSidePanel = vi.fn<RouterDeps['openSidePanel']>(async () => undefined);
  const route = createMessageRouter({
    controller,
    detection,
    ready: controller.init(),
    connector,
    openSidePanel,
    extensionId: EXTENSION_ID,
    extensionOrigin: EXTENSION_ORIGIN,
    logger,
  });
  return { route, controller, connector, openSidePanel };
}

describe('message router — sender and message validation', () => {
  it.each([
    ['another extension', { id: 'evil', url: 'chrome-extension://evil/x.html' }],
    ['a content script', { ...POPUP_SENDER, tab: { id: 7 } }],
    ['a web page URL', { id: EXTENSION_ID, url: 'https://example.com/' }],
    ['no URL', { id: EXTENSION_ID }],
  ])('refuses requests from %s', async (_label, sender) => {
    const { route, controller } = setup();
    const result = await route(
      { type: 'START_SESSION', tabId: 7 },
      sender as chrome.runtime.MessageSender,
    );
    expect(result.ok === false && result.error.code).toBe('UNAUTHORIZED_SENDER');
    expect(controller.snapshot.state).toBe('IDLE');
  });

  it.each([undefined, null, 'STOP', { type: 'NOPE' }, { type: 'START_SESSION', tabId: 'x' }])(
    'rejects malformed message %j',
    async (message) => {
      const { route } = setup();
      const result = await route(message, POPUP_SENDER);
      expect(result.ok === false && result.error.code).toBe('MALFORMED_MESSAGE');
    },
  );
});

describe('message router — session commands', () => {
  it('START_SESSION injects, handshakes and activates', async () => {
    const { route, connector } = setup();
    const result = await route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    expect(connector.connect).toHaveBeenCalledWith(7);
    expect(result).toMatchObject({
      ok: true,
      snapshot: { state: 'ACTIVE', tabId: 7, pageStatus: 'CONNECTED' },
    });
  });

  it('START_SESSION on an inaccessible page ends in ERROR with a clear reason', async () => {
    const { route, controller } = setup({ ok: false, message: 'blocked page' });
    const result = await route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    expect(result).toEqual({
      ok: false,
      error: { code: 'PAGE_UNSUPPORTED', message: 'blocked page' },
    });
    expect(controller.snapshot).toMatchObject({
      state: 'ERROR',
      error: 'blocked page',
      pageStatus: 'UNSUPPORTED',
    });
  });

  it('a duplicate START_SESSION is rejected and does not inject again', async () => {
    const { route, connector } = setup();
    await route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    const second = await route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    expect(second.ok === false && second.error.code).toBe('ALREADY_RUNNING');
    expect(connector.connect).toHaveBeenCalledTimes(1);
  });

  it('STOP during STARTING wins: the session stays STOPPED and the page is detached', async () => {
    const { route, connector, controller } = setup();
    let finishConnect: (r: ConnectResult) => void = () => undefined;
    connector.connect.mockImplementationOnce(
      () => new Promise((resolve) => (finishConnect = resolve)),
    );

    const starting = route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    await vi.waitFor(() => expect(controller.snapshot.state).toBe('STARTING'));
    await route({ type: 'STOP_SESSION' }, POPUP_SENDER);
    finishConnect({ ok: true });

    expect(await starting).toMatchObject({ ok: true, snapshot: { state: 'STOPPED' } });
    expect(connector.disconnect).toHaveBeenCalledWith(7);
  });

  it('PAUSE, RESUME, STOP and GET_SESSION_STATUS drive the controller', async () => {
    const { route, connector } = setup();
    await route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    expect(await route({ type: 'PAUSE_SESSION' }, POPUP_SENDER)).toMatchObject({
      snapshot: { state: 'PAUSED' },
    });
    expect(await route({ type: 'RESUME_SESSION' }, POPUP_SENDER)).toMatchObject({
      snapshot: { state: 'ACTIVE' },
    });
    expect(await route({ type: 'STOP_SESSION' }, POPUP_SENDER)).toMatchObject({
      snapshot: { state: 'STOPPED' },
    });
    expect(connector.disconnect).toHaveBeenCalledWith(7);
    expect(await route({ type: 'GET_SESSION_STATUS' }, POPUP_SENDER)).toMatchObject({
      ok: true,
      snapshot: { state: 'STOPPED' },
    });
  });

  it('invalid transitions come back as INVALID_TRANSITION', async () => {
    const { route } = setup();
    const result = await route({ type: 'PAUSE_SESSION' }, POPUP_SENDER);
    expect(result.ok === false && result.error.code).toBe('INVALID_TRANSITION');
  });

  it('OPEN_SIDE_PANEL opens the panel, and reports failure', async () => {
    const { route, openSidePanel } = setup();
    expect((await route({ type: 'OPEN_SIDE_PANEL', windowId: 3 }, POPUP_SENDER)).ok).toBe(true);
    expect(openSidePanel).toHaveBeenCalledWith(3);

    openSidePanel.mockRejectedValueOnce(new Error('no user gesture'));
    const failed = await route({ type: 'OPEN_SIDE_PANEL', windowId: 3 }, POPUP_SENDER);
    expect(failed.ok === false && failed.error.code).toBe('SIDE_PANEL_FAILED');
  });

  it('unexpected exceptions become INTERNAL_ERROR', async () => {
    const { route, connector } = setup();
    connector.connect.mockRejectedValueOnce(new Error('kaboom'));
    const result = await route({ type: 'START_SESSION', tabId: 7 }, POPUP_SENDER);
    expect(result.ok === false && result.error.code).toBe('INTERNAL_ERROR');
  });
});
