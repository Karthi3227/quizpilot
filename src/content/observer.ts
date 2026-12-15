export interface PageObserverOptions {
  root: Node;
  /** @param changedAt performance.now() of the first change in the batch. */
  onChange: (changedAt: number) => void;
  /** Quiet time that ends a batch. */
  debounceMs?: number;
  /** Upper bound, so a constantly changing page cannot postpone a batch. */
  maxWaitMs?: number;
}

/** Attributes that can show or hide content. */
const WATCHED_ATTRIBUTES = ['class', 'style', 'hidden', 'open'];
/** Content that fades in becomes visible without a further DOM change. */
const VISUAL_EVENTS = ['transitionend', 'animationend'] as const;

/** Batches DOM changes. It only reads the page, so it cannot trigger itself. */
export class PageObserver {
  readonly #options: Required<PageObserverOptions>;
  readonly #observer: MutationObserver;
  #running = false;
  #firstChangeAt: number | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: PageObserverOptions) {
    this.#options = { debounceMs: 25, maxWaitMs: 100, ...options };
    this.#observer = new MutationObserver(this.#schedule);
  }

  start(): void {
    if (this.#running) return;
    this.#running = true;
    const { root } = this.#options;
    this.#observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: WATCHED_ATTRIBUTES,
    });
    for (const name of VISUAL_EVENTS) root.addEventListener(name, this.#schedule, true);
  }

  stop(): void {
    this.#running = false;
    this.#observer.disconnect();
    for (const name of VISUAL_EVENTS) {
      this.#options.root.removeEventListener(name, this.#schedule, true);
    }
    clearTimeout(this.#timer);
    this.#firstChangeAt = null;
  }

  readonly #schedule = (): void => {
    const now = performance.now();
    this.#firstChangeAt ??= now;
    const { debounceMs, maxWaitMs } = this.#options;
    const remaining = this.#firstChangeAt + maxWaitMs - now;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(this.#flush, Math.max(0, Math.min(debounceMs, remaining)));
  };

  readonly #flush = (): void => {
    const changedAt = this.#firstChangeAt ?? performance.now();
    this.#firstChangeAt = null;
    this.#options.onChange(changedAt);
  };
}
