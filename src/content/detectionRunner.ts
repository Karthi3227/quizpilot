import type { ExtractedQuestion } from '../detection/detectionTypes';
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

/** One monitoring run on one page: observer → adapter → detector. */
export class DetectionRunner {
  readonly metrics = new DetectionMetrics();
  readonly #adapter: QuizAdapter;
  readonly #doc: Document;
  readonly #detector: QuestionDetector;
  readonly #observer: PageObserver;
  #signature: string | null = null;
  #stopped = false;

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
}
