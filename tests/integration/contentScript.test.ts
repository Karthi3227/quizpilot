import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderQuiz } from '../../simulator/quizView';
import { EXTENSION_ID, installChromeMock, type ChromeMock } from '../setup/chromeMock';

let chromeMock: ChromeMock;

async function inject() {
  vi.resetModules();
  await import('../../src/content/content');
}

function deliver(message: unknown, senderId = EXTENSION_ID) {
  const reply = vi.fn();
  chromeMock.runtime.onMessage.emit(message, { id: senderId }, reply);
  return reply;
}

beforeEach(() => {
  chromeMock = installChromeMock();
  window.__quizpilotContent = undefined;
});

describe('content script', () => {
  it('answers the handshake', async () => {
    await inject();
    expect(deliver({ type: 'CONTENT_HANDSHAKE' })).toHaveBeenCalledWith({ ok: true, ready: true });
  });

  it('does not stack listeners when injected twice', async () => {
    await inject();
    await inject();
    expect(chromeMock.runtime.onMessage.listeners.size).toBe(1);
  });

  it('ignores other senders and unknown messages', async () => {
    await inject();
    expect(deliver({ type: 'CONTENT_HANDSHAKE' }, 'other-extension')).not.toHaveBeenCalled();
    expect(deliver({ type: 'READ_PAGE' })).not.toHaveBeenCalled();
  });

  it('removes its listener on detach and can be injected again', async () => {
    await inject();
    expect(deliver({ type: 'CONTENT_DETACH' })).toHaveBeenCalledWith({ ok: true, ready: false });
    expect(chromeMock.runtime.onMessage.listeners.size).toBe(0);
    expect(window.__quizpilotContent).toBeUndefined();

    await inject();
    expect(chromeMock.runtime.onMessage.listeners.size).toBe(1);
  });
});

describe('content script — monitoring', () => {
  const START = { type: 'CONTENT_START_DETECTION', sessionId: 's1', known: [] };
  const sent = () =>
    chromeMock.runtime.sendMessage.mock.calls.map(([m]) => (m as { type: string }).type);
  const reply = (value: unknown) => chromeMock.runtime.sendMessage.mockResolvedValue(value);
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeEach(() => {
    document.head.innerHTML = '<meta name="quizpilot-simulator" content="1">';
    document.body.innerHTML = '<div id="quiz"></div>';
    reply({ ok: true, detection: null });
  });
  const show = (question: string) =>
    renderQuiz(document.getElementById('quiz') as HTMLElement, { question, options: ['a', 'b'] });

  it('reports the question with the session id, in order', async () => {
    await inject();
    show('What is ML?');
    expect(deliver(START)).toHaveBeenCalledWith({ ok: true, ready: true });
    await vi.waitFor(() => expect(sent()).toEqual(['DETECTION_STATUS_CHANGED', 'QUESTION_READY']));
    expect(chromeMock.runtime.sendMessage.mock.calls[1]?.[0]).toMatchObject({
      sessionId: 's1',
      event: { question: { questionText: 'What is ML?', optionCount: 2 } },
    });
    deliver({ type: 'CONTENT_DETACH' });
  });

  it('reads nothing before it is told to start', async () => {
    show('What is ML?');
    await inject();
    await wait(60);
    expect(sent()).toEqual([]);
    deliver({ type: 'CONTENT_DETACH' });
  });

  it('reports an unsupported page without reading it', async () => {
    document.head.innerHTML = '';
    show('What is ML?');
    await inject();
    deliver(START);
    await vi.waitFor(() => expect(sent()).toHaveLength(1));
    expect(chromeMock.runtime.sendMessage.mock.calls[0]?.[0]).toMatchObject({
      event: { state: 'IDLE', source: null },
    });
    deliver({ type: 'CONTENT_DETACH' });
  });

  it.each(['CONTENT_PAUSE_DETECTION', 'CONTENT_DETACH'])('stops reading on %s', async (type) => {
    await inject();
    deliver(START);
    await vi.waitFor(() => expect(sent()).toHaveLength(1));
    deliver({ type });
    show('What is ML?');
    await wait(80);
    expect(sent()).toHaveLength(1);
  });

  it('a second start replaces the first instead of doubling reports', async () => {
    await inject();
    deliver(START);
    deliver(START);
    await wait(20);
    chromeMock.runtime.sendMessage.mockClear();
    show('What is ML?');
    await wait(80);
    expect(sent()).toEqual(['QUESTION_READY']);
    deliver({ type: 'CONTENT_DETACH' });
  });

  it('stops watching when the session no longer exists', async () => {
    reply({ ok: false, error: { code: 'SESSION_INACTIVE', message: 'x' } });
    await inject();
    deliver(START);
    await vi.waitFor(() => expect(sent()).toHaveLength(1));
    await wait(10);
    show('What is ML?');
    await wait(80);
    expect(sent()).toHaveLength(1);
  });

  it('retries a report that got no answer', async () => {
    chromeMock.runtime.sendMessage.mockResolvedValueOnce(undefined);
    await inject();
    deliver(START);
    await vi.waitFor(() => expect(sent()).toHaveLength(2), { timeout: 2000 });
    expect(sent()).toEqual(['DETECTION_STATUS_CHANGED', 'DETECTION_STATUS_CHANGED']);
    deliver({ type: 'CONTENT_DETACH' });
  });

  it('replaces a copy left over from before an extension reload', async () => {
    const detach = vi.fn();
    window.__quizpilotContent = { isAlive: () => false, detach };
    await inject();
    expect(detach).toHaveBeenCalled();
    expect(deliver({ type: 'CONTENT_HANDSHAKE' })).toHaveBeenCalled();
  });

  it('returns timings only, never content, as metrics', async () => {
    await inject();
    show('What is ML?');
    deliver(START);
    const metrics = deliver({ type: 'CONTENT_GET_METRICS' });
    expect(metrics.mock.calls[0]?.[0]).toMatchObject({ metrics: { successful: 1, failed: 0 } });
    expect(JSON.stringify(metrics.mock.calls)).not.toContain('What is ML?');
    deliver({ type: 'CONTENT_DETACH' });
  });
});
