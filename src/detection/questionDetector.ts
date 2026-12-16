import {
  canDetectionTransition,
  type DetectionState,
  type ExtractedQuestion,
  type InvalidReason,
  type QuestionSource,
  type RawExtraction,
} from './detectionTypes';
import { DuplicateDetector, fingerprint } from './duplicateDetector';
import { DetectionMetrics } from './metrics';
import { classifyQuestion } from './questionClassifier';
import { normalizeQuestion, type NormalizedQuestion } from './questionNormalizer';
import { validateQuestion } from './questionValidator';

export type DetectorEvent =
  | {
      readonly type: 'QUESTION_DETECTED' | 'QUESTION_READY' | 'QUESTION_UPDATED';
      readonly question: ExtractedQuestion;
    }
  | { readonly type: 'QUESTION_INVALID'; readonly reason: InvalidReason }
  | { readonly type: 'DETECTION_ERROR' }
  | {
      readonly type: 'DETECTION_STATUS_CHANGED';
      readonly state: 'OBSERVING' | 'QUESTION_OPEN';
    };

export interface QuestionDetectorOptions {
  source: QuestionSource;
  emit: (event: DetectorEvent) => void;
  /** Questions already seen this session, newest first, so ids stay stable. */
  known?: readonly ExtractedQuestion[];
  metrics?: DetectionMetrics;
  /** How long content must stay invalid before it is reported. */
  invalidSettleMs?: number;
  /** How long to wait for options before reporting them missing. */
  optionsTimeoutMs?: number;
  now?: () => number;
  perf?: () => number;
  createId?: () => string;
}

/**
 * Turns a stream of raw extractions into question events. It knows nothing
 * about the DOM. An event is emitted only when something meaningful changed.
 */
export class QuestionDetector {
  readonly #options: Required<Omit<QuestionDetectorOptions, 'known'>>;
  readonly #duplicates: DuplicateDetector;
  #state: DetectionState = 'IDLE';
  #timer: ReturnType<typeof setTimeout> | undefined;
  #pending: InvalidReason | null = null;
  #questionId: string | null = null;
  #hash: string | null = null;
  #reason: InvalidReason | null = null;

