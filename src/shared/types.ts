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
  | 'SIDE_PANEL_FAILED'
  | 'INTERNAL_ERROR';

export interface ErrorPayload {
  readonly code: ErrorCode;
  readonly message: string;
}

/** Reply to every request sent to the service worker. */
export type SessionResponse =
  | { readonly ok: true; readonly snapshot: SessionSnapshot }
  | { readonly ok: false; readonly error: ErrorPayload };

export function errorResponse(code: ErrorCode, message: string): SessionResponse {
  return { ok: false, error: { code, message } };
}
