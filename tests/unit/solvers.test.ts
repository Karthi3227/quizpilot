import { describe, expect, it } from 'vitest';
import { solveNumerically } from '../../src/intelligence/solvers';

const solve = (question: string, options: string[]) => {
  const result = solveNumerically(question, options);
  return result?.kind === 'answer' ? options[result.index] : (result?.kind ?? null);
};

describe('numerical solvers', () => {
  // Expected values were worked out by hand, not taken from the solver.
  it.each<[string, string[], string]>([
    [
      'A model has TP = 40 and FP = 10. What is its precision?',
      ['0.8', '0.75', '0.6', '0.2'],
      '0.8',
    ],
    [
      'With 30 true positives and 20 false negatives, what is the recall?',
      ['40%', '60%', '67%'],
      '60%',
    ],
    [
      'If precision is 0.5 and recall is 1.0, what is the F1-score?',
      ['0.75', '0.67', '0.5'],
      '0.67',
    ],
    ['Precision = 80% and recall = 60%. Calculate the F1 score.', ['68.6%', '70%', '48%'], '68.6%'],
    ['TP=50, TN=40, FP=5, FN=5. What is the accuracy?', ['90%', '85%', '95%'], '90%'],
    [
      'TP = 8, FP = 2, FN = 2, TN = 88 for 100 samples. What is the accuracy?',
      ['0.96', '0.9'],
      '0.96',
    ],
    ['A classifier has TN = 90 and FP = 10. What is the specificity?', ['0.9', '0.1'], '0.9'],
    ['A model gets 180 of 200 test samples correct. What is its accuracy?', ['90%', '80%'], '90%'],
    [
      'A model misclassifies 15 out of 300 images. What is the error rate?',
      ['5%', '15%', '95%'],
      '5%',
    ],
    ['A classifier has an accuracy of 92%. What is its error rate?', ['8%', '92%', '0.8%'], '8%'],
    ['What is the mean of 2, 4, 6 and 8?', ['4', '5', '6'], '5'],
    ['Find the median of 7, 1, 5, 3.', ['3', '4', '5'], '4'],
    ['Find the median of 9, 2, 5.', ['2', '5', '9'], '5'],
    ['What is the mode of 1, 2, 2, 3, 4?', ['1', '2', '3'], '2'],
    [
      'What is the MSE if the actual values are 3, 5 and the predicted values are 1, 5?',
      ['1', '2', '4'],
      '2',
    ],
    [
      'Actual: [2, 4, 6]. Predicted: [1, 4, 8]. What is the mean absolute error?',
      ['1', '3', '5/3'],
      '1',
    ],
    ['Given y = 2x + 3, what is the prediction for x = 4?', ['11', '9', '14'], '11'],
    ['For y = 10 - 2x, what is y when x = 3?', ['4', '16', '-4'], '4'],
    ['What is the slope of the line through (1, 2) and (3, 8)?', ['3', '2', '6'], '3'],
    [
      'The weight is 5, the learning rate is 0.1 and the gradient is 4. What is the new weight after one gradient descent step?',
      ['4.6', '5.4', '1'],
      '4.6',
    ],
    [
      'With w = 1, learning rate = 0.5 and gradient = -2, what is w after a gradient descent step?',
      ['0', '2', '-1'],
      '2',
    ],
    [
      'What is the probability of rolling an even number on a fair die?',
      ['1/2', '1/3', '1/6'],
      '1/2',
    ],
    [
      'A fair die is rolled. What is the probability of getting a number greater than 4?',
      ['1/2', '1/3', '1/6'],
      '1/3',
    ],
    [
      'Two fair dice are rolled. What is the probability that the sum is 7?',
      ['1/6', '1/12', '7/36'],
      '1/6',
    ],
    [
      'Two coins are tossed. What is the probability of getting exactly one head?',
      ['1/4', '1/2', '3/4'],
      '1/2',
    ],
    [
      'Three fair coins are tossed. What is the probability of at least one head?',
      ['1/8', '7/8', '1/2'],
      '7/8',
    ],
    [
      'A bag has 3 red and 5 blue balls. What is the probability of drawing a red ball?',
      ['3/5', '3/8', '5/8'],
      '3/8',
    ],
    [
      'P(A) = 0.3, P(B) = 0.5 and A and B are independent. What is P(A and B)?',
      ['0.8', '0.15', '0.65'],
      '0.15',
    ],
    ['If P(B|A) = 0.9, P(A) = 0.1 and P(B) = 0.3, what is P(A|B)?', ['0.27', '0.3', '0.03'], '0.3'],
    [
      'The probability of rain is 0.3. What is the probability that it does not rain?',
      ['0.3', '0.7'],
      '0.7',
    ],
    ['What is the dot product of [1, 2, 3] and [4, 5, 6]?', ['32', '21', '[4, 10, 18]'], '32'],
    ['What is the magnitude of the vector [3, 4]?', ['5', '7', '25'], '5'],
    ['What is the sum of the vectors [1, 2] and [3, 4]?', ['[4, 6]', '[3, 8]', '10'], '[4, 6]'],
    ['What is the determinant of [[1, 2], [3, 4]]?', ['-2', '10', '2'], '-2'],
    [
      'What is the product of [[1, 2], [3, 4]] and [[1, 0], [0, 1]]?',
      ['[[1, 2], [3, 4]]', '[[1, 0], [0, 4]]'],
      '[[1, 2], [3, 4]]',
    ],
    [
      'A 2 × 3 matrix is multiplied by a 3 × 4 matrix. What is the shape of the result?',
      ['2 × 4', '3 × 3', '4 × 2'],
      '2 × 4',
    ],
    ['What is the output of ReLU for an input of -3?', ['-3', '0', '3'], '0'],
    ['What is the value of sigmoid(0)?', ['0', '0.5', '1'], '0.5'],
    [
      'A 28 × 28 image is convolved with a 5 × 5 filter, stride 1 and no padding. What is the output size?',
      ['24 × 24', '23 × 23', '28 × 28'],
      '24 × 24',
    ],
    [
      'A fully connected layer has 10 inputs and 5 outputs with bias. How many parameters does it have?',
      ['50', '55', '15'],
      '55',
    ],
  ])('%s', (question, options, expected) => {
    expect(solve(question, options)).toBe(expected);
  });

  it.each<[string, string, string[]]>([
    [
      'a number it did not use',
      'A model has TP = 40, FP = 10 and a threshold of 0.7. What is its precision?',
      ['0.8', '0.7'],
    ],
    ['a missing input', 'A model has TP = 40. What is its precision?', ['0.8', '0.7']],
    [
      'two requested metrics',
      'TP = 40, FP = 10, FN = 10. What are precision and recall?',
      ['0.8', '0.7'],
    ],
    ['a tie for the mode', 'What is the mode of 1, 1, 2, 2?', ['1', '2']],
    [
      'incompatible matrix shapes',
      'A 2 × 3 matrix is multiplied by a 2 × 3 matrix. What is the shape?',
      ['2 × 3', '3 × 3'],
    ],
    ['a biased coin', 'A biased coin is tossed. What is the probability of heads?', ['1/2', '1/3']],
    ['a definition', 'What does precision measure?', ['Exactness', 'Speed']],
    ['a division by zero', 'A model has TP = 0 and FP = 0. What is its precision?', ['0', '1']],
  ])('gives no result for %s', (_label, question, options) => {
    expect(solve(question, options)).toBeNull();
  });

  it('reports a calculation that no option agrees with', () => {
    expect(solve('What is the mean of 2, 4 and 6?', ['5', '7'])).toBe('no-match');
    expect(solve('What is the mean of 2, 4 and 6?', ['4', '4.0'])).toBe('no-match');
  });

  it('prefers the exact option over a rounded one', () => {
    expect(solve('A model has TP = 3 and FP = 1. What is its precision?', ['0.8', '0.75'])).toBe(
      '0.75',
    );
  });
});
