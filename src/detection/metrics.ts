export const METRIC_NAMES = [
  'mutationDetection',
  'questionExtraction',
  'optionExtraction',
  'normalization',
  'endToEnd',
] as const;
export type MetricName = (typeof METRIC_NAMES)[number];

export interface LatencySummary {
  readonly count: number;
  readonly min: number;
  readonly median: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
}

export interface MetricsSummary {
  readonly latency: Readonly<Record<MetricName, LatencySummary | null>>;
  readonly successful: number;
  readonly failed: number;
  readonly duplicates: number;
}

const MAX_SAMPLES = 2000;

/** Nearest-rank percentiles: every reported value is a real measurement. */
export function summarize(samples: readonly number[]): LatencySummary | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? 0;
  return {
    count: sorted.length,
    min: at(0),
    median: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: at(1),
  };
}

/** In-memory counters for one monitoring run. Holds numbers only, no content. */
export class DetectionMetrics {
  readonly #samples = new Map<MetricName, number[]>();
  successful = 0;
  failed = 0;
  duplicates = 0;

  record(name: MetricName, ms: number): void {
    const list = this.#samples.get(name) ?? [];
    list.push(Math.max(0, ms));
    if (list.length > MAX_SAMPLES) list.shift();
    this.#samples.set(name, list);
  }

  summary(): MetricsSummary {
    const of = (name: MetricName) => summarize(this.#samples.get(name) ?? []);
    return {
      latency: {
        mutationDetection: of('mutationDetection'),
        questionExtraction: of('questionExtraction'),
        optionExtraction: of('optionExtraction'),
        normalization: of('normalization'),
        endToEnd: of('endToEnd'),
      },
      successful: this.successful,
      failed: this.failed,
      duplicates: this.duplicates,
    };
  }
}
