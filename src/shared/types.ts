import type { DetectionSnapshot } from '../session/detectionSession';
import type { SessionErrorCode, SessionSnapshot } from '../session/sessionTypes';

/** Every failure a caller of the messaging layer can observe. */
export type ErrorCode =
  | SessionErrorCode
  | 'MALFORMED_MESSAGE'
  | 'UNAUTHORIZED_SENDER'
  | 'NO_RECEIVER'
  | 'NO_RESPONSE'
  | 'TIMEOUT'
  | 'MALFORMED_RESPONSE'
  | 'PAGE_UNSUPPORTED'
  | 'SESSION_INACTIVE'
  | 'SIDE_PANEL_FAILED'
  | 'INTERNAL_ERROR';

export interface ErrorPayload {
  readonly code: ErrorCode;
  readonly message: string;
}

export interface FailureResponse {
  readonly ok: false;
  readonly error: ErrorPayload;
}

/** Reply to session requests. */
export type SessionResponse =
  { readonly ok: true; readonly snapshot: SessionSnapshot } | FailureResponse;

/** Reply to question requests; null when the caller may not read content. */
export type DetectionResponse =
  { readonly ok: true; readonly detection: DetectionSnapshot | null } | FailureResponse;

export function errorResponse(code: ErrorCode, message: string): FailureResponse {
  return { ok: false, error: { code, message } };
}
