/**
 * Loads the real service worker module against the chrome mock. Each test
 * re-imports it to simulate a fresh worker start (e.g. after Chrome stopped it).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_STORAGE_KEY } from '../../src/shared/constants';
import type { SessionResponse } from '../../src/shared/types';
import { installChromeMock, POPUP_SENDER, type ChromeMock } from '../setup/chromeMock';

let chromeMock: ChromeMock;

async function startWorker() {
  vi.resetModules();
  await import('../../src/background/service-worker');
}

/** Delivers a message the way Chrome does and resolves with the reply. */
function send(message: unknown, sender: object = POPUP_SENDER): Promise<SessionResponse> {
  return new Promise((resolve) => {
    const [keepOpen] = chromeMock.runtime.onMessage.emit(message, sender, resolve);
    expect(keepOpen).toBe(true);
  });
}

const stored = () =>
  chromeMock.storage.session.dump()[SESSION_STORAGE_KEY] as { state: string } | undefined;

beforeEach(() => {
  chromeMock = installChromeMock();
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

describe('service worker', () => {
  it('registers its listeners synchronously at startup', async () => {
    await startWorker();
    expect(chromeMock.runtime.onMessage.listeners.size).toBe(1);
    expect(chromeMock.tabs.onRemoved.listeners.size).toBe(1);
    expect(chromeMock.tabs.onUpdated.listeners.size).toBe(1);
  });

  it('starts a session: injects the content script, persists state, broadcasts changes', async () => {
    await startWorker();
    const result = await send({ type: 'START_SESSION', tabId: 7 });

    expect(result).toMatchObject({ ok: true, snapshot: { state: 'ACTIVE', tabId: 7 } });
    expect(chromeMock.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      files: ['content/content.js'],
    });
    expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(7, { type: 'CONTENT_HANDSHAKE' });
    expect(stored()).toMatchObject({ state: 'ACTIVE' });

    const broadcastStates = chromeMock.runtime.sendMessage.mock.calls.map(
      ([m]) => (m as { snapshot: { state: string } }).snapshot.state,
    );
    expect(broadcastStates).toEqual(['STARTING', 'ACTIVE']);
  });

  it('restores an ACTIVE session after a worker restart', async () => {
    await startWorker();
    const started = await send({ type: 'START_SESSION', tabId: 7 });

    await startWorker(); // simulated restart; storage survives
    const status = await send({ type: 'GET_SESSION_STATUS' });
    expect(status).toMatchObject({ ok: true, snapshot: { state: 'ACTIVE', tabId: 7 } });
    expect(status.ok && started.ok && status.snapshot.startedAt).toBe(
      started.ok && started.snapshot.startedAt,
    );
  });

  it('stop detaches the content script and persists STOPPED', async () => {
    await startWorker();
    await send({ type: 'START_SESSION', tabId: 7 });
    const result = await send({ type: 'STOP_SESSION' });
    expect(result).toMatchObject({ ok: true, snapshot: { state: 'STOPPED', tabId: null } });
    expect(chromeMock.tabs.sendMessage).toHaveBeenLastCalledWith(7, { type: 'CONTENT_DETACH' });
    expect(stored()).toMatchObject({ state: 'STOPPED' });
  });

  it('reports a blocked page (e.g. chrome://) as an ERROR session', async () => {
    chromeMock.scripting.executeScript.mockRejectedValueOnce(
      new Error('Cannot access a chrome:// URL'),
    );
    await startWorker();
    const result = await send({ type: 'START_SESSION', tabId: 7 });
    expect(result.ok === false && result.error.code).toBe('PAGE_UNSUPPORTED');
    expect(result.ok === false && result.error.message).toMatch(/Switch to a normal website/);
    expect(stored()).toMatchObject({ state: 'ERROR', pageStatus: 'UNSUPPORTED' });
  });

  it('tells the user to click the toolbar icon when the tab has no activeTab grant', async () => {
    chromeMock.scripting.executeScript.mockRejectedValueOnce(
      new Error(
        'Cannot access contents of the page. Extension manifest must request permission to access the respective host.',
      ),
    );
    await startWorker();
    const result = await send({ type: 'START_SESSION', tabId: 7 });
    expect(result.ok === false && result.error.message).toMatch(/Click the QuizPilot toolbar icon/);
  });

  it('stops the session when its tab is closed, and ignores other tabs', async () => {
    await startWorker();
    await send({ type: 'START_SESSION', tabId: 7 });

    chromeMock.tabs.onRemoved.emit(99, {});
    await vi.waitFor(() => expect(stored()).toMatchObject({ state: 'ACTIVE' }));

    chromeMock.tabs.onRemoved.emit(7, {});
    await vi.waitFor(() => expect(stored()).toMatchObject({ state: 'STOPPED' }));
  });

  it('marks the page DISCONNECTED when the session tab navigates', async () => {
    await startWorker();
    await send({ type: 'START_SESSION', tabId: 7 });
    chromeMock.tabs.onUpdated.emit(7, { status: 'loading' }, {});
    await vi.waitFor(() =>
      expect(stored()).toMatchObject({ state: 'ACTIVE', pageStatus: 'DISCONNECTED' }),
    );
  });

  it('refuses requests from a content script', async () => {
    await startWorker();
    const result = await send({ type: 'STOP_SESSION' }, { ...POPUP_SENDER, tab: { id: 7 } });
    expect(result.ok === false && result.error.code).toBe('UNAUTHORIZED_SENDER');
  });
});
