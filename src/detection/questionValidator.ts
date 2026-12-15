import { LIMITS, type InvalidReason } from './detectionTypes';
import type { QuestionKind } from './questionClassifier';
import type { NormalizedQuestion } from './questionNormalizer';

/**
 * Returns why a question is unusable, or null. Missing options are not an
 * error here: they may still arrive, and the detector applies a time limit.
 */
export function validateQuestion(
  question: NormalizedQuestion,
  kind: QuestionKind,
): InvalidReason | null {
  const { questionText, options } = question;
  if (kind === 'OTHER') return 'NOT_MULTIPLE_CHOICE';
  if (!questionText) return 'EMPTY_QUESTION';
  if (questionText.length < LIMITS.minQuestionLength) return 'QUESTION_TOO_SHORT';
  if (questionText.length > LIMITS.maxQuestionLength) return 'QUESTION_TOO_LONG';
  if (options.length > LIMITS.maxOptions) return 'TOO_MANY_OPTIONS';
  if (options.some((o) => o.optionText.length > LIMITS.maxOptionLength)) return 'OPTION_TOO_LONG';
  return null;
}
