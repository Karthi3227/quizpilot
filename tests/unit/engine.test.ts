import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/intelligence/answer';
import { AnswerEngine, reason } from '../../src/intelligence/engine';
import { makeQuestion } from '../setup/questions';

const ask = (question: string, options: string[]) => {
  const r = reason(question, options);
  return { ...r, answer: r.index === null ? null : options[r.index] };
};

describe('answer engine', () => {
  it.each<[string, string, string[], string, string]>([
    ['calculates', 'What is the mean of 1, 2 and 6?', ['3', '2'], '3', 'NUMERICAL'],
    [
      'expands',
      'What does PCA stand for?',
      ['Principal Component Analysis', 'Primary Cluster Approach'],
      'Principal Component Analysis',
      'RULE',
    ],
    [
      'picks the only member',
      'Which of the following is a clustering algorithm?',
      ['Linear regression', 'DBSCAN', 'Naive Bayes'],
      'DBSCAN',
      'RULE',
    ],
    [
      'finds the exception',
      'Which of these is not an activation function?',
      ['ReLU', 'Adam', 'Tanh'],
      'Adam',
      'RULE',
    ],
    [
      'accepts all of the above',
      'Which of these are activation functions?',
      ['ReLU', 'Tanh', 'All of the above'],
      'All of the above',
      'RULE',
    ],
    [
      'matches a description',
      'Which method explores a graph level by level using a queue?',
      ['Depth-first search', 'Breadth-first search'],
      'Breadth-first search',
      'KNOWLEDGE',
    ],
    [
      'matches a definition',
      'What is overfitting?',
      [
        'The model learns noise in the training data and fails on new data',
        'The price of a computer falls every year',
      ],
      'The model learns noise in the training data and fails on new data',
      'KNOWLEDGE',
    ],
  ])('%s', (_label, question, options, answer, method) => {
    expect(ask(question, options)).toMatchObject({ status: 'SUGGESTED', answer, method });
  });

  it.each<[string, string, string[], string]>([
    [
      'several members',
      'Which of these is an activation function?',
      ['ReLU', 'Tanh', 'Adam'],
      'UNCERTAIN',
    ],
    ['no matching result', 'What is the mean of 1, 2 and 6?', ['4', '5'], 'UNCERTAIN'],
    ['an unrelated subject', 'What is the capital of France?', ['Paris', 'Rome'], 'UNRESOLVED'],
    [
      'an exception it cannot settle',
      'Which statement about dropout is NOT correct?',
      ['It ignores neurons', 'It is green'],
      'UNRESOLVED',
    ],
    ['nonsense', '???', ['!', '?'], 'UNRESOLVED'],
  ])('does not guess for %s', (_label, question, options, status) => {
    const result = ask(question, options);
    expect(result.answer).toBeNull();
    if (status !== 'UNRESOLVED') expect(result.status).toBe(status);
  });

  it('gives the same answer whatever the option order', () => {
    const options = ['Softmax', 'Canny', 'K-means', 'Dropout'];
    const question = 'Which of these is an edge detection method?';
    expect(ask(question, options).answer).toBe('Canny');
    expect(ask(question, [...options].reverse()).answer).toBe('Canny');
  });

  it('returns the common format with evidence, measured confidence and latency', () => {
    const question = makeQuestion({ questionText: 'Which of these is a clustering algorithm?' }, [
      'K-means',
      'Linear regression',
    ]);
    const answer = new AnswerEngine().answer(question);
    expect(answer).toMatchObject({
      questionId: question.questionId,
      questionHash: question.questionHash,
      suggestedOptionId: 'A',
      suggestedAnswer: 'K-means',
      reasoningMethod: 'RULE',
    });
    expect(answer.evidence[0]).toMatchObject({ title: 'k-means' });
    expect(answer.confidence?.total).toBeGreaterThan(0);
    expect(answer.processingLatencyMs).toBeGreaterThanOrEqual(0);
    expect(parseAnswer(answer)).toEqual(answer);
  });

  it('gives no confidence without a suggestion', () => {
    const answer = new AnswerEngine().answer(makeQuestion({ questionText: 'Favourite colour?' }));
    expect(answer).toMatchObject({ confidence: null, suggestedOptionId: null });
    expect(parseAnswer(answer)).toEqual(answer);
  });

  it('handles very long input quickly', () => {
    const startedAt = performance.now();
    reason(`${'data model 12, '.repeat(140)}?`, Array<string>(20).fill('network '.repeat(60)));
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});

describe('parseAnswer', () => {
  const valid = new AnswerEngine().answer(
    makeQuestion({ questionText: 'What is the mean of 1, 2 and 6?' }, ['3', '2']),
  );
  it.each([
    ['null', null],
    ['an unknown status', { ...valid, status: 'SURE' }],
    ['an unknown method', { ...valid, reasoningMethod: 'MAGIC' }],
    ['a suggestion without an option', { ...valid, suggestedOptionId: null }],
    ['an option without a suggestion', { ...valid, status: 'UNCERTAIN' }],
    ['impossible confidence', { ...valid, confidence: { correct: 5, total: 2 } }],
    ['bad evidence', { ...valid, evidence: [{ title: 1 }] }],
    ['a negative latency', { ...valid, processingLatencyMs: -1 }],
  ])('rejects %s', (_label, value) => {
    expect(parseAnswer(value)).toBeNull();
  });
});
