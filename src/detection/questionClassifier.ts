import { LIMITS } from './detectionTypes';
import type { NormalizedQuestion } from './questionNormalizer';

/**
 * NONE: nothing there. INCOMPLETE: a question whose options have not (all)
 * arrived. MCQ: question with enough options. OTHER: not multiple choice.
 */
export type QuestionKind = 'NONE' | 'INCOMPLETE' | 'MCQ' | 'OTHER';

export function classifyQuestion(question: NormalizedQuestion): QuestionKind {
  const { options, questionText } = question;
  if (options.length >= LIMITS.minOptions) return 'MCQ';
  if (question.hasTextInput) return 'OTHER';
  if (!questionText && options.length === 0) return 'NONE';
  return 'INCOMPLETE';
}
