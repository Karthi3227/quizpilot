import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  delete window.__quizpilotContentAttached;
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
    expect(window.__quizpilotContentAttached).toBe(false);

    await inject();
    expect(chromeMock.runtime.onMessage.listeners.size).toBe(1);
  });
});
