import { createLogger, type Logger } from '../utils/logger';
import {
  canTransition,
  INITIAL_SNAPSHOT,
  isSessionRunning,
  parseSnapshot,
  type PageStatus,
  type SessionErrorCode,
  type SessionSnapshot,
  type SessionState,
  type SessionStore,
  type TransitionResult,
} from './sessionTypes';

export type SessionListener = (snapshot: SessionSnapshot) => void;

export interface SessionControllerOptions {
  store: SessionStore;
  now?: () => number;
  createId?: () => string;
  logger?: Logger;
}

const INTERRUPTED_START =
  'Session start was interrupted by an extension restart. Start a new session.';

/**
 * Owns the session lifecycle. It is UI-independent and has no direct Chrome
 * API dependency: persistence is injected, and callers (the service worker)
 * react to state changes through subscribe().
 *
 * Every transition is decided synchronously, before any await, so two
 * concurrent start() calls can never both succeed.
 */
export class SessionController {
  readonly #store: SessionStore;
  readonly #now: () => number;
  readonly #createId: () => string;
  readonly #log: Logger;
  readonly #listeners = new Set<SessionListener>();
  #snapshot: SessionSnapshot = INITIAL_SNAPSHOT;
  #persistQueue: Promise<void> = Promise.resolve();
  #initPromise: Promise<SessionSnapshot> | null = null;

  constructor(options: SessionControllerOptions) {
    this.#store = options.store;
    this.#now = options.now ?? Date.now;
    this.#createId = options.createId ?? (() => crypto.randomUUID());
    this.#log = options.logger ?? createLogger('session');
  }

  get snapshot(): SessionSnapshot {
    return this.#snapshot;
  }

  /** Restores persisted state once; safe to call repeatedly. */
  init(): Promise<SessionSnapshot> {
    this.#initPromise ??= this.#restore();
    return this.#initPromise;
  }

  subscribe(listener: SessionListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Removes all listeners. Call when the owning context shuts down. */
  dispose(): void {
    this.#listeners.clear();
  }

  start(tabId: number): Promise<TransitionResult> {
    if (!Number.isInteger(tabId) || tabId < 0) {
      return this.#reject('INVALID_ARGUMENT', 'A valid tab id is required to start a session.');
    }
    if (isSessionRunning(this.#snapshot.state)) {
      return this.#reject('ALREADY_RUNNING', 'A session is already running.');
    }
    return this.#transition('STARTING', {
      sessionId: this.#createId(),
      tabId,
      pageStatus: 'NOT_CONNECTED',
      startedAt: null,
      pausedAt: null,
      totalPausedMs: 0,
      endedAt: null,
      error: null,
    });
  }

  /** STARTING → ACTIVE once the tab connection is confirmed. */
  activate(): Promise<TransitionResult> {
    if (this.#snapshot.state !== 'STARTING') return this.#invalid('activate');
    return this.#transition('ACTIVE', { startedAt: this.#now(), pageStatus: 'CONNECTED' });
  }

  pause(): Promise<TransitionResult> {
    if (this.#snapshot.state !== 'ACTIVE') return this.#invalid('pause');
    return this.#transition('PAUSED', { pausedAt: this.#now() });
  }

  resume(): Promise<TransitionResult> {
    if (this.#snapshot.state !== 'PAUSED') return this.#invalid('resume');
    return this.#transition('ACTIVE', {
      totalPausedMs: this.#pausedTotalNow(),
      pausedAt: null,
    });
  }

  stop(): Promise<TransitionResult> {
    if (!isSessionRunning(this.#snapshot.state)) return this.#invalid('stop');
    return this.#transition('STOPPED', this.#endPatch(null));
  }

  fail(message: string, pageStatus?: PageStatus): Promise<TransitionResult> {
    if (!isSessionRunning(this.#snapshot.state)) return this.#invalid('fail');
    return this.#transition('ERROR', {
      ...this.#endPatch(message),
      pageStatus: pageStatus ?? this.#snapshot.pageStatus,
    });
  }

  /** Updates tab connectivity without changing the lifecycle state. */
  setPageStatus(pageStatus: PageStatus): Promise<TransitionResult> {
    const { state } = this.#snapshot;
    if (state !== 'ACTIVE' && state !== 'PAUSED') return this.#invalid('update page status');
    if (this.#snapshot.pageStatus === pageStatus) {
      return Promise.resolve({ ok: true, snapshot: this.#snapshot });
    }
    return this.#commit({ ...this.#snapshot, pageStatus });
  }

  async #restore(): Promise<SessionSnapshot> {
    let raw: unknown;
    try {
      raw = await this.#store.load();
    } catch (err) {
      this.#log.error('failed to load session state; starting fresh', err);
      return this.#snapshot;
    }
    if (raw === undefined || raw === null) return this.#snapshot;

    const restored = parseSnapshot(raw);
    if (!restored) {
      this.#log.warn('discarding malformed stored session state');
      await this.#commit(INITIAL_SNAPSHOT);
      return this.#snapshot;
    }
    if (restored.state === 'STARTING') {
      // The tab handshake cannot be resumed safely after a restart.
      this.#snapshot = restored;
      await this.#transition('ERROR', this.#endPatch(INTERRUPTED_START));
      return this.#snapshot;
    }
    this.#snapshot = restored;
    this.#notify();
    return this.#snapshot;
  }

  #pausedTotalNow(): number {
    const { pausedAt, totalPausedMs } = this.#snapshot;
    return pausedAt === null ? totalPausedMs : totalPausedMs + (this.#now() - pausedAt);
  }

  #endPatch(error: string | null): Partial<SessionSnapshot> {
    return {
      endedAt: this.#now(),
      totalPausedMs: this.#pausedTotalNow(),
      pausedAt: null,
      tabId: null,
      pageStatus: 'NOT_CONNECTED',
      error,
    };
  }

  #transition(to: SessionState, patch: Partial<SessionSnapshot>): Promise<TransitionResult> {
    const from = this.#snapshot.state;
    if (!canTransition(from, to)) {
      return this.#reject('INVALID_TRANSITION', `Cannot move session from ${from} to ${to}.`);
    }
    return this.#commit({ ...this.#snapshot, ...patch, state: to });
  }

  #commit(next: SessionSnapshot): Promise<TransitionResult> {
    this.#snapshot = Object.freeze({ ...next, updatedAt: this.#now() });
    const snapshot = this.#snapshot;
    this.#notify();
    // Serialize writes so storage always ends with the latest snapshot.
    this.#persistQueue = this.#persistQueue.then(() =>
      this.#store.save(snapshot).catch((err: unknown) => {
        this.#log.error('failed to persist session state', err);
      }),
    );
    return this.#persistQueue.then(() => ({ ok: true, snapshot }));
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      try {
        listener(this.#snapshot);
      } catch (err) {
        this.#log.error('session listener threw', err);
      }
    }
  }

  #invalid(action: string): Promise<TransitionResult> {
    return this.#reject(
      'INVALID_TRANSITION',
      `Cannot ${action} while the session is ${this.#snapshot.state}.`,
    );
  }

  #reject(code: SessionErrorCode, message: string): Promise<TransitionResult> {
    return Promise.resolve({ ok: false, error: { code, message } });
  }
}
