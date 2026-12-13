/**
 * Session domain types and pure helpers. No browser APIs here, so everything in
 * this file can be used from any context and tested in isolation.
 */

export const SESSION_STATES = ['IDLE', 'STARTING', 'ACTIVE', 'PAUSED', 'STOPPED', 'ERROR'] as const;
export type SessionState = (typeof SESSION_STATES)[number];

/** Connection state between the session and the tab it was started on. */
export const PAGE_STATUSES = ['NOT_CONNECTED', 'CONNECTED', 'UNSUPPORTED', 'DISCONNECTED'] as const;
export type PageStatus = (typeof PAGE_STATUSES)[number];

/**
 * Everything persisted about a session. Durations are derived from timestamps
 * (never from running timers) so a service-worker restart loses nothing.
 */
export interface SessionSnapshot {
  readonly state: SessionState;
  readonly sessionId: string | null;
  readonly tabId: number | null;
  readonly pageStatus: PageStatus;
  /** Epoch ms when the session became ACTIVE. */
  readonly startedAt: number | null;
  /** Epoch ms when the current pause began; null unless PAUSED. */
  readonly pausedAt: number | null;
  /** Sum of completed pauses, in ms. */
  readonly totalPausedMs: number;
  /** Epoch ms when the session reached STOPPED or ERROR. */
  readonly endedAt: number | null;
  /** Human-readable reason, set only in ERROR. */
  readonly error: string | null;
  readonly updatedAt: number;
}

export type SessionErrorCode = 'INVALID_TRANSITION' | 'ALREADY_RUNNING' | 'INVALID_ARGUMENT';

export interface SessionError {
  readonly code: SessionErrorCode;
  readonly message: string;
}

export type TransitionResult =
  | { readonly ok: true; readonly snapshot: SessionSnapshot }
  | { readonly ok: false; readonly error: SessionError };

/** Persistence boundary; the Chrome implementation lives in sessionStorage.ts. */
export interface SessionStore {
  load(): Promise<unknown>;
  save(snapshot: SessionSnapshot): Promise<void>;
}

export const INITIAL_SNAPSHOT: SessionSnapshot = Object.freeze({
  state: 'IDLE',
  sessionId: null,
  tabId: null,
  pageStatus: 'NOT_CONNECTED',
  startedAt: null,
  pausedAt: null,
  totalPausedMs: 0,
  endedAt: null,
  error: null,
  updatedAt: 0,
});

/** The complete lifecycle graph. Anything not listed here is rejected. */
export const ALLOWED_TRANSITIONS: Readonly<Record<SessionState, readonly SessionState[]>> = {
  IDLE: ['STARTING'],
  STARTING: ['ACTIVE', 'STOPPED', 'ERROR'],
  ACTIVE: ['PAUSED', 'STOPPED', 'ERROR'],
  PAUSED: ['ACTIVE', 'STOPPED', 'ERROR'],
  STOPPED: ['STARTING'],
  ERROR: ['STARTING'],
};

export function canTransition(from: SessionState, to: SessionState): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** A session is "running" from the moment it starts until it stops or fails. */
export function isSessionRunning(state: SessionState): boolean {
  return state === 'STARTING' || state === 'ACTIVE' || state === 'PAUSED';
}

/** Active (unpaused) time in ms, computed from timestamps. */
export function getSessionDurationMs(snapshot: SessionSnapshot, now: number): number {
  if (snapshot.startedAt === null) return 0;
  let end = now;
  if (snapshot.state === 'PAUSED' && snapshot.pausedAt !== null) end = snapshot.pausedAt;
  else if (snapshot.endedAt !== null) end = snapshot.endedAt;
  return Math.max(0, end - snapshot.startedAt - snapshot.totalPausedMs);
}

const isNullableNumber = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isFinite(v));
const isNullableString = (v: unknown): v is string | null => v === null || typeof v === 'string';

/**
 * Validates untrusted data (storage, messages) as a snapshot. Returns null for
 * anything that does not match exactly, so corrupt state is never adopted.
 */
export function parseSnapshot(value: unknown): SessionSnapshot | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (!SESSION_STATES.includes(v.state as SessionState)) return null;
  if (!PAGE_STATUSES.includes(v.pageStatus as PageStatus)) return null;
  if (!isNullableString(v.sessionId) || !isNullableString(v.error)) return null;
  for (const key of ['tabId', 'startedAt', 'pausedAt', 'endedAt'] as const) {
    if (!isNullableNumber(v[key])) return null;
  }
  if (typeof v.totalPausedMs !== 'number' || !Number.isFinite(v.totalPausedMs)) return null;
  if (v.totalPausedMs < 0) return null;
  if (typeof v.updatedAt !== 'number' || !Number.isFinite(v.updatedAt)) return null;
  return {
    state: v.state as SessionState,
    sessionId: v.sessionId,
    tabId: v.tabId as number | null,
    pageStatus: v.pageStatus as PageStatus,
    startedAt: v.startedAt as number | null,
    pausedAt: v.pausedAt as number | null,
    totalPausedMs: v.totalPausedMs,
    endedAt: v.endedAt as number | null,
    error: v.error,
    updatedAt: v.updatedAt,
  };
}
