import { appendOptions, editOption, makeNoise, renderQuiz, type QuizView } from './quizView';

/**
 * One list for the manual page, the Vitest suite and the real-Chrome tests.
 * Nothing here marks a correct answer: QuizPilot only extracts.
 */
export interface Step {
  /** Pause before the step. 'options' uses the configurable option delay. */
  wait: number | 'options';
  run: (root: Element) => void;
}

export interface Scenario {
  id: string;
  name: string;
  steps: readonly Step[];
  expected: {
    /** Event types after monitoring starts on an empty quiz. */
    events: readonly string[];
    question?: string;
    options?: readonly string[];
    reason?: string;
    /** Extra time before checking, for problems reported after a delay. */
    settleMs?: number;
  };
}

const show = (view: QuizView | null, wait: Step['wait'] = 0): Step => ({
  wait,
  run: (root) => renderQuiz(root, view),
});
const add = (options: readonly string[], wait: Step['wait'] = 'options'): Step => ({
  wait,
  run: (root) => appendOptions(root, options),
});
const edit = (index: number, text: string, wait = 200): Step => ({
  wait,
  run: (root) => editOption(root, index, text),
});
const noise = (wait = 60): Step => ({ wait, run: makeNoise });

const DETECTED = 'QUESTION_DETECTED';
const READY = 'QUESTION_READY';
const UPDATED = 'QUESTION_UPDATED';
const INVALID = 'QUESTION_INVALID';
const CLEARED = 'DETECTION_STATUS_CHANGED';

