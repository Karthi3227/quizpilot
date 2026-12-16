import type { Concept } from './knowledge';
import type { KnowledgeIndex } from './retrieval';
import { nameKey, termsOf } from './text';

export type Finding =
  | {
      readonly kind: 'answer';
      readonly index: number;
      readonly explanation: string;
      readonly concepts: readonly Concept[];
    }
  | {
      readonly kind: 'uncertain';
      readonly explanation: string;
      readonly concepts: readonly Concept[];
    }
  | null;

export const isNegated = (question: string): boolean =>
  /\b(?:not|except|isn't|aren't|incorrect|false(?! (?:positive|negative))|cannot|can't|never|least likely)\b/i.test(
    question,
  );

const ALL = /^(?:all|both)\b.*\b(?:above|these|them|options)\b|^all$/i;
const COMBINED = /\b(?:above|of these|of them)\b|^(?:all|none|both|neither)\b|^both\b/i;
/** "All of the above", "None of these", "Both A and B". */
export const isCombined = (option: string): boolean => COMBINED.test(option.trim());

/** "What does CNN stand for?" */
export function expandAbbreviation(
  index: KnowledgeIndex,
  question: string,
  options: readonly string[],
): Finding {
  if (!/\bstands? for\b|\bfull form\b|\babbreviation\b|\bacronym\b/i.test(question)) return null;
  for (const concept of index.mentioned(question)) {
    const names = new Set(concept.names.map(nameKey));
    const hits = options.flatMap((o, i) => (names.has(nameKey(o)) ? [i] : []));
    if (hits.length === 1 && hits[0] !== undefined) {
      const index_ = hits[0];
      return {
        kind: 'answer',
        index: index_,
        explanation: `It stands for "${options[index_]}". ${concept.description}`,
        concepts: [concept],
      };
    }
  }
  return null;
}

const FILLER = new Set(
  termsOf('given list item options listed belong belongs considered categorized class'),
);

/**
 * "Which of these is (not) a clustering algorithm?" Only applies when the
 * question asks for nothing besides the category.
 */
export function checkCategory(
  index: KnowledgeIndex,
  question: string,
  options: readonly string[],
): Finding {
  if (!/\b(?:which|what|identify|select|choose|pick)\b/i.test(question)) return null;
  // In "Which library is not a deep learning framework?", "library" adds nothing.
  const noun = /\b(?:which|what)\s+(?:python\s+)?(\w+)\s+(?:is|are)\b/i.exec(question)?.[1];
  const nouns = new Set(termsOf(noun ?? ''));
  const terms = [...new Set(termsOf(question))].filter((t) => !FILLER.has(t));
  const matches = (asked: readonly string[]) =>
    index.categories
      .map((name) => ({ name, terms: new Set(termsOf(name)) }))
      .find(({ terms }) => terms.size === asked.length && asked.every((t) => terms.has(t)))?.name;
  const category = matches(terms) ?? matches(terms.filter((t) => !nouns.has(t)));
  if (!category) return null;

  const single = options
    .map((option, i) => ({ option, i }))
    .filter(({ option }) => !isCombined(option));
  const judged = single.map(({ i, option }) => {
    const concept = index.find(option);
    return { i, concept, isMember: concept?.categories.includes(category) ?? null };
  });
  const members = judged.filter((j) => j.isMember === true);
  const others = judged.filter((j) => j.isMember !== true);
  const concepts = (list: typeof judged) => list.flatMap((j) => (j.concept ? [j.concept] : []));
  const listed = members.map((m) => options[m.i]).join(', ');

  if (isNegated(question)) {
    const [odd] = others;
    if (others.length !== 1 || !odd || members.length < 2 || single.length !== options.length)
      return null;
    return {
      kind: 'answer',
      index: odd.i,
      explanation: `${listed} each count as "${category}". "${options[odd.i]}" does not.${odd.concept ? ` ${odd.concept.description}` : ''}`,
      concepts: concepts([odd, ...members]),
    };
  }
  const [member] = members;
  if (!member) return null;
  if (members.length > 1) {
    const all = options.findIndex((o) => ALL.test(o.trim()));
    if (all >= 0 && others.length === 0) {
      return {
        kind: 'answer',
        index: all,
        explanation: `Every option counts as "${category}": ${listed}.`,
        concepts: concepts(members),
      };
    }
    return {
      kind: 'uncertain',
      explanation: `More than one option counts as "${category}": ${listed}.`,
      concepts: concepts(members),
    };
  }
  // Conclude only when every other option is known not to belong.
  if (others.some((o) => o.isMember === null)) return null;
  return {
    kind: 'answer',
    index: member.i,
    explanation:
      `"${options[member.i]}" is the only option that counts as "${category}". ${member.concept?.description ?? ''}`.trim(),
    concepts: concepts([member]),
  };
}
