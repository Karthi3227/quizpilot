import { describe, expect, it } from 'vitest';
import { parseQuestion, type RawExtraction } from '../../src/detection/detectionTypes';
import { DuplicateDetector, fingerprint } from '../../src/detection/duplicateDetector';
import { DetectionMetrics, summarize } from '../../src/detection/metrics';
import { classifyQuestion } from '../../src/detection/questionClassifier';
import {
  normalizeInline,
  normalizeMultiline,
  normalizeQuestion,
  optionLabel,
  stripLabels,
} from '../../src/detection/questionNormalizer';
import { validateQuestion } from '../../src/detection/questionValidator';

const raw = (
  questionText: string,
  options: string[] = [],
  hasTextInput = false,
): RawExtraction => ({
  questionText,
  options,
  hasTextInput,
});
const ch = String.fromCodePoint;

describe('normalization', () => {
  it('collapses whitespace, including non-breaking spaces and newlines', () => {
    expect(normalizeInline(`  What${ch(0xa0)}is\n\t ML?  `)).toBe('What is ML?');
  });

  it('removes invisible and direction-override characters but keeps joiners', () => {
    expect(normalizeInline(`a${ch(0x200b)}b${ch(0x202e)}c${ch(0xfeff)}${ch(0)}`)).toBe('abc');
    expect(normalizeInline(`x${ch(0x200d)}y`)).toBe(`x${ch(0x200d)}y`);
  });

  it('preserves mathematical symbols, punctuation and markup-like text', () => {
    const text = '∇J(θ) = Σᵢ (ŷᵢ − yᵢ)² ≤ ε, x ∈ ℝⁿ & <b>w</b> "q"';
    expect(normalizeInline(text)).toBe(text);
  });

  it('composes equivalent Unicode forms', () => {
    expect(normalizeInline('e' + ch(0x301))).toBe(ch(0xe9));
  });

  it('keeps line breaks and indentation in code questions', () => {
    expect(normalizeMultiline('What prints?\r\n\n\nfor i in x:\n\tprint(i)  \n')).toBe(
      'What prints?\nfor i in x:\n    print(i)',
    );
  });

  it('labels options beyond Z', () => {
    expect([0, 3, 25, 26, 27].map(optionLabel)).toEqual(['A', 'D', 'Z', 'AA', 'AB']);
  });

  it.each([
    [
      ['A. x', 'B. y'],
      ['x', 'y'],
    ],
    [
      ['a) x', 'b) y', 'c) z'],
      ['x', 'y', 'z'],
    ],
    [
      ['(1) x', '(2) y'],
      ['x', 'y'],
    ],
    [
      ['A. x', 'C. y'],
      ['A. x', 'C. y'],
    ],
    [
      ['A. x', 'plain'],
      ['A. x', 'plain'],
    ],
    [
      ['1.5', '2.5'],
      ['1.5', '2.5'],
    ],
  ])('strips labels only when sequential: %j', (input, expected) => {
    expect(stripLabels(input)).toEqual(expected);
  });

  it('drops empty and repeated options and orders the rest', () => {
    const { options } = normalizeQuestion(raw('Q?', ['One', ' ', 'Two', 'One ', 'Three']));
    expect(options).toEqual([
      { optionId: 'A', optionText: 'One', optionOrder: 0 },
      { optionId: 'B', optionText: 'Two', optionOrder: 1 },
      { optionId: 'C', optionText: 'Three', optionOrder: 2 },
    ]);
  });
});

describe('classification and validation', () => {
  const check = (r: RawExtraction) => {
    const q = normalizeQuestion(r);
    const kind = classifyQuestion(q);
    return [kind, validateQuestion(q, kind)];
  };
  const many = (n: number) => Array.from({ length: n }, (_, i) => `choice ${i}`);

  it.each([
    ['two options', raw('True?', ['Yes', 'No']), 'MCQ', null],
    ['twenty options', raw('Pick', many(20)), 'MCQ', null],
    ['no options yet', raw('What is ML?'), 'INCOMPLETE', null],
    ['one option so far', raw('What is ML?', ['x']), 'INCOMPLETE', null],
    ['only duplicates', raw('What is ML?', ['x', 'x']), 'INCOMPLETE', null],
    ['empty question', raw('  ', ['x', 'y']), 'MCQ', 'EMPTY_QUESTION'],
    ['short question', raw('Q?', ['x', 'y']), 'MCQ', 'QUESTION_TOO_SHORT'],
    ['overlong question', raw('x'.repeat(2001), ['x', 'y']), 'MCQ', 'QUESTION_TOO_LONG'],
    ['overlong option', raw('Pick', ['x'.repeat(501), 'y']), 'MCQ', 'OPTION_TOO_LONG'],
    ['too many options', raw('Pick', many(21)), 'MCQ', 'TOO_MANY_OPTIONS'],
    ['typed answer', raw('Explain ML', [], true), 'OTHER', 'NOT_MULTIPLE_CHOICE'],
  ])('%s', (_label, input, kind, reason) => {
    expect(check(input)).toEqual([kind, reason]);
  });

  it('treats nothing at all as no question', () => {
    expect(classifyQuestion(normalizeQuestion(raw(' ')))).toBe('NONE');
  });
});

