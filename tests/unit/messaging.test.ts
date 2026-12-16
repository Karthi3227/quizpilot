import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_SNAPSHOT } from '../../src/session/sessionTypes';
import {
  onSessionStateChanged,
  OUTDATED_BACKGROUND,
  sendDetectionRequest,
  sendRequest,
} from '../../src/shared/messaging';
import { EXTENSION_ID, installChromeMock, type ChromeMock } from '../setup/chromeMock';

let chromeMock: ChromeMock;
beforeEach(() => {
  chromeMock = installChromeMock();
});

describe('sendRequest', () => {
  it('returns a validated success response', async () => {
    chromeMock.runtime.sendMessage.mockResolvedValueOnce({ ok: true, snapshot: INITIAL_SNAPSHOT });
    expect(await sendRequest({ type: 'GET_SESSION_STATUS' })).toEqual({
      ok: true,
      snapshot: INITIAL_SNAPSHOT,
    });
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({ type: 'GET_SESSION_STATUS' });
  });

  it('passes through error responses', async () => {
    const reply = { ok: false, error: { code: 'ALREADY_RUNNING', message: 'busy' } };
    chromeMock.runtime.sendMessage.mockResolvedValueOnce(reply);
    expect(await sendRequest({ type: 'START_SESSION', tabId: 1 })).toEqual(reply);
  });

  it('reports a missing response as NO_RESPONSE', async () => {
    chromeMock.runtime.sendMessage.mockResolvedValueOnce(undefined);
    const result = await sendRequest({ type: 'STOP_SESSION' });
    expect(result.ok === false && result.error.code).toBe('NO_RESPONSE');
  });

  it('reports a malformed response as MALFORMED_RESPONSE', async () => {
    chromeMock.runtime.sendMessage.mockResolvedValueOnce({ ok: true, snapshot: 'nope' });
    const result = await sendRequest({ type: 'STOP_SESSION' });
    expect(result.ok === false && result.error.code).toBe('MALFORMED_RESPONSE');
  });

  it('retries once when the service worker is not reachable, then succeeds', async () => {
    chromeMock.runtime.sendMessage
      .mockRejectedValueOnce(
        new Error('Could not establish connection. Receiving end does not exist.'),
      )
      .mockResolvedValueOnce({ ok: true, snapshot: INITIAL_SNAPSHOT });
    const result = await sendRequest({ type: 'GET_SESSION_STATUS' });
    expect(result.ok).toBe(true);
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('gives NO_RECEIVER after retries are exhausted', async () => {
    chromeMock.runtime.sendMessage.mockRejectedValue(new Error('Receiving end does not exist.'));
    const result = await sendRequest({ type: 'GET_SESSION_STATUS' }, { retries: 1 });
    expect(result.ok === false && result.error.code).toBe('NO_RECEIVER');
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('maps other transport errors to INTERNAL_ERROR without retrying', async () => {
    chromeMock.runtime.sendMessage.mockRejectedValue(new Error('something else'));
    const result = await sendRequest({ type: 'GET_SESSION_STATUS' });
    expect(result.ok === false && result.error.code).toBe('INTERNAL_ERROR');
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('times out when no reply arrives', async () => {
    vi.useFakeTimers();
    try {
      chromeMock.runtime.sendMessage.mockReturnValueOnce(new Promise(() => undefined));
      const pending = sendRequest({ type: 'GET_SESSION_STATUS' }, { timeoutMs: 500 });
      await vi.advanceTimersByTimeAsync(500);
      const result = await pending;
      expect(result.ok === false && result.error.code).toBe('TIMEOUT');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('onSessionStateChanged', () => {
  it('delivers only valid broadcasts from this extension, and unsubscribes', () => {
    const listener = vi.fn();
    const unsubscribe = onSessionStateChanged(listener);
    const valid = { type: 'SESSION_STATE_CHANGED', snapshot: INITIAL_SNAPSHOT };

    chromeMock.runtime.onMessage.emit(valid, { id: EXTENSION_ID });
    chromeMock.runtime.onMessage.emit(valid, { id: 'another-extension' });
    chromeMock.runtime.onMessage.emit(
      { type: 'SESSION_STATE_CHANGED', snapshot: {} },
      { id: EXTENSION_ID },
    );
    chromeMock.runtime.onMessage.emit({ type: 'START_SESSION', tabId: 1 }, { id: EXTENSION_ID });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(INITIAL_SNAPSHOT);

    unsubscribe();
    chromeMock.runtime.onMessage.emit(valid, { id: EXTENSION_ID });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('outdated background', () => {
  it('tells the user to reload when the worker does not know a message', async () => {
    chromeMock.runtime.sendMessage.mockResolvedValue({
      ok: false,
      error: { code: 'MALFORMED_MESSAGE', message: 'Unrecognized or malformed message.' },
    });
    expect(await sendDetectionRequest({ type: 'GET_CURRENT_QUESTION' })).toEqual({
      ok: false,
      error: { code: 'MALFORMED_MESSAGE', message: OUTDATED_BACKGROUND },
    });
  });
});
