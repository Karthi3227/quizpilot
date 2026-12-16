import type { ExtractedQuestion, RawExtraction } from '../detection/detectionTypes';
import { DetectionMetrics } from '../detection/metrics';
import { QuestionDetector, type DetectorEvent } from '../detection/questionDetector';
import type { QuizAdapter } from './adapters/baseAdapter';
import { PageObserver } from './observer';

export interface DetectionRunnerOptions {
  adapter: QuizAdapter;
  emit: (event: DetectorEvent) => void;
  known?: readonly ExtractedQuestion[];
  doc?: Document;
}

/** How long options must be gone, so a brief re-render does not count as closing. */
export const CLOSE_SETTLE_MS = 500;

/** One monitoring run on one page: observer → adapter → detector. */
export class DetectionRunner {
  readonly metrics = new DetectionMetrics();
  readonly #adapter: QuizAdapter;
  readonly #doc: Document;
  readonly #detector: QuestionDetector;
  readonly #observer: PageObserver;
  #signature: string | null = null;
  #stopped = false;
  /** The open timed question. It never leaves the page before it closes. */
  #held: RawExtraction | null = null;
  #closing: ReturnType<typeof setTimeout> | undefined;

  constructor({ adapter, emit, known = [], doc = document }: DetectionRunnerOptions) {
    this.#adapter = adapter;
    this.#doc = doc;
    this.#detector = new QuestionDetector({
      source: adapter.source,
      emit,
      known,
      metrics: this.metrics,
    });
    this.#observer = new PageObserver({ root: doc, onChange: (at) => this.#scan(at) });
  }

  start(): void {
    this.#detector.start();
    this.#observer.start();
    this.#scan(performance.now());
  }

  stop(): void {
    this.#stopped = true;
    clearTimeout(this.#closing);
    this.#held = null;
    this.#observer.stop();
    this.#detector.stop();
  }

  #scan(changedAt: number): void {
    if (this.#stopped) return;
    const { metrics } = this;
    const startedAt = performance.now();
    metrics.record('mutationDetection', startedAt - changedAt);
    try {
      const container = this.#adapter.findQuestionContainer(this.#doc);
      if (this.#adapter.isTimed) return this.#scanTimed(container);
      if (!container) {
        this.#signature = null;
        this.#detector.process(null);
        return;
      }
      const questionText = this.#adapter.extractQuestionText(container);
      const questionAt = performance.now();
      const options = this.#adapter.extractOptions(container);
      const optionsAt = performance.now();
      const raw = { questionText, options, hasTextInput: this.#adapter.hasTextInput(container) };
      const signature = this.#adapter.getQuestionSignature(raw);
      if (signature === this.#signature) {
        metrics.duplicates++;
        return;
      }
      this.#signature = signature;
      metrics.record('questionExtraction', questionAt - startedAt);
      metrics.record('optionExtraction', optionsAt - questionAt);
      this.#detector.process(raw, changedAt);
    } catch {
      this.#signature = null;
      this.#detector.fail();
    }
  }

  /** Keeps a closed question reported until the next one opens. */
  #scanTimed(container: Element | null): void {
    const options = container ? this.#adapter.extractOptions(container) : [];
    if (!container || options.length === 0) {
      if (this.#held) this.#closing ??= setTimeout(() => this.#release(), CLOSE_SETTLE_MS);
      return;
    }
    clearTimeout(this.#closing);
    this.#closing = undefined;
    const questionText = this.#adapter.extractQuestionText(container);
    const held = this.#held;
    // Options may leave one by one while closing: keep the complete set.
    if (held?.questionText === questionText && held.options.length > options.length) return;
    this.#held = { questionText, options, hasTextInput: this.#adapter.hasTextInput(container) };
    this.#detector.hold();
  }

  #release(): void {
    const raw = this.#held;
    this.#closing = undefined;
    this.#held = null;
    if (raw && !this.#stopped) this.#detector.process(raw);
  }
}
