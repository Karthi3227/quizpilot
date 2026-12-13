/**
 * Message protocol. Messages are plain data: a fixed set of types with
 * validated fields. Anything that does not match exactly is rejected, and no
 * message ever carries code or page content.
 */
import { parseSnapshot, type SessionSnapshot } from '../session/sessionTypes';
import type { ErrorCode, SessionResponse } from './types';

// ---- UI (popup / side panel) → service worker -------------------------------

export type RequestMessage =
  | { readonly type: 'START_SESSION'; readonly tabId: number }
  | { readonly type: 'STOP_SESSION' }
  | { readonly type: 'PAUSE_SESSION' }
  | { readonly type: 'RESUME_SESSION' }
  | { readonly type: 'GET_SESSION_STATUS' }
  | { readonly type: 'OPEN_SIDE_PANEL'; readonly windowId: number };

export type RequestType = RequestMessage['type'];

// ---- service worker → UI (broadcast) ----------------------------------------

export interface StateChangedMessage {
  readonly type: 'SESSION_STATE_CHANGED';
  readonly snapshot: SessionSnapshot;
}

// ---- service worker → content script ----------------------------------------

export type ContentMessage =
  { readonly type: 'CONTENT_HANDSHAKE' } | { readonly type: 'CONTENT_DETACH' };

export interface ContentReply {
  readonly ok: true;
  readonly ready: boolean;
}

// ---- validation -------------------------------------------------------------

const isNonNegativeInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** Extra fields each request type may carry, with their validators. */
const REQUEST_FIELDS: Readonly<
  Record<RequestType, Readonly<Record<string, (v: unknown) => boolean>>>
> = {
  START_SESSION: { tabId: isNonNegativeInt },
  STOP_SESSION: {},
  PAUSE_SESSION: {},
  RESUME_SESSION: {},
  GET_SESSION_STATUS: {},
  OPEN_SIDE_PANEL: { windowId: isNonNegativeInt },
};

export const REQUEST_TYPES = Object.keys(REQUEST_FIELDS) as RequestType[];

const ERROR_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'INVALID_TRANSITION',
  'ALREADY_RUNNING',
  'INVALID_ARGUMENT',
  'MALFORMED_MESSAGE',
  'UNAUTHORIZED_SENDER',
  'NO_RECEIVER',
  'NO_RESPONSE',
  'TIMEOUT',
  'MALFORMED_RESPONSE',
  'PAGE_UNSUPPORTED',
  'SIDE_PANEL_FAILED',
  'INTERNAL_ERROR',
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v) as unknown;
  return proto === Object.prototype || proto === null;
}

/** True only for a known request type with exactly the expected, valid fields. */
export function isRequestMessage(v: unknown): v is RequestMessage {
  if (!isPlainObject(v) || typeof v.type !== 'string') return false;
  if (!Object.hasOwn(REQUEST_FIELDS, v.type)) return false;
  const fields = REQUEST_FIELDS[v.type as RequestType];
  const keys = Object.keys(v).filter((k) => k !== 'type');
  if (keys.length !== Object.keys(fields).length) return false;
  return keys.every((k) => Object.hasOwn(fields, k) && fields[k]?.(v[k]) === true);
}

export function isStateChangedMessage(v: unknown): v is StateChangedMessage {
  return (
    isPlainObject(v) &&
    v.type === 'SESSION_STATE_CHANGED' &&
    Object.keys(v).length === 2 &&
    parseSnapshot(v.snapshot) !== null
  );
}

export function isContentMessage(v: unknown): v is ContentMessage {
  return (
    isPlainObject(v) &&
    Object.keys(v).length === 1 &&
    (v.type === 'CONTENT_HANDSHAKE' || v.type === 'CONTENT_DETACH')
  );
}

export function isContentReply(v: unknown): v is ContentReply {
  return isPlainObject(v) && v.ok === true && typeof v.ready === 'boolean';
}

/** Validates a reply from the service worker and normalizes its snapshot. */
export function parseSessionResponse(v: unknown): SessionResponse | null {
  if (!isPlainObject(v)) return null;
  if (v.ok === true) {
    const snapshot = parseSnapshot(v.snapshot);
    return snapshot ? { ok: true, snapshot } : null;
  }
  if (v.ok === false && isPlainObject(v.error)) {
    const { code, message } = v.error;
    if (ERROR_CODES.has(code as ErrorCode) && typeof message === 'string') {
      return { ok: false, error: { code: code as ErrorCode, message } };
    }
  }
  return null;
}