describe('fingerprint', () => {
  it('ignores layout but not content, case, order or boundaries', () => {
    const base = fingerprint('What is ML?', ['a', 'b']);
    expect(fingerprint(' What  is\nML? ', ['a ', 'b'])).toBe(base);
    expect(fingerprint('What is ml?', ['a', 'b'])).not.toBe(base);
    expect(fingerprint('What is ML?', ['b', 'a'])).not.toBe(base);
    expect(fingerprint('What is ML?', ['a","b'])).not.toBe(base);
    expect(fingerprint('What is ML?', [])).not.toBe(base);
  });
});

describe('DuplicateDetector', () => {
  function setup() {
    let n = 0;
    const detector = new DuplicateDetector();
    return (text: string, options: string[] = []) =>
      detector.resolve(text, options, () => ({ questionId: `q${++n}`, detectedAt: n })).questionId;
  }

  it('keeps the id when options arrive, change or disappear', () => {
    const id = setup();
    expect(id('Q one')).toBe('q1');
    expect(id('Q one', ['a', 'b', 'c'])).toBe('q1');
    expect(id('Q one', ['a', 'B!', 'c'])).toBe('q1');
    expect(id('Q one')).toBe('q1');
  });

  it('recognises a question that returns after another one', () => {
    const id = setup();
    id('Q one', ['a', 'b']);
    expect(id('Q two', ['a', 'b'])).toBe('q2');
    expect(id('Q one', ['a', 'b'])).toBe('q1');
  });

  it('treats the same wording with unrelated options as a new question', () => {
    const id = setup();
    expect(id('Which is true?', ['a', 'b'])).toBe('q1');
    expect(id('Which is true?', ['c', 'd'])).toBe('q2');
  });
});

describe('metrics', () => {
  it('reports nearest-rank percentiles of real samples', () => {
    const samples = Array.from({ length: 100 }, (_, i) => 100 - i);
    expect(summarize(samples)).toEqual({
      count: 100,
      min: 1,
      median: 50,
      p95: 95,
      p99: 99,
      max: 100,
    });
    expect(summarize([])).toBeNull();
    expect(new DetectionMetrics().summary().latency.endToEnd).toBeNull();
  });
});

describe('parseQuestion', () => {
  const valid = {
    questionId: 'q1',
    questionText: 'What is ML?',
    options: [
      { optionId: 'A', optionText: 'x', optionOrder: 0 },
      { optionId: 'B', optionText: 'y', optionOrder: 1 },
    ],
    optionCount: 2,
    detectedAt: 1,
    extractedAt: 2,
    detectionStatus: 'QUESTION_READY',
    source: 'simulator',
    extractionLatencyMs: 3.5,
    questionHash: 'abc',
  };

  it('accepts a valid question and drops unknown fields', () => {
    expect(parseQuestion({ ...valid, html: '<p>' })).toEqual(valid);
  });

  it.each([
    ['wrong count', { optionCount: 3 }],
    ['misordered options', { options: [...valid.options].reverse() }],
    ['empty text', { questionText: '' }],
    ['oversized text', { questionText: 'x'.repeat(2001) }],
    ['unknown source', { source: 'elsewhere' }],
    ['negative latency', { extractionLatencyMs: -1 }],
    ['non-text option', { options: [valid.options[0], { ...valid.options[1], optionText: 1 }] }],
  ])('rejects %s', (_label, patch) => {
    expect(parseQuestion({ ...valid, ...patch })).toBeNull();
  });
});
