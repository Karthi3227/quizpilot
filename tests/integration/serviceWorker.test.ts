/**
 * Loads the real service worker module against the chrome mock. Each test
 * re-imports it to simulate a fresh worker start (e.g. after Chrome stopped it).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DETECTION_STORAGE_KEY, SESSION_STORAGE_KEY } from '../../src/shared/constants';
import type { SessionResponse } from '../../src/shared/types';
import { makeQuestion } from '../setup/questions';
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

    const broadcastStates = chromeMock.runtime.sendMessage.mock.calls
      .map(([m]) => m as { type: string; snapshot: { state: string } })
      .filter((m) => m.type === 'SESSION_STATE_CHANGED')
      .map((m) => m.snapshot.state);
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

describe('service worker — page monitoring', () => {
  const page = (patch = {}) => ({ id: POPUP_SENDER.id, tab: { id: 7 }, frameId: 0, ...patch });
  const sentTo = (type: string) =>
    chromeMock.tabs.sendMessage.mock.calls
      .filter(([, m]) => (m as { type: string }).type === type)
      .map(([tabId, m]) => ({ tabId, ...(m as { sessionId: string; known: unknown[] }) }));
  const question = makeQuestion();
  const report = (sessionId: string, event: object = { type: 'QUESTION_READY', question }) => ({
    type: (event as { type: string }).type,
    sessionId,
    event,
  });
  const detection = async () => {
    const reply = (await send({ type: 'GET_CURRENT_QUESTION' })) as unknown as {
      detection: { current: { questionId: string } | null; history: unknown[]; state: string };
    };
    return reply.detection;
  };
  async function start(): Promise<string> {
    await startWorker();
    const reply = await send({ type: 'START_SESSION', tabId: 7 });
    return (reply.ok && reply.snapshot.sessionId) || '';
  }

  it('starts monitoring the session tab once, after the session is active', async () => {
    const sessionId = await start();
    expect(sentTo('CONTENT_START_DETECTION')).toEqual([
      { tabId: 7, type: 'CONTENT_START_DETECTION', sessionId, known: [] },
    ]);
  });

  it('stores a reported question without echoing content back to the page', async () => {
    const sessionId = await start();
    expect(await send(report(sessionId), page())).toEqual({ ok: true, detection: null });
    expect(await detection()).toMatchObject({ state: 'QUESTION_READY', current: question });
  });

  it.each([
    ['another tab', page({ tab: { id: 8 } }), 'SESSION_INACTIVE'],
    ['an embedded frame', page({ frameId: 3 }), 'UNAUTHORIZED_SENDER'],
    ['another extension', page({ id: 'other' }), 'UNAUTHORIZED_SENDER'],
  ])('refuses questions from %s', async (_label, sender, code) => {
    const sessionId = await start();
    expect(await send(report(sessionId), sender)).toMatchObject({ error: { code } });
    expect((await detection()).current).toBeNull();
  });

  it('refuses stale sessions and malformed questions', async () => {
    const sessionId = await start();
    expect(await send(report('old-session'), page())).toMatchObject({ ok: false });
    const extra = { type: 'QUESTION_READY', question: { ...question, html: '<p>' } };
    expect(await send(report(sessionId, extra), page())).toMatchObject({ ok: false });
    const bare = { type: 'QUESTION_READY', question: makeQuestion({}, []) };
    expect(await send(report(sessionId, bare), page())).toMatchObject({ ok: false });
    expect((await detection()).current).toBeNull();
  });

  it('refuses reports while paused, and passes known questions on resume', async () => {
    const sessionId = await start();
    await send(report(sessionId), page());
    await send({ type: 'PAUSE_SESSION' });
    expect(sentTo('CONTENT_PAUSE_DETECTION')).toHaveLength(1);
    expect(await send(report(sessionId), page())).toMatchObject({
      error: { code: 'SESSION_INACTIVE' },
    });
    await send({ type: 'RESUME_SESSION' });
    expect(sentTo('CONTENT_START_DETECTION')[1]?.known).toEqual([question]);
  });

  it('erases question data from storage on stop, and refuses late reports', async () => {
    const sessionId = await start();
    await send(report(sessionId), page());
    const saved = () => JSON.stringify(chromeMock.storage.session.dump()[DETECTION_STORAGE_KEY]);
    expect(saved()).toContain(question.questionText);
    await send({ type: 'STOP_SESSION' });
    expect(await send(report(sessionId), page())).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(saved()).not.toContain(question.questionText));
    expect(await detection()).toMatchObject({ current: null, history: [] });
  });

  it('keeps the question through a worker restart without restarting the page', async () => {
    const sessionId = await start();
    await send(report(sessionId), page());
    await startWorker();
    const reply = await new Promise((resolve) => {
      const results = [...chromeMock.runtime.onMessage.listeners].at(-1);
      (results as (...a: unknown[]) => unknown)(
        { type: 'GET_CURRENT_QUESTION' },
        POPUP_SENDER,
        resolve,
      );
    });
    expect(reply).toMatchObject({ detection: { current: question, history: [question] } });
    expect(sentTo('CONTENT_START_DETECTION')).toHaveLength(1);
  });

  it('reconnects after a reload and resumes monitoring', async () => {
    const sessionId = await start();
    await send(report(sessionId), page());
    chromeMock.tabs.onUpdated.emit(7, { status: 'loading' }, {});
    await vi.waitFor(() => expect(stored()).toMatchObject({ pageStatus: 'DISCONNECTED' }));
    chromeMock.tabs.onUpdated.emit(7, { status: 'complete' }, {});
    await vi.waitFor(() => expect(sentTo('CONTENT_START_DETECTION')).toHaveLength(2));
    expect(stored()).toMatchObject({ state: 'ACTIVE', pageStatus: 'CONNECTED' });
    expect(chromeMock.scripting.executeScript).toHaveBeenCalledTimes(2);
  });

  it('stays disconnected when the new page is off limits', async () => {
    await start();
    chromeMock.tabs.onUpdated.emit(7, { status: 'loading' }, {});
    await vi.waitFor(() => expect(stored()).toMatchObject({ pageStatus: 'DISCONNECTED' }));
    chromeMock.scripting.executeScript.mockRejectedValueOnce(new Error('Cannot access'));
    chromeMock.tabs.onUpdated.emit(7, { status: 'complete' }, {});
    await vi.waitFor(() => expect(chromeMock.scripting.executeScript).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect(stored()).toMatchObject({ state: 'ACTIVE', pageStatus: 'DISCONNECTED' });
    expect(sentTo('CONTENT_START_DETECTION')).toHaveLength(1);
  });

  it('reports an error when the page does not confirm monitoring', async () => {
    chromeMock.tabs.sendMessage.mockImplementation(async (_tab, message) => {
      if ((message as { type: string }).type === 'CONTENT_START_DETECTION') throw new Error('gone');
      return { ok: true, ready: true };
    });
    await start();
    await vi.waitFor(async () => expect((await detection()).state).toBe('ERROR'));
  });
});
