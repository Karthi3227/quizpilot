import {
  isDetectionState,
  isInvalidReason,
  isQuestionSource,
  LIMITS,
  parseQuestion,
  type DetectionState,
  type ExtractedQuestion,
  type InvalidReason,
  type QuestionSource,
} from '../detection/detectionTypes';
import type { DetectorEvent } from '../detection/questionDetector';

/** What the side panel shows. Kept in session storage, cleared on stop. */
export interface DetectionSnapshot {
  readonly state: DetectionState;
  /** null until the page has been checked. */
  readonly supported: boolean | null;
  readonly source: QuestionSource | null;
  readonly reason: InvalidReason | null;
  readonly current: ExtractedQuestion | null;
  /** Complete questions, newest first, including the current one. */
  readonly history: readonly ExtractedQuestion[];
  /** Increases with every change, so views can ignore stale copies. */
  readonly revision: number;
}

/** Detector events, plus the result of checking whether a page is supported. */
export type PageDetectionEvent =
  | Exclude<DetectorEvent, { type: 'DETECTION_STATUS_CHANGED' }>
  | {
      readonly type: 'DETECTION_STATUS_CHANGED';
      readonly state: 'IDLE' | 'OBSERVING';
      /** null means no adapter supports this page. */
      readonly source: QuestionSource | null;
    };

export const INITIAL_DETECTION: DetectionSnapshot = Object.freeze({
  state: 'IDLE',
  supported: null,
  source: null,
  reason: null,
  current: null,
  history: [],
  revision: 0,
});

export function parseDetectionSnapshot(value: unknown): DetectionSnapshot | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (!isDetectionState(v.state) || !Number.isInteger(v.revision)) return null;
  if (v.supported !== null && typeof v.supported !== 'boolean') return null;
  if (v.source !== null && !isQuestionSource(v.source)) return null;
  if (v.reason !== null && !isInvalidReason(v.reason)) return null;
  const current = v.current === null ? null : parseQuestion(v.current);
  if (v.current !== null && !current) return null;
  if (!Array.isArray(v.history) || v.history.length > LIMITS.maxHistory) return null;
  const history = v.history.map(parseQuestion).filter((q) => q !== null);
  if (history.length !== v.history.length) return null;
  return {
    state: v.state,
    supported: v.supported,
    source: v.source,
    reason: v.reason,
    current,
    history,
    revision: v.revision as number,
  };
}

export interface DetectionStore {
  load(): Promise<unknown>;
  save(snapshot: DetectionSnapshot): Promise<void>;
}

/** Holds the current question and a short history for one session. */
export class DetectionSession {
  readonly #store: DetectionStore;
  readonly #listeners = new Set<(snapshot: DetectionSnapshot) => void>();
  readonly #onSaveError: (err: unknown) => void;
  #snapshot = INITIAL_DETECTION;
  #saving: Promise<void> = Promise.resolve();

  constructor(store: DetectionStore, onSaveError: (err: unknown) => void = () => undefined) {
    this.#store = store;
    this.#onSaveError = onSaveError;
  }

  get snapshot(): DetectionSnapshot {
    return this.#snapshot;
  }

  /** Everything seen this session, for keeping question ids stable. */
  get known(): ExtractedQuestion[] {
    const { current, history } = this.#snapshot;
    const isNew = current && !history.some((q) => q.questionId === current.questionId);
    return (isNew ? [current, ...history] : [...history]).slice(0, LIMITS.maxHistory);
  }

  async init(): Promise<void> {
    this.#snapshot = parseDetectionSnapshot(await this.#store.load()) ?? INITIAL_DETECTION;
  }

  subscribe(listener: (snapshot: DetectionSnapshot) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  apply(event: PageDetectionEvent): Promise<void> {
    switch (event.type) {
      case 'DETECTION_STATUS_CHANGED':
        return this.#commit({
          state: event.state,
          supported: event.source !== null,
          source: event.source,
          current: null,
        });
      case 'QUESTION_INVALID':
        return this.#commit({ state: 'QUESTION_INVALID', reason: event.reason, current: null });
      case 'DETECTION_ERROR':
        return this.#commit({ state: 'ERROR', current: null });
      default: {
        const { question } = event;
        const others = this.#snapshot.history.filter((q) => q.questionId !== question.questionId);
        return this.#commit({
          state: question.detectionStatus,
          current: question,
          // Incomplete questions are not history yet.
          ...(event.type !== 'QUESTION_DETECTED' && {
            history: [question, ...others].slice(0, LIMITS.maxHistory),
          }),
        });
      }
    }
  }

  clearCurrent(): Promise<void> {
    const { current, history } = this.#snapshot;
    if (!current) return Promise.resolve();
    return this.#commit({
      state: 'OBSERVING',
      current: null,
      history: history.filter((q) => q.questionId !== current.questionId),
    });
  }

  clearHistory(): Promise<void> {
    const { current, history } = this.#snapshot;
    return this.#commit({ history: history.filter((q) => q.questionId === current?.questionId) });
  }

  /** Forgets all question content. */
  reset(): Promise<void> {
    return this.#commit({ ...INITIAL_DETECTION });
  }

  #commit(patch: Partial<DetectionSnapshot>): Promise<void> {
    const revision = this.#snapshot.revision + 1;
    const snapshot = Object.freeze({ ...this.#snapshot, reason: null, ...patch, revision });
    this.#snapshot = snapshot;
    for (const listener of this.#listeners) listener(snapshot);
    this.#saving = this.#saving.then(() =>
      this.#store.save(snapshot).catch((err: unknown) => this.#onSaveError(err)),
    );
    return this.#saving;
  }
}
