/** The common answer format. Kept free of knowledge data: every page loads it. */

export const ANSWER_METHODS = ['NUMERICAL', 'RULE', 'KNOWLEDGE', 'CLOUD'] as const;
export type AnswerMethod = (typeof ANSWER_METHODS)[number];

/**
 * SUGGESTED: one option is supported. UNCERTAIN: there is evidence, but not
 * enough to choose. UNRESOLVED: nothing relevant was found.
 */
export const ANSWER_STATUSES = ['SUGGESTED', 'UNCERTAIN', 'UNRESOLVED', 'ERROR'] as const;
export type AnswerStatus = (typeof ANSWER_STATUSES)[number];

export interface Confidence {
  /** How often this kind of result was right on the tuning questions. */
  readonly correct: number;
  readonly total: number;
}

/** Fewer results than this say too little about reliability. */
const MIN_SAMPLES = 5;

/**
 * Estimated chance of being right, or null without enough results. Adding one
 * right and one wrong result keeps a short perfect record from counting as 100%.
 */
export const estimateConfidence = ({ correct, total }: Confidence): number | null =>
  total < MIN_SAMPLES ? null : (correct + 1) / (total + 2);

export interface Evidence {
  readonly title: string;
  readonly text: string;
  readonly source: string;
}

export interface Answer {
  readonly questionId: string;
  readonly questionHash: string;
  readonly status: AnswerStatus;
  readonly suggestedOptionId: string | null;
  readonly suggestedAnswer: string | null;
  readonly explanation: string;
  /** null when there is no measured basis, as for cloud answers. */
  readonly confidence: Confidence | null;
  readonly reasoningMethod: AnswerMethod | null;
  readonly evidence: readonly Evidence[];
  readonly processingLatencyMs: number;
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function parseConfidence(v: unknown): Confidence | null {
  if (typeof v !== 'object' || v === null) return null;
  const { correct, total } = v as Record<string, unknown>;
  return isCount(correct) && isCount(total) && correct <= total ? { correct, total } : null;
}

/** Returns a clean copy of an answer from a message or storage, or null. */
export function parseAnswer(value: unknown): Answer | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (!isText(v.questionId, 64) || !isText(v.questionHash, 64)) return null;
  if (!ANSWER_STATUSES.includes(v.status as AnswerStatus)) return null;
  if (v.reasoningMethod !== null && !ANSWER_METHODS.includes(v.reasoningMethod as AnswerMethod)) {
    return null;
  }
  const suggested = v.status === 'SUGGESTED';
  const suggestedOptionId = isText(v.suggestedOptionId, 4) ? v.suggestedOptionId : null;
  const suggestedAnswer = isText(v.suggestedAnswer, 500) ? v.suggestedAnswer : null;
  // An option appears exactly when something is being suggested.
  if (suggested !== (suggestedOptionId !== null) || suggested !== (suggestedAnswer !== null)) {
    return null;
  }
  if (!isText(v.explanation, 2000) || !Array.isArray(v.evidence) || v.evidence.length > 5) {
    return null;
  }
  const evidence: Evidence[] = [];
  for (const item of v.evidence as unknown[]) {
    const { title, text, source } = (item ?? {}) as Record<string, unknown>;
    if (!isText(title, 200) || !isText(text, 2000) || !isText(source, 300)) return null;
    evidence.push({ title, text, source });
  }
  const confidence = parseConfidence(v.confidence);
  if (v.confidence !== null && !confidence) return null;
  const ms = v.processingLatencyMs;
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return null;
  return {
    questionId: v.questionId,
    questionHash: v.questionHash,
    status: v.status as AnswerStatus,
    suggestedOptionId,
    suggestedAnswer,
    explanation: v.explanation,
    confidence,
    reasoningMethod: v.reasoningMethod as AnswerMethod | null,
    evidence,
    processingLatencyMs: ms,
  };
}
