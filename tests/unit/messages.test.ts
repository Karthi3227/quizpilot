import { describe, expect, it } from 'vitest';
import { INITIAL_SNAPSHOT } from '../../src/session/sessionTypes';
import {
  isContentMessage,
  isRequestMessage,
  isStateChangedMessage,
  parseSessionResponse,
} from '../../src/shared/messages';

describe('isRequestMessage', () => {
  it.each([
    { type: 'START_SESSION', tabId: 7 },
    { type: 'STOP_SESSION' },
    { type: 'PAUSE_SESSION' },
    { type: 'RESUME_SESSION' },
    { type: 'GET_SESSION_STATUS' },
    { type: 'OPEN_SIDE_PANEL', windowId: 1 },
  ])('accepts $type', (message) => {
    expect(isRequestMessage(message)).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'START_SESSION'],
    ['an array', [{ type: 'STOP_SESSION' }]],
    ['an unknown type', { type: 'DELETE_EVERYTHING' }],
    ['a prototype key as type', { type: 'toString' }],
    ['a missing tabId', { type: 'START_SESSION' }],
    ['a string tabId', { type: 'START_SESSION', tabId: '7' }],
    ['a negative tabId', { type: 'START_SESSION', tabId: -1 }],
    ['a fractional windowId', { type: 'OPEN_SIDE_PANEL', windowId: 1.5 }],
    ['an extra field', { type: 'STOP_SESSION', code: 'alert(1)' }],
    ['a wrong extra field', { type: 'START_SESSION', windowId: 7 }],
    [
      'a non-plain object',
      Object.assign(Object.create({ inherited: true }) as object, { type: 'STOP_SESSION' }),
    ],
  ])('rejects %s', (_label, message) => {
    expect(isRequestMessage(message)).toBe(false);
  });
});

describe('isStateChangedMessage', () => {
  it('accepts a valid broadcast', () => {
    expect(
      isStateChangedMessage({ type: 'SESSION_STATE_CHANGED', snapshot: INITIAL_SNAPSHOT }),
    ).toBe(true);
  });

  it('rejects an invalid snapshot or extra fields', () => {
    expect(isStateChangedMessage({ type: 'SESSION_STATE_CHANGED', snapshot: { state: 'X' } })).toBe(
      false,
    );
    expect(
      isStateChangedMessage({
        type: 'SESSION_STATE_CHANGED',
        snapshot: INITIAL_SNAPSHOT,
        extra: 1,
      }),
    ).toBe(false);
  });
});

describe('isContentMessage', () => {
  it('accepts only the two content commands with no extra fields', () => {
    expect(isContentMessage({ type: 'CONTENT_HANDSHAKE' })).toBe(true);
    expect(isContentMessage({ type: 'CONTENT_DETACH' })).toBe(true);
    expect(isContentMessage({ type: 'CONTENT_HANDSHAKE', selector: 'body' })).toBe(false);
    expect(isContentMessage({ type: 'START_SESSION', tabId: 1 })).toBe(false);
  });
});

describe('parseSessionResponse', () => {
  it('accepts success and known errors', () => {
    expect(parseSessionResponse({ ok: true, snapshot: INITIAL_SNAPSHOT })).toEqual({
      ok: true,
      snapshot: INITIAL_SNAPSHOT,
    });
    expect(
      parseSessionResponse({ ok: false, error: { code: 'ALREADY_RUNNING', message: 'm' } }),
    ).toEqual({
      ok: false,
      error: { code: 'ALREADY_RUNNING', message: 'm' },
    });
  });

  it.each([
    ['undefined', undefined],
    ['a success without snapshot', { ok: true }],
    ['an unknown error code', { ok: false, error: { code: 'NOPE', message: 'm' } }],
    ['a non-string message', { ok: false, error: { code: 'TIMEOUT', message: 1 } }],
  ])('rejects %s', (_label, value) => {
    expect(parseSessionResponse(value)).toBeNull();
  });
});
