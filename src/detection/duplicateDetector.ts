import { LIMITS, type ExtractedQuestion } from './detectionTypes';

/** 53-bit non-cryptographic hash (cyrb53), as 14 hex digits. Not for security. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Layout-independent fingerprint. Case matters (w and W differ in formulas). */
export function fingerprint(questionText: string, options: readonly string[]): string {
  return hashText(JSON.stringify([flat(questionText), options.map(flat)]));
}

export interface QuestionRecord {
  readonly questionId: string;
  readonly textKey: string;
  readonly detectedAt: number;
  /** Last non-empty option list seen for this question. */
  options: readonly string[];
}

/** At least half of the smaller list is shared, or one side has no options yet. */
function related(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return true;
  const known = new Set(a);
  const shared = b.filter((o) => known.has(o)).length;
  return shared * 2 >= Math.min(a.length, b.length);
}

/**
 * Decides whether extracted content is a question already seen. Options that
 * arrive late or get edited keep the question's id. The same wording with
 * unrelated options ("Which is true?") is a different question.
 */
export class DuplicateDetector {
  /** Most recent first. */
  #records: QuestionRecord[];

  constructor(known: readonly ExtractedQuestion[] = []) {
    this.#records = known.map((q) => ({
      questionId: q.questionId,
      textKey: flat(q.questionText),
      detectedAt: q.detectedAt,
      options: q.options.map((o) => o.optionText),
    }));
  }

  resolve(
    questionText: string,
    options: readonly string[],
    create: () => { questionId: string; detectedAt: number },
  ): QuestionRecord {
    const textKey = flat(questionText);
    const record = this.#records.find(
      (r) => r.textKey === textKey && related(r.options, options),
    ) ?? { ...create(), textKey, options: [] };
    if (options.length > 0) record.options = [...options];
    this.#records = [record, ...this.#records.filter((r) => r !== record)].slice(
      0,
      LIMITS.maxHistory,
    );
    return record;
  }
}
