import type { ExtractedQuestion } from '../detection/detectionTypes';
import type { Answer, AnswerMethod, AnswerStatus, Evidence } from './answer';
import { calibrationFor, type Strength } from './calibration';
import type { Concept } from './knowledge';
import { KnowledgeIndex } from './retrieval';
import { checkCategory, expandAbbreviation, isCombined, isNegated } from './rules';
import { solveNumerically } from './solvers';

export interface Reasoned {
  readonly status: AnswerStatus;
  readonly index: number | null;
  readonly explanation: string;
  readonly method: AnswerMethod | null;
  readonly strength: Strength | null;
  readonly evidence: readonly Evidence[];
}

/** Chosen on the tuning questions only. */
export const THRESHOLDS = {
  /** Smallest support worth suggesting. */
  minScore: 0.3,
  /** How far the best option must lead, relative to its own score. */
  minLead: 0.25,
  strongScore: 0.5,
  strongLead: 0.5,
  /** Wordy questions score low; accept that if nothing else comes close. */
  wordyScore: 0.15,
  wordyLead: 0.6,
} as const;

const toEvidence = (concepts: readonly Concept[]): Evidence[] =>
  [...new Set(concepts)]
    .slice(0, 3)
    .map((c) => ({ title: c.term, text: c.description, source: c.source }));

const unresolved = (explanation: string): Reasoned => ({
  status: 'UNRESOLVED',
  index: null,
  explanation,
  method: null,
  strength: null,
  evidence: [],
});

const uncertain = (
  explanation: string,
  concepts: readonly Concept[],
  method: AnswerMethod,
): Reasoned => ({
  status: 'UNCERTAIN',
  index: null,
  explanation,
  method,
  strength: null,
  evidence: toEvidence(concepts),
});

let shared: KnowledgeIndex | null = null;
/** Built on first use: it takes a few milliseconds. */
const knowledge = (): KnowledgeIndex => (shared ??= new KnowledgeIndex());

interface Scored {
  readonly i: number;
  readonly score: number;
  readonly concept: Concept | null;
}

function searchKnowledge(question: string, options: readonly string[]): Reasoned {
  const index = knowledge();
  const named = options.map((option) => (isCombined(option) ? null : index.find(option)));
  const namedCount = named.filter(Boolean).length;
  const subjects = index.mentioned(question).filter((c) => !named.includes(c));
  const isDescribed = namedCount * 2 >= options.length;

  // Options name concepts: which one fits the question?
  const byFit = named.map((concept, i): Scored => ({
    i,
    concept,
    score: concept ? index.fits(concept, question) : 0,
  }));
  // The question names a concept: which option says something true of it?
  const about =
    subjects.length > 0 ? subjects.slice(0, 2) : index.search(question, 1).map((r) => r.concept);
  const bySupport = options.map((option, i): Scored => {
    if (isCombined(option)) return { i, concept: null, score: 0 };
    return about
      .map((concept, rank) => ({
        i,
        concept,
        score: index.supports(concept, option, question) * (rank === 0 ? 1 : 0.7),
      }))
      .reduce((a, b) => (b.score > a.score ? b : a), {
        i,
        concept: about[0] ?? null,
        score: 0,
      } as Scored);
  });

  const lead = (list: readonly Scored[]) => {
    const [best, second] = [...list].sort((a, b) => b.score - a.score);
    return {
      best,
      lead: best && best.score > 0 ? (best.score - (second?.score ?? 0)) / best.score : 0,
    };
  };
  const strengthOf = (score: number, gap: number): Strength | null => {
    if (
      score >= THRESHOLDS.wordyScore &&
      score < THRESHOLDS.minScore &&
      gap >= THRESHOLDS.wordyLead
    ) {
      return 'fair';
    }
    if (score < THRESHOLDS.minScore || gap < THRESHOLDS.minLead) return null;
    return score >= THRESHOLDS.strongScore && gap >= THRESHOLDS.strongLead ? 'strong' : 'fair';
  };

  // With few recognised options, one must also be the best match of all concepts.
  const [top] = index.search(question, 1);
  const isTop = !isDescribed && named.some((concept) => concept && concept === top?.concept);
  const ways = isDescribed ? [byFit, bySupport] : isTop ? [bySupport, byFit] : [bySupport];
  let hasEvidence = false;
  for (const way of ways) {
    const { best, lead: gap } = lead(way);
    if (!best?.concept) continue;
    if (best.score >= THRESHOLDS.minScore) hasEvidence = true;
    const strength = strengthOf(best.score, gap);
    if (!strength) continue;
    return {
      status: 'SUGGESTED',
      index: best.i,
      explanation: `${best.concept.term}: ${best.concept.description}`,
      method: 'KNOWLEDGE',
      strength,
      evidence: toEvidence([best.concept]),
    };
  }
  if (!hasEvidence) return unresolved('Nothing in the local knowledge base clearly answers this.');
  const best = lead(ways[0] ?? []).best?.concept;
  return uncertain(
    'The local knowledge base has related information, but it does not clearly favour one option.',
    best ? [best] : [],
    'KNOWLEDGE',
  );
}

