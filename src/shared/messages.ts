/**
 * Message protocol. Messages are plain data: a fixed set of types with
 * validated fields. Anything that does not match exactly is rejected. No
 * message carries code or markup; page content is limited to the extracted
 * question and option text.
 */
import {
  isInvalidReason,
  isQuestionSource,
  LIMITS,
  parseQuestion,
  type ExtractedQuestion,
} from '../detection/detectionTypes';
import type { MetricsSummary } from '../detection/metrics';
import {
  parseDetectionSnapshot,
  type DetectionSnapshot,
  type PageDetectionEvent,
} from '../session/detectionSession';
import { parseSnapshot, type SessionSnapshot } from '../session/sessionTypes';
import type { DetectionResponse, ErrorCode, FailureResponse, SessionResponse } from './types';

// ---- UI (popup / side panel) → service worker -------------------------------

export type SessionRequest =
  | { readonly type: 'START_SESSION'; readonly tabId: number }
  | { readonly type: 'STOP_SESSION' }
  | { readonly type: 'PAUSE_SESSION' }
  | { readonly type: 'RESUME_SESSION' }
  | { readonly type: 'GET_SESSION_STATUS' }
  | { readonly type: 'OPEN_SIDE_PANEL'; readonly windowId: number };

export type DetectionRequest =
  | { readonly type: 'GET_CURRENT_QUESTION' }
  | { readonly type: 'CLEAR_CURRENT_QUESTION' }
  | { readonly type: 'CLEAR_QUESTION_HISTORY' };

export type RequestMessage = SessionRequest | DetectionRequest;
export type RequestType = RequestMessage['type'];

// ---- service worker → UI (broadcast) ----------------------------------------

export interface StateChangedMessage {
  readonly type: 'SESSION_STATE_CHANGED';
  readonly snapshot: SessionSnapshot;
}

export interface DetectionChangedMessage {
  readonly type: 'DETECTION_SNAPSHOT_CHANGED';
  readonly detection: DetectionSnapshot;
}

// ---- content script → service worker ----------------------------------------

/** QUESTION_*, DETECTION_ERROR and DETECTION_STATUS_CHANGED events. */
export interface DetectionMessage {
  readonly type: PageDetectionEvent['type'];
  readonly sessionId: string;
  readonly event: PageDetectionEvent;
}

// ---- service worker → content script ----------------------------------------

export type ContentMessage =
  | { readonly type: 'CONTENT_HANDSHAKE' }
  | {
      readonly type: 'CONTENT_START_DETECTION';
      readonly sessionId: string;
      readonly known: readonly ExtractedQuestion[];
    }
  | { readonly type: 'CONTENT_PAUSE_DETECTION' }
  | { readonly type: 'CONTENT_GET_METRICS' }
  | { readonly type: 'CONTENT_DETACH' };

export interface ContentReply {
  readonly ok: true;
  readonly ready: boolean;
  /** Only for CONTENT_GET_METRICS: timings and counts, no content. */
  readonly metrics?: MetricsSummary | null;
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
  GET_CURRENT_QUESTION: {},
  CLEAR_CURRENT_QUESTION: {},
  CLEAR_QUESTION_HISTORY: {},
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
  'SESSION_INACTIVE',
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

export function isDetectionChangedMessage(v: unknown): v is DetectionChangedMessage {
  return (
    isPlainObject(v) &&
    v.type === 'DETECTION_SNAPSHOT_CHANGED' &&
    Object.keys(v).length === 2 &&
    parseDetectionSnapshot(v.detection) !== null
  );
}

const isSessionId = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 64;

/** Question data must be exactly what the detector produces: no extra fields. */
const isExactQuestion = (v: unknown): v is ExtractedQuestion =>
  isPlainObject(v) && parseQuestion(v) !== null && Object.keys(v).length === 10;

function isPageDetectionEvent(v: unknown): v is PageDetectionEvent {
  if (!isPlainObject(v)) return false;
  const size = Object.keys(v).length;
  switch (v.type) {
    case 'QUESTION_DETECTED':
      return (
        size === 2 &&
        isExactQuestion(v.question) &&
        v.question.detectionStatus === 'WAITING_FOR_OPTIONS'
      );
    case 'QUESTION_READY':
    case 'QUESTION_UPDATED':
      return (
        size === 2 &&
        isExactQuestion(v.question) &&
        v.question.detectionStatus === v.type &&
        v.question.optionCount >= LIMITS.minOptions
      );
    case 'QUESTION_INVALID':
      return size === 2 && isInvalidReason(v.reason);
    case 'DETECTION_ERROR':
      return size === 1;
    case 'DETECTION_STATUS_CHANGED':
      return (
        size === 3 &&
        (((v.state === 'OBSERVING' || v.state === 'QUESTION_OPEN') && isQuestionSource(v.source)) ||
          (v.state === 'IDLE' && v.source === null))
      );
    default:
      return false;
  }
}

export function isDetectionMessage(v: unknown): v is DetectionMessage {
  return (
    isPlainObject(v) &&
    Object.keys(v).length === 3 &&
    isSessionId(v.sessionId) &&
    isPageDetectionEvent(v.event) &&
    v.type === v.event.type
  );
}

export function isContentMessage(v: unknown): v is ContentMessage {
  if (!isPlainObject(v)) return false;
  const size = Object.keys(v).length;
  switch (v.type) {
    case 'CONTENT_HANDSHAKE':
    case 'CONTENT_PAUSE_DETECTION':
    case 'CONTENT_GET_METRICS':
    case 'CONTENT_DETACH':
      return size === 1;
    case 'CONTENT_START_DETECTION':
      return (
        size === 3 &&
        isSessionId(v.sessionId) &&
        Array.isArray(v.known) &&
        v.known.length <= LIMITS.maxHistory &&
        v.known.every(isExactQuestion)
      );
    default:
      return false;
  }
}

export function isContentReply(v: unknown): v is ContentReply {
  return isPlainObject(v) && v.ok === true && typeof v.ready === 'boolean';
}

function parseFailure(v: Record<string, unknown>): FailureResponse | null {
  if (v.ok === false && isPlainObject(v.error)) {
    const { code, message } = v.error;
    if (ERROR_CODES.has(code as ErrorCode) && typeof message === 'string') {
      return { ok: false, error: { code: code as ErrorCode, message } };
    }
  }
  return null;
}

/** Validates a reply from the service worker and normalizes its snapshot. */
export function parseSessionResponse(v: unknown): SessionResponse | null {
  if (!isPlainObject(v)) return null;
  if (v.ok !== true) return parseFailure(v);
  const snapshot = parseSnapshot(v.snapshot);
  return snapshot ? { ok: true, snapshot } : null;
}

export function parseDetectionResponse(v: unknown): DetectionResponse | null {
  if (!isPlainObject(v)) return null;
  if (v.ok !== true) return parseFailure(v);
  if (v.detection === null) return { ok: true, detection: null };
  const detection = parseDetectionSnapshot(v.detection);
  return detection ? { ok: true, detection } : null;
}
