/// <reference types="node" />
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CALIBRATION } from '../../src/intelligence/calibration';
import { reason } from '../../src/intelligence/engine';
import { CONCEPTS, parseKnowledge, sourceUrl } from '../../src/intelligence/knowledge';
import { KnowledgeIndex } from '../../src/intelligence/retrieval';
import { nameKey } from '../../src/intelligence/text';
import heldout from '../benchmarks/dataset/heldout.json';
import tuning from '../benchmarks/dataset/tuning.json';

const SUBJECTS = [
  'AI fundamentals',
  'Computer Vision',
  'Data Science',
  'Deep Learning',
  'Generative AI and LLMs',
  'Machine Learning',
  'NLP',
  'Python and ML libraries',
];
const all = [...tuning, ...heldout];

describe('knowledge base', () => {
  it('covers every subject with complete entries', () => {
    expect([...new Set(CONCEPTS.map((c) => c.subject))].sort()).toEqual(SUBJECTS);
    for (const c of CONCEPTS) {
      expect(c.topic, c.term).not.toBe('');
      expect(c.description.length, c.term).toBeGreaterThan(20);
      expect(c.source, c.term).toMatch(/^https:\/\//);
    }
  });

  it('gives each name to one concept only', () => {
    const owners = new Map<string, string>();
    const clashes: string[] = [];
    for (const { term, names } of CONCEPTS) {
      for (const key of new Set(names.map(nameKey))) {
        const owner = owners.get(key);
        if (owner && owner !== term) clashes.push(`${key}: ${owner} / ${term}`);
        owners.set(key, term);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('rejects broken lines and unknown sources', () => {
    expect(() => parseKnowledge('term | alias | category | X | gloss | text')).toThrow();
    expect(() => sourceUrl('nowhere:page')).toThrow();
  });

  it('keeps "|" inside descriptions', () => {
    const [concept] = parseKnowledge('= S\n# T\nBayes | | | B | gloss | P(A|B) is conditional');
    expect(concept?.description).toBe('P(A|B) is conditional');
  });
});

describe('retrieval', () => {
  const index = new KnowledgeIndex();
  it.each([
    ['CNNs', 'convolutional neural network'],
    ['L1 (Lasso)', 'L1 regularization'],
    ['K-Nearest Neighbours', 'k-nearest neighbors'],
    ['df.dropna()', 'dropna()'],
    ['Decision Trees', 'decision tree'],
    ['range()', 'range()'],
    ['Range', 'range'],
    ['dropna', 'dropna()'],
  ])('recognises "%s"', (name, term) => {
    expect(index.find(name)?.term).toBe(term);
  });
  it('does not recognise unrelated text', () => {
    expect(index.find('Canberra')).toBeNull();
    expect(index.find('')).toBeNull();
  });
  it.each([
    ['groups unlabelled data points around centroids', 'k-means'],
    ['uses a stack and explores a graph deeply before backtracking', 'depth-first search'],
    ['fills in missing values using the column mean', 'imputation'],
  ])('finds the concept for "%s"', (text, term) => {
    expect(index.search(text).map((r) => r.concept.term)).toContain(term);
  });
});

describe('benchmark questions', () => {
  it('has at least 100 complete, answerable questions over all subjects', () => {
    const answerable = all.filter((q) => q.answer !== null);
    expect(answerable.length).toBeGreaterThanOrEqual(100);
    expect([...new Set(answerable.map((q) => q.subject))].sort()).toEqual(SUBJECTS);
    for (const q of answerable) {
      expect(
        q.options.filter((o) => o === q.answer),
        q.question,
      ).toHaveLength(1);
      expect(new Set(q.options).size, q.question).toBe(q.options.length);
      expect(q.explanation && q.topic && q.source, q.question).toBeTruthy();
      expect(['beginner', 'intermediate']).toContain(q.difficulty);
    }
  });

  it('shares no question between tuning and held-out', () => {
    expect(new Set(all.map((q) => nameKey(q.question))).size).toBe(all.length);
  });

  it('has not changed the held-out questions since they were locked', () => {
    const hash = createHash('sha256').update(JSON.stringify(heldout)).digest('hex');
    expect(hash).toBe('ac2caac8f42b28c313387dfa5151f96433d318722022c4a830a6e93dcdc69f70');
  });

  it('has correct numerical answers, recalculated here without the solvers', () => {
    const expected: [RegExp, number][] = [
      [/TP = 45, FP = 15/, 45 / 60],
      [/60 true positives and 15/, 60 / 75],
      [/precision of 0\.9 and a recall of 0\.6/, 1.08 / 1.5],
      [/Out of 250 predictions/, 20 / 250],
      [/TP = 70, TN = 110/, 180 / 200],
      [/ReLU function when the input is -7/, 0],
      [/weight is 2\.0, the gradient is 0\.5/, 2 - 0.05],
      [/20 inputs and 8 outputs/, 168],
      [/\[1, 0\] and \[0, 1\]/, 0],
      [/mean of 12, 15/, 90 / 5],
      [/median of 3, 9, 4/, 8],
      [/mode of the data set 5, 3/, 5],
      [/4 green and 6 yellow/, 4 / 10],
      [/sum is 9/, 4 / 36],
      [/P\(A\) = 0\.02/, 0.3],
    ];
    for (const [pattern, value] of expected) {
      const answer = all.find((q) => pattern.test(q.question))?.answer ?? '';
      const [top = '', bottom] = answer.replace('%', '').split('/');
      const given = (Number(top) / Number(bottom ?? 1)) * (answer.includes('%') ? 0.01 : 1);
      expect(given, answer).toBeCloseTo(value, 6);
    }
  });
});

describe('confidence', () => {
  it('matches what the engine does on the tuning questions now', () => {
    const counts: Record<string, { correct: number; total: number }> = {};
    for (const q of tuning) {
      const r = reason(q.question, q.options);
      if (r.index === null) continue;
      const entry = (counts[`${r.method}:${r.strength}`] ??= { correct: 0, total: 0 });
      entry.total++;
      if (q.options[r.index] === q.answer) entry.correct++;
    }
    expect(counts).toEqual(CALIBRATION);
  });
});
