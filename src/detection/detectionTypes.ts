/** Detection domain types, limits and validators. No DOM or Chrome APIs here. */

export const DETECTION_STATES = [
  'IDLE',
  'OBSERVING',
  /** A timed question is open. Its content stays in the page until it closes. */
  'QUESTION_OPEN',
  'QUESTION_DETECTED',
  'WAITING_FOR_OPTIONS',
  'QUESTION_READY',
  'QUESTION_UPDATED',
  'QUESTION_INVALID',
  'STOPPED',
  'ERROR',
] as const;
export type DetectionState = (typeof DETECTION_STATES)[number];

/** Only adapters that have been tested against their real page belong here. */
export const QUESTION_SOURCES = ['simulator', 'mentimeter'] as const;
export type QuestionSource = (typeof QUESTION_SOURCES)[number];

export const INVALID_REASONS = [
  'EMPTY_QUESTION',
  'QUESTION_TOO_SHORT',
  'QUESTION_TOO_LONG',
  'OPTIONS_MISSING',
  'TOO_MANY_OPTIONS',
  'OPTION_TOO_LONG',
  'NOT_MULTIPLE_CHOICE',
] as const;
export type InvalidReason = (typeof INVALID_REASONS)[number];

export const LIMITS = {
  minQuestionLength: 3,
  maxQuestionLength: 2000,
  minOptions: 2,
  maxOptions: 20,
  maxOptionLength: 500,
  maxHistory: 20,
} as const;

export interface QuestionOption {
  readonly optionId: string;
  readonly optionText: string;
  readonly optionOrder: number;
}

export interface ExtractedQuestion {
  readonly questionId: string;
  readonly questionText: string;
  readonly options: readonly QuestionOption[];
  readonly optionCount: number;
  /** Epoch ms when the question text was first seen. */
  readonly detectedAt: number;
  /** Epoch ms when this version was extracted. */
  readonly extractedAt: number;
  readonly detectionStatus: DetectionState;
  readonly source: QuestionSource;
  /** Page change observed → this version extracted, including batching. */
  readonly extractionLatencyMs: number;
  /** Fingerprint of the question text and its ordered options. */
  readonly questionHash: string;
}

/** Unprocessed text read from the page by an adapter. */
export interface RawExtraction {
  readonly questionText: string;
  readonly options: readonly string[];
  /** The question asks for typed text, so it is not multiple choice. */
  readonly hasTextInput: boolean;
}

/** The complete detection lifecycle. Anything not listed is rejected. */
export const DETECTION_TRANSITIONS: Readonly<Record<DetectionState, readonly DetectionState[]>> = {
  IDLE: ['OBSERVING', 'STOPPED', 'ERROR'],
  OBSERVING: ['QUESTION_OPEN', 'QUESTION_DETECTED', 'QUESTION_INVALID', 'STOPPED', 'ERROR'],
  QUESTION_OPEN: ['OBSERVING', 'QUESTION_DETECTED', 'QUESTION_INVALID', 'STOPPED', 'ERROR'],
  QUESTION_DETECTED: ['WAITING_FOR_OPTIONS', 'QUESTION_READY', 'STOPPED', 'ERROR'],
  WAITING_FOR_OPTIONS: [
    'OBSERVING',
    'QUESTION_OPEN',
    'QUESTION_DETECTED',
    'QUESTION_READY',
    'QUESTION_INVALID',
    'STOPPED',
    'ERROR',
  ],
  QUESTION_READY: [
    'OBSERVING',
    'QUESTION_OPEN',
    'QUESTION_DETECTED',
    'WAITING_FOR_OPTIONS',
    'QUESTION_UPDATED',
    'QUESTION_INVALID',
    'STOPPED',
    'ERROR',
  ],
  QUESTION_UPDATED: [
    'OBSERVING',
    'QUESTION_OPEN',
    'QUESTION_DETECTED',
    'WAITING_FOR_OPTIONS',
    'QUESTION_UPDATED',
    'QUESTION_INVALID',
    'STOPPED',
    'ERROR',
  ],
  QUESTION_INVALID: [
    'OBSERVING',
    'QUESTION_OPEN',
    'QUESTION_DETECTED',
    'WAITING_FOR_OPTIONS',
    'QUESTION_READY',
    'QUESTION_INVALID',
    'STOPPED',
    'ERROR',
  ],
  STOPPED: ['OBSERVING'],
  ERROR: ['OBSERVING', 'QUESTION_OPEN', 'QUESTION_DETECTED', 'QUESTION_INVALID', 'STOPPED'],
};

export function canDetectionTransition(from: DetectionState, to: DetectionState): boolean {
  return DETECTION_TRANSITIONS[from].includes(to);
}

// ---- validation of untrusted data (messages, storage) -------------------------

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max;

export const isDetectionState = (v: unknown): v is DetectionState =>
  DETECTION_STATES.includes(v as DetectionState);
export const isQuestionSource = (v: unknown): v is QuestionSource =>
  QUESTION_SOURCES.includes(v as QuestionSource);
export const isInvalidReason = (v: unknown): v is InvalidReason =>
  INVALID_REASONS.includes(v as InvalidReason);

function parseOption(value: unknown, order: number): QuestionOption | null {
  if (!isRecord(value) || value.optionOrder !== order) return null;
  if (!isText(value.optionId, 4) || !isText(value.optionText, LIMITS.maxOptionLength)) return null;
  return { optionId: value.optionId, optionText: value.optionText, optionOrder: order };
}

/** Returns a clean copy with only known fields, or null if anything is off. */
export function parseQuestion(value: unknown): ExtractedQuestion | null {
  if (!isRecord(value) || !Array.isArray(value.options)) return null;
  if (value.options.length > LIMITS.maxOptions || value.optionCount !== value.options.length) {
    return null;
  }
  if (!isText(value.questionId, 64) || !isText(value.questionHash, 64)) return null;
  if (!isText(value.questionText, LIMITS.maxQuestionLength)) return null;
  if (!isDetectionState(value.detectionStatus) || !isQuestionSource(value.source)) return null;
  if (!isTime(value.detectedAt) || !isTime(value.extractedAt)) return null;
  if (!isTime(value.extractionLatencyMs)) return null;
  const options: QuestionOption[] = [];
  for (const [order, raw] of value.options.entries()) {
    const option = parseOption(raw, order);
    if (!option) return null;
    options.push(option);
  }
  return {
    questionId: value.questionId,
    questionText: value.questionText,
    options,
    optionCount: options.length,
    detectedAt: value.detectedAt,
    extractedAt: value.extractedAt,
    detectionStatus: value.detectionStatus,
    source: value.source,
    extractionLatencyMs: value.extractionLatencyMs,
    questionHash: value.questionHash,
  };
}