/** Picks a method and reasons about one question. Runs locally and has no side effects. */
export function reason(question: string, options: readonly string[]): Reasoned {
  const numerical = solveNumerically(question, options);
  if (numerical?.kind === 'answer') {
    return {
      status: 'SUGGESTED',
      index: numerical.index,
      explanation: numerical.solution.explanation,
      method: 'NUMERICAL',
      strength: 'exact',
      evidence: [],
    };
  }
  if (numerical) {
    return uncertain(
      `${numerical.solution.explanation} No single option matches this result.`,
      [],
      'NUMERICAL',
    );
  }
  const index = knowledge();
  const finding =
    expandAbbreviation(index, question, options) ?? checkCategory(index, question, options);
  if (finding?.kind === 'answer') {
    return {
      status: 'SUGGESTED',
      index: finding.index,
      explanation: finding.explanation,
      method: 'RULE',
      strength: 'exact',
      evidence: toEvidence(finding.concepts),
    };
  }
  if (finding) return uncertain(finding.explanation, finding.concepts, 'RULE');
  if (isNegated(question)) {
    return unresolved(
      'This asks for an exception, and the local rules cannot settle every option.',
    );
  }
  return searchKnowledge(question, options);
}

const MAX_CACHED = 50;

/** Answers questions, remembering results by question fingerprint until cleared. */
export class AnswerEngine {
  readonly #cache = new Map<string, Reasoned>();

  answer(question: ExtractedQuestion): Answer {
    const startedAt = performance.now();
    const options = question.options.map((o) => o.optionText);
    let result = this.#cache.get(question.questionHash);
    if (!result) {
      try {
        result = reason(question.questionText, options);
      } catch {
        // A fault in the reasoning must not stop question detection.
        result = { ...unresolved('This question could not be processed.'), status: 'ERROR' };
      }
      this.#cache.set(question.questionHash, result);
      const oldest = this.#cache.keys().next().value;
      if (this.#cache.size > MAX_CACHED && oldest !== undefined) this.#cache.delete(oldest);
    }
    const option = result.index === null ? undefined : question.options[result.index];
    return {
      questionId: question.questionId,
      questionHash: question.questionHash,
      status: result.status,
      suggestedOptionId: option?.optionId ?? null,
      suggestedAnswer: option?.optionText ?? null,
      explanation: result.explanation.slice(0, 2000),
      confidence:
        result.method && result.strength ? calibrationFor(result.method, result.strength) : null,
      reasoningMethod: result.method,
      evidence: result.evidence,
      processingLatencyMs: performance.now() - startedAt,
    };
  }

  clear(): void {
    this.#cache.clear();
  }
}
