import { averages, classificationMetrics, regressionError } from './metrics';
import {
  activations,
  convolutionSize,
  denseParameters,
  gradientStep,
  linearPrediction,
  listFunctions,
  matrices,
  slope,
  vectors,
} from './models';
import { matchOption, numbersIn, parseText, type Solution, type Solver } from './numbers';
import { probability } from './probability';

const SOLVERS: readonly Solver[] = [
  listFunctions,
  classificationMetrics,
  regressionError,
  averages,
  probability,
  gradientStep,
  linearPrediction,
  slope,
  activations,
  convolutionSize,
  denseParameters,
  vectors,
  matrices,
];

export type NumericalResult =
  | { readonly kind: 'answer'; readonly index: number; readonly solution: Solution }
  /** Calculated, but not exactly one option agrees. */
  | { readonly kind: 'no-match'; readonly solution: Solution }
  | null;

/**
 * Calculates the answer when the question is a recognised calculation. A
 * number the calculation did not use means the question was probably not
 * fully understood, so that gives no result.
 */
export function solveNumerically(question: string, options: readonly string[]): NumericalResult {
  const parsed = parseText(question);
  if (
    /\b(?:not|incorrect|false(?! (?:positive|negative))|except)\b(?=[^.]*\?)/i.test(parsed.ask) &&
    !/probability|chance/i.test(parsed.ask)
  ) {
    return null;
  }
  const given = numbersIn(parsed.text);
  for (const solver of SOLVERS) {
    const solution = solver(parsed);
    if (!solution) continue;
    const isUsed = (n: number) =>
      solution.used.some((u) => Math.abs(Math.abs(u) - Math.abs(n)) < 1e-9);
    if (!given.every(isUsed)) continue;
    const index = matchOption(solution.result, options);
    return index === null ? { kind: 'no-match', solution } : { kind: 'answer', index, solution };
  }
  return null;
}
