import type { ExtractedQuestion } from '../../src/detection/detectionTypes';
import { fingerprint } from '../../src/detection/duplicateDetector';
import { optionLabel } from '../../src/detection/questionNormalizer';

export function makeQuestion(
  patch: Partial<ExtractedQuestion> = {},
  options: readonly string[] = ['Learning from data', 'A database'],
): ExtractedQuestion {
  const questionText = patch.questionText ?? 'What is ML?';
  return {
    questionId: 'q1',
    questionText,
    options: options.map((optionText, optionOrder) => ({
      optionId: optionLabel(optionOrder),
      optionText,
      optionOrder,
    })),
    optionCount: options.length,
    detectedAt: 1000,
    extractedAt: 1010,
    detectionStatus: 'QUESTION_READY',
    source: 'simulator',
    extractionLatencyMs: 12.3,
    questionHash: fingerprint(questionText, options),
    ...patch,
  };
}