  constructor(options: QuestionDetectorOptions) {
    this.#options = {
      metrics: new DetectionMetrics(),
      invalidSettleMs: 300,
      optionsTimeoutMs: 10_000,
      now: () => Date.now(),
      perf: () => performance.now(),
      createId: () => crypto.randomUUID(),
      ...options,
    };
    this.#duplicates = new DuplicateDetector(options.known);
  }

  get state(): DetectionState {
    return this.#state;
  }

  start(): void {
    if (!this.#to('OBSERVING')) return;
    this.#options.emit({ type: 'DETECTION_STATUS_CHANGED', state: 'OBSERVING' });
  }

  stop(): void {
    this.#cancelTimer();
    this.#to('STOPPED');
  }

  /** The page could not be read. Detection continues and can recover. */
  fail(): void {
    this.#cancelTimer();
    if (this.#state === 'ERROR' || !this.#to('ERROR')) return;
    this.#forget();
    this.#options.metrics.failed++;
    this.#options.emit({ type: 'DETECTION_ERROR' });
  }

  /** A timed question is open. Reports only that, not the question. */
  hold(): void {
    this.#cancelTimer();
    if (this.#state === 'QUESTION_OPEN' || !this.#to('QUESTION_OPEN')) return;
    this.#forget();
    this.#options.emit({ type: 'DETECTION_STATUS_CHANGED', state: 'QUESTION_OPEN' });
  }

  /** @param changedAt perf() time of the page change that led to this extraction. */
  process(raw: RawExtraction | null, changedAt: number = this.#options.perf()): void {
    if (this.#state === 'IDLE' || this.#state === 'STOPPED') return;
    const { metrics, perf } = this.#options;

    const startedAt = perf();
    const question = raw && normalizeQuestion(raw);
    const kind = question ? classifyQuestion(question) : 'NONE';
    const reason = question && kind !== 'NONE' ? validateQuestion(question, kind) : null;
    if (question) metrics.record('normalization', perf() - startedAt);

    if (!question || kind === 'NONE') this.#observe();
    else if (reason) this.#invalidAfter(this.#options.invalidSettleMs, reason);
    else this.#present(question, kind === 'MCQ', changedAt);
  }

  #observe(): void {
    this.#cancelTimer();
    if (this.#state === 'OBSERVING' || !this.#to('OBSERVING')) return;
    this.#forget();
    this.#options.emit({ type: 'DETECTION_STATUS_CHANGED', state: 'OBSERVING' });
  }

  #present(question: NormalizedQuestion, complete: boolean, changedAt: number): void {
    const { metrics, now, perf } = this.#options;
    const texts = question.options.map((o) => o.optionText);
    const hash = fingerprint(question.questionText, texts);
    if (hash === this.#hash) {
      // Same content again, perhaps after a brief invalid render: not a change.
      if (this.#pending !== 'OPTIONS_MISSING') {
        this.#cancelTimer();
        if (this.#state === 'WAITING_FOR_OPTIONS') this.#awaitOptions();
      }
      metrics.duplicates++;
      return;
    }
    this.#cancelTimer();

    // One lone option is not a usable set, so it does not count as identity.
    const record = this.#duplicates.resolve(question.questionText, complete ? texts : [], () => ({
      questionId: this.#options.createId(),
      detectedAt: now(),
    }));
    const sameQuestion = record.questionId === this.#questionId;
    const wasReady = this.#state === 'QUESTION_READY' || this.#state === 'QUESTION_UPDATED';
    if (!sameQuestion) this.#to('QUESTION_DETECTED');

    const status: DetectionState = !complete
      ? 'WAITING_FOR_OPTIONS'
      : sameQuestion && wasReady
        ? 'QUESTION_UPDATED'
        : 'QUESTION_READY';
    const alreadyWaiting = sameQuestion && this.#state === status && !complete;
    if (!alreadyWaiting && !this.#to(status)) return;

    this.#questionId = record.questionId;
    this.#hash = hash;
    this.#reason = null;
    const latency = Math.max(0, perf() - changedAt);
    if (complete) {
      metrics.successful++;
      metrics.record('endToEnd', latency);
    }
    this.#options.emit({
      type: status === 'WAITING_FOR_OPTIONS' ? 'QUESTION_DETECTED' : status,
      question: {
        questionId: record.questionId,
        questionText: question.questionText,
        options: question.options,
        optionCount: question.options.length,
        detectedAt: record.detectedAt,
        extractedAt: now(),
        detectionStatus: status,
        source: this.#options.source,
        extractionLatencyMs: Math.round(latency * 10) / 10,
        questionHash: hash,
      },
    });
    if (!complete) this.#awaitOptions();
  }

  #awaitOptions(): void {
    this.#invalidAfter(this.#options.optionsTimeoutMs, 'OPTIONS_MISSING');
  }

  /** Reports a problem only if it lasts, since pages often render in steps. */
  #invalidAfter(delayMs: number, reason: InvalidReason): void {
    if (this.#pending === reason) return;
    this.#cancelTimer();
    if (this.#state === 'QUESTION_INVALID' && this.#reason === reason) return;
    this.#pending = reason;
    this.#timer = setTimeout(() => {
      this.#pending = null;
      if (!this.#to('QUESTION_INVALID')) return;
      // Missing options: the content is known and unchanged, so keep its hash.
      if (reason !== 'OPTIONS_MISSING') this.#hash = null;
      this.#reason = reason;
      this.#options.metrics.failed++;
      this.#options.emit({ type: 'QUESTION_INVALID', reason });
    }, delayMs);
  }

  #cancelTimer(): void {
    clearTimeout(this.#timer);
    this.#pending = null;
  }

  #forget(): void {
    this.#questionId = null;
    this.#hash = null;
    this.#reason = null;
  }

  #to(next: DetectionState): boolean {
    if (!canDetectionTransition(this.#state, next)) return false;
    this.#state = next;
    return true;
  }
}
