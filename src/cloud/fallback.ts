import type { ExtractedQuestion } from '../detection/detectionTypes';
import { estimateConfidence, type Answer } from '../intelligence/answer';
import { askGroq, type CloudResult } from './groq';

/** Local answers at or above this measured confidence are shown without asking Groq. */
export const MIN_LOCAL_CONFIDENCE = 0.8;
/** Lets a question settle, so options that appear one by one cost one request. */
export const SETTLE_MS = 250;

export function isReliable(answer: Answer): boolean {
  const estimate = answer.confidence && estimateConfidence(answer.confidence);
  return answer.status === 'SUGGESTED' && estimate !== null && estimate >= MIN_LOCAL_CONFIDENCE;
}

export interface CloudState {
  readonly hasKey: boolean;
  /** By question fingerprint, so a reply can never appear under another question. */
  readonly results: Readonly<Record<string, CloudResult | 'loading'>>;
  /** Questions sent to Groq this session. */
  readonly sent: number;
  /** Times a saved Groq answer was used instead of sending again. */
  readonly reused: number;
}

const EMPTY: CloudState = { hasKey: false, results: {}, sent: 0, reused: 0 };

/**
 * Decides when Groq is asked. Holds the API key in memory only, and runs at
 * most one request at a time, for the question that is being shown.
 */
export class CloudFallback {
  #apiKey = '';
  #state = EMPTY;
  #shown: ExtractedQuestion | null = null;
  #isNeeded = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #request: { readonly hash: string; readonly controller: AbortController } | null = null;
  /** Epoch ms. Groq asked for no requests before this time. */
  #blockedUntil = 0;
  readonly #listeners = new Set<() => void>();

  readonly getState = (): CloudState => this.#state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  setKey(apiKey: string): void {
    this.#apiKey = apiKey;
    this.#blockedUntil = 0;
    this.#update({ hasKey: true });
    this.#schedule();
  }

  forgetKey(): void {
    this.#cancel();
    this.#apiKey = '';
    this.#update({ hasKey: false });
  }

  /**
   * Call with the question being shown, or null when there is none or
   * monitoring is paused. Anything still running for another question is cancelled.
   */
  show(question: ExtractedQuestion | null, isNeeded: boolean): void {
    if (question?.questionHash === this.#shown?.questionHash && isNeeded === this.#isNeeded) return;
    this.#cancel();
    this.#shown = question;
    this.#isNeeded = isNeeded;
    this.#schedule();
  }

  /** Sends the shown question now, unless it is already sent or answered. */
  async ask(): Promise<void> {
    const question = this.#shown;
    if (!question || !this.#apiKey) return;
    const hash = question.questionHash;
    const known = this.#state.results[hash];
    if (known === 'loading' || known?.ok) return;

    this.#cancel();
    const controller = new AbortController();
    this.#request = { hash, controller };
    this.#update({ sent: this.#state.sent + 1 });
    this.#setResult(hash, 'loading');
    const result = await askGroq(question, this.#apiKey, controller.signal);
    if (controller.signal.aborted) return;
    this.#request = null;
    if (!result.ok && result.blockedUntil) this.#blockedUntil = result.blockedUntil;
    if (!result.ok && result.isBadKey) this.forgetKey();
    this.#setResult(hash, result);
  }

  /** Ends the session: cancels everything and forgets all replies, but not the key. */
  clear(): void {
    this.#cancel();
    this.#shown = null;
    this.#isNeeded = false;
    this.#update({ results: {}, sent: 0, reused: 0 });
  }

  #schedule(): void {
    clearTimeout(this.#timer);
    if (!this.#shown || !this.#isNeeded || !this.#apiKey) return;
    const hash = this.#shown.questionHash;
    const known = this.#state.results[hash];
    if (known === 'loading') return;
    if (known?.ok) return this.#update({ reused: this.#state.reused + 1 });
    const blockedMs = this.#blockedUntil - Date.now();
    if (blockedMs > 0) {
      const message = 'The Groq rate limit was reached. This question will be sent when it ends.';
      this.#setResult(hash, { ok: false, message });
    } else {
      this.#setResult(hash, undefined);
    }
    this.#timer = setTimeout(() => void this.ask(), Math.max(SETTLE_MS, blockedMs));
  }

  #cancel(): void {
    clearTimeout(this.#timer);
    if (!this.#request) return;
    const { hash, controller } = this.#request;
    this.#request = null;
    controller.abort();
    this.#setResult(hash, undefined);
  }

  #setResult(hash: string, result: CloudResult | 'loading' | undefined): void {
    const others = Object.entries(this.#state.results).filter(([key]) => key !== hash);
    this.#update({ results: Object.fromEntries(result ? [...others, [hash, result]] : others) });
  }

  #update(patch: Partial<CloudState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}