const supervised = 'What is supervised learning?';
const supervisedOptions = [
  'Learning using labelled data',
  'Learning without labelled data',
  'Learning through rewards only',
  'Learning through clustering only',
];
const overfit = 'Which technique helps reduce overfitting?';
const overfitOptions = ['Dropout', 'Removing all validation data', 'Training for longer'];
const longQuestion =
  'A team trains an image classifier on photographs taken in one hospital and reports very high accuracy on a held-out set from the same hospital. '.repeat(
    6,
  ) + 'Which term best describes the drop in accuracy they see at a second hospital?';

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'two-options',
    name: 'Two options',
    steps: [show({ question: 'K-means is a supervised algorithm.', options: ['True', 'False'] })],
    expected: {
      events: [READY],
      question: 'K-means is a supervised algorithm.',
      options: ['True', 'False'],
    },
  },
  {
    id: 'three-options',
    name: 'Three options',
    steps: [show({ question: overfit, options: overfitOptions })],
    expected: { events: [READY], question: overfit, options: overfitOptions },
  },
  {
    id: 'four-options',
    name: 'Four options',
    steps: [show({ question: supervised, options: supervisedOptions })],
    expected: { events: [READY], question: supervised, options: supervisedOptions },
  },
  {
    id: 'five-options',
    name: 'Five options',
    steps: [
      show({
        question: 'Which library is mainly used for data frames?',
        options: ['NumPy', 'pandas', 'Matplotlib', 'Flask', 'pytest'],
      }),
    ],
    expected: { events: [READY], options: ['NumPy', 'pandas', 'Matplotlib', 'Flask', 'pytest'] },
  },
  {
    id: 'delayed-options',
    name: 'Options after a delay',
    steps: [show({ question: supervised }), add(supervisedOptions)],
    expected: { events: [DETECTED, READY], question: supervised, options: supervisedOptions },
  },
  {
    id: 'staggered-options',
    name: 'Options one at a time',
    steps: [
      show({ question: overfit }),
      add(overfitOptions.slice(0, 2), 'options'),
      add(overfitOptions.slice(2), 200),
    ],
    expected: { events: [DETECTED, READY, UPDATED], question: overfit, options: overfitOptions },
  },
  {
    id: 'long-question',
    name: 'Long question text',
    steps: [
      show({ question: longQuestion, options: ['Domain shift', 'Data leakage', 'Regularization'] }),
    ],
    expected: { events: [READY], question: longQuestion },
  },
  {
    id: 'special-characters',
    name: 'Symbols and markup-like text',
    steps: [
      show({
        question: 'If ∇J(θ) = Σᵢ(ŷᵢ − yᵢ)xᵢ and α ≤ 0.1, what is "θ − α∇J(θ)"?',
        options: ['A <b>gradient</b> step', 'P(A|B) & P(B)', 'x ∈ ℝⁿ', '100% — no change'],
      }),
    ],
    expected: {
      events: [READY],
      question: 'If ∇J(θ) = Σᵢ(ŷᵢ − yᵢ)xᵢ and α ≤ 0.1, what is "θ − α∇J(θ)"?',
      options: ['A <b>gradient</b> step', 'P(A|B) & P(B)', 'x ∈ ℝⁿ', '100% — no change'],
    },
  },
  {
    id: 'formula-markup',
    name: 'Superscripts and subscripts',
    steps: [
      show({
        questionHtml: 'What is the derivative of <i>w</i><sub>1</sub><i>x</i><sup>2</sup>?',
        options: ['2wx', 'wx', 'x'],
      }),
    ],
    expected: { events: [READY], question: 'What is the derivative of w_1x^2?' },
  },
  {
    id: 'code-question',
    name: 'Python code in the question',
    steps: [
      show({
        questionHtml: 'What does this print?<pre>for i in range(2):\n    print(i)</pre>',
        options: ['0 1', '1 2'],
      }),
    ],
    expected: {
      events: [READY],
      question: 'What does this print?\nfor i in range(2):\n    print(i)',
    },
  },
  {
    id: 'whitespace',
    name: 'Messy whitespace',
    steps: [
      show({
        question: '  What   is\n   an epoch? ',
        options: ['  One  full\n pass ', ' A batch '],
      }),
    ],
    expected: {
      events: [READY],
      question: 'What is an epoch?',
      options: ['One full pass', 'A batch'],
    },
  },
  {
    id: 'labelled-options',
    name: 'Options with their own labels',
    steps: [show({ question: overfit, options: ['A. Dropout', 'B. More epochs', 'C. No data'] })],
    expected: { events: [READY], options: ['Dropout', 'More epochs', 'No data'] },
  },
  {
    id: 'next-question',
    name: 'A new question replaces the old one',
    steps: [
      show({ question: supervised, options: supervisedOptions }),
      show({ question: overfit }, 300),
      add(overfitOptions),
    ],
    expected: { events: [READY, DETECTED, READY], question: overfit, options: overfitOptions },
  },
  {
    id: 'rapid-changes',
    name: 'Rapid changes settle on the last question',
    steps: [
      show({ question: 'First quick question?', options: ['a', 'b'] }),
      show({ question: 'Second quick question?', options: ['c', 'd'] }, 4),
      show({ question: 'Third quick question?', options: ['e', 'f'] }, 4),
    ],
    expected: { events: [READY], question: 'Third quick question?', options: ['e', 'f'] },
  },
  {
    id: 'rerender',
    name: 'Same question rendered again',
    steps: [
      show({ question: supervised, options: supervisedOptions }),
      show({ question: supervised, options: supervisedOptions }, 200),
      show({ question: supervised, options: supervisedOptions }, 200),
    ],
    expected: { events: [READY], question: supervised },
  },
  {
    id: 'reappears',
    name: 'Question disappears and returns',
    steps: [
      show({ question: supervised, options: supervisedOptions }),
      show(null, 300),
      show({ question: supervised, options: supervisedOptions }, 300),
    ],
    expected: { events: [READY, CLEARED, READY], question: supervised },
  },
  {
    id: 'same-wording',
    name: 'Same wording, different options',
    steps: [
      show({ question: 'Which statement is true?', options: ['ReLU is linear', 'ReLU is not'] }),
      show(
        { question: 'Which statement is true?', options: ['PCA labels data', 'PCA does not'] },
        300,
      ),
    ],
    expected: { events: [READY, READY], options: ['PCA labels data', 'PCA does not'] },
  },
  {
    id: 'edited-option',
    name: 'An option is edited',
    steps: [
      show({ question: overfit, options: overfitOptions }),
      edit(2, 'Using a much larger network'),
    ],
    expected: {
      events: [READY, UPDATED],
      options: ['Dropout', 'Removing all validation data', 'Using a much larger network'],
    },
  },
  {
    id: 'duplicate-options',
    name: 'Repeated options are merged',
    steps: [show({ question: overfit, options: ['Dropout', 'Dropout', 'More epochs'] })],
    expected: { events: [READY], options: ['Dropout', 'More epochs'] },
  },
  {
    id: 'empty-options',
    name: 'Blank options are ignored',
    steps: [show({ question: overfit, options: ['Dropout', '  ', 'More epochs', ''] })],
    expected: { events: [READY], options: ['Dropout', 'More epochs'] },
  },
  {
    id: 'missing-options',
    name: 'Options never arrive',
    steps: [show({ question: supervised })],
    expected: { events: [DETECTED, INVALID], reason: 'OPTIONS_MISSING', settleMs: 10_000 },
  },
  {
    id: 'empty-question',
    name: 'Options without a question',
    steps: [show({ question: ' ', options: ['Yes', 'No'] })],
    expected: { events: [INVALID], reason: 'EMPTY_QUESTION', settleMs: 300 },
  },
  {
    id: 'typed-answer',
    name: 'Not multiple choice',
    steps: [show({ question: 'Explain backpropagation.', textInput: true })],
    expected: { events: [INVALID], reason: 'NOT_MULTIPLE_CHOICE', settleMs: 300 },
  },
  {
    id: 'unrelated-changes',
    name: 'Unrelated page changes',
    steps: [
      show({ question: overfit, options: overfitOptions }),
      ...Array.from({ length: 10 }, () => noise()),
    ],
    expected: { events: [READY], question: overfit },
  },
  {
    id: 'hidden-content',
    name: 'Hidden options are not read',
    steps: [
      show({ question: overfit, options: overfitOptions, hiddenOptions: ['Not shown on screen'] }),
    ],
    expected: { events: [READY], options: overfitOptions },
  },
];
