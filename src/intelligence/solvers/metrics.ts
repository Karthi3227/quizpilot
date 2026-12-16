import { labelled, listIn, NUM, numbersIn, show, toNumber, type Solver } from './numbers';

const COUNTS = {
  tp: 'true positives?|tp',
  fp: 'false positives?|fp',
  fn: 'false negatives?|fn',
  tn: 'true negatives?|tn',
} as const;
type Count = keyof typeof COUNTS;

/** Reads "TP = 40", "true positives (TP): 40" and "40 true positives". */
function countsIn(text: string): Partial<Record<Count, number>> {
  const counts: Partial<Record<Count, number>> = {};
  for (const [key, label] of Object.entries(COUNTS) as [Count, string][]) {
    const after = new RegExp(
      String.raw`\b(?:${label})\b(?:\s*\((?:tp|fp|fn|tn)\))?\s*(?:=|:|is|are|of)\s*(${NUM})`,
      'i',
    ).exec(text);
    const before = new RegExp(String.raw`(${NUM})\s+(?:${label})\b`, 'i').exec(text);
    const found = after?.[1] ?? before?.[1];
    if (found) counts[key] = toNumber(found);
  }
  return counts;
}

const METRICS = {
  f1: 'f1(?:[- ]?(?:score|measure))?|f-?measure',
  precision: 'precision|positive predictive value',
  recall: 'recall|sensitivity|true positive rate|tpr',
  specificity: 'specificity|true negative rate|tnr',
  fpr: 'false positive rate|fpr',
  error: 'error rate|misclassification rate|classification error',
  accuracy: 'accuracy',
} as const;
type Metric = keyof typeof METRICS;

/** The single metric asked for: named in the question, without a given value. */
function askedMetric(ask: string): Metric | null {
  const asked = (Object.entries(METRICS) as [Metric, string][]).filter(
    ([, label]) => new RegExp(String.raw`\b(?:${label})\b`, 'i').test(ask) && !labelled(ask, label),
  );
  return asked.length === 1 ? (asked[0]?.[0] ?? null) : null;
}

const ratio = (name: string, formula: string, value: number, used: readonly number[]) =>
  Number.isFinite(value) && value >= 0 && value <= 1
    ? {
        name,
        result: { kind: 'number', value, isRatio: true } as const,
        explanation: `${formula} = ${show(value)} (${show(value * 100)}%).`,
        used,
      }
    : null;

export const classificationMetrics: Solver = ({ text, ask }) => {
  const metric = askedMetric(ask);
  if (!metric) return null;
  const { tp, fp, fn, tn } = countsIn(text);
  const given = [tp, fp, fn, tn].filter((n) => n !== undefined);
  const used = [...given, given.reduce((a, b) => a + b, 0)];
  const has = (...values: (number | undefined)[]): boolean => values.every((v) => v !== undefined);

  if (metric === 'precision' && has(tp, fp)) {
    const [a = 0, b = 0] = [tp, fp];
    return ratio(
      'Precision',
      `Precision = TP / (TP + FP) = ${a} / (${a} + ${b})`,
      a / (a + b),
      used,
    );
  }
  if (metric === 'recall' && has(tp, fn)) {
    const [a = 0, b = 0] = [tp, fn];
    return ratio('Recall', `Recall = TP / (TP + FN) = ${a} / (${a} + ${b})`, a / (a + b), used);
  }
  if (metric === 'specificity' && has(tn, fp)) {
    const [a = 0, b = 0] = [tn, fp];
    return ratio(
      'Specificity',
      `Specificity = TN / (TN + FP) = ${a} / (${a} + ${b})`,
      a / (a + b),
      used,
    );
  }
  if (metric === 'fpr' && has(fp, tn)) {
    const [a = 0, b = 0] = [fp, tn];
    return ratio(
      'False positive rate',
      `FPR = FP / (FP + TN) = ${a} / (${a} + ${b})`,
      a / (a + b),
      used,
    );
  }
  if (metric === 'f1') {
    const p = labelled(text, METRICS.precision);
    const r = labelled(text, METRICS.recall);
    if (p && r && p.value + r.value > 0) {
      return ratio(
        'F1-score',
        `F1 = 2 × precision × recall / (precision + recall) = 2 × ${show(p.value)} × ${show(r.value)} / (${show(p.value)} + ${show(r.value)})`,
        (2 * p.value * r.value) / (p.value + r.value),
        [p.raw, r.raw],
      );
    }
    if (has(tp, fp, fn)) {
      const [a = 0, b = 0, c = 0] = [tp, fp, fn];
      return ratio(
        'F1-score',
        `F1 = 2TP / (2TP + FP + FN) = ${2 * a} / (${2 * a} + ${b} + ${c})`,
        (2 * a) / (2 * a + b + c),
        used,
      );
    }
    return null;
  }
  if (metric !== 'accuracy' && metric !== 'error') return null;

  let right: number | null = null;
  let total = 0;
  let from: readonly number[] = used;
  if (has(tp, fp, fn, tn)) {
    const [a = 0, b = 0, c = 0, d = 0] = [tp, fp, fn, tn];
    right = a + d;
    total = a + b + c + d;
  } else if (given.length === 0) {
    const other = labelled(text, metric === 'error' ? METRICS.accuracy : METRICS.error);
    if (other) {
      const name = metric === 'error' ? 'Error rate' : 'Accuracy';
      const from = metric === 'error' ? 'accuracy' : 'error rate';
      return ratio(name, `${name} = 1 − ${from} = 1 − ${show(other.value)}`, 1 - other.value, [
        other.raw,
      ]);
    }
    const wrongWords = 'incorrect(?:ly)?|wrong(?:ly)?|misclassif\\w+|mistakes?|errors?(?! rate)';
    const isWrong = new RegExp(String.raw`\b(?:${wrongWords})\b`, 'i').test(text);
    const isRight = /\b(?:correct(?:ly)?|right)\b/i.test(text);
    const values = numbersIn(text);
    // Two numbers and one kind of word; anything more is ambiguous.
    if (values.length === 2 && isWrong !== isRight) {
      const part = Math.min(...values);
      total = Math.max(...values);
      right = isRight ? part : total - part;
      from = values;
    }
  }
  if (right === null || total <= 0) return null;
  return metric === 'accuracy'
    ? ratio('Accuracy', `Accuracy = correct / total = ${right} / ${total}`, right / total, from)
    : ratio(
        'Error rate',
        `Error rate = wrong / total = ${total - right} / ${total}`,
        (total - right) / total,
        from,
      );
};

const number = (name: string, value: number, explanation: string, used: readonly number[]) => ({
  name,
  result: { kind: 'number', value } as const,
  explanation,
  used,
});

export const averages: Solver = ({ text, ask }) => {
  const asked = ['mean|average', 'median', 'mode', 'range'].filter((w) =>
    new RegExp(String.raw`\b(?:${w})\b`, 'i').test(ask),
  );
  if (asked.length !== 1 || /squared|absolute|weighted|moving/i.test(text)) return null;
  const values = listIn(text);
  if (values.length < 3) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const mid = Math.floor(sorted.length / 2);
  const list = sorted.join(', ');
  switch (asked[0]) {
    case 'median': {
      const upper = sorted[mid] ?? 0;
      const lower = sorted[mid - 1] ?? 0;
      return sorted.length % 2
        ? number('Median', upper, `Sorted: ${list}. The middle value is ${upper}.`, values)
        : number(
            'Median',
            (lower + upper) / 2,
            `Sorted: ${list}. The median is the mean of the two middle values: (${lower} + ${upper}) / 2 = ${show((lower + upper) / 2)}.`,
            values,
          );
    }
    case 'mode': {
      const count = (n: number) => values.filter((v) => v === n).length;
      const most = Math.max(...values.map(count));
      const modes = [...new Set(values.filter((v) => count(v) === most))];
      const [mode] = modes;
      if (modes.length !== 1 || mode === undefined || most < 2) return null;
      return number(
        'Mode',
        mode,
        `${mode} appears ${most} times, more often than any other value.`,
        values,
      );
    }
    case 'range': {
      const [low = 0, high = 0] = [sorted[0], sorted.at(-1)];
      return number(
        'Range',
        high - low,
        `Range = largest − smallest = ${high} − ${low} = ${show(high - low)}.`,
        values,
      );
    }
    default:
      return number(
        'Mean',
        sum / values.length,
        `Mean = sum / count = ${show(sum)} / ${values.length} = ${show(sum / values.length)}.`,
        [...values, values.length],
      );
  }
};

/** MSE, RMSE and MAE from lists of actual and predicted values. */
export const regressionError: Solver = ({ text }) => {
  const isRoot = /\brmse\b|root[- ]mean[- ]square/i.test(text);
  const isSquared = isRoot || /\bmse\b|mean squared error/i.test(text);
  const isAbsolute = /\bmae\b|mean absolute error/i.test(text);
  if (isSquared === isAbsolute) return null;
  const list = (label: string) => {
    const m = new RegExp(
      String.raw`\b(?:${label})\b[^\d[(-]*[[(]?\s*(-?\d[\d.,\s-]*(?:and\s+-?[\d.]+)?)`,
      'i',
    ).exec(text);
    return (m?.[1]?.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  };
  const actual = list('actual|true|observed|targets?');
  const predicted = list('predicted|predictions?|predicts?');
  if (actual.length < 1 || actual.length !== predicted.length) return null;
  const errors = actual.map((a, i) => a - (predicted[i] ?? 0));
  const terms = errors.map((e) => (isSquared ? e * e : Math.abs(e)));
  const mean = terms.reduce((a, b) => a + b, 0) / terms.length;
  const value = isRoot ? Math.sqrt(mean) : mean;
  const name = isRoot ? 'RMSE' : isSquared ? 'MSE' : 'MAE';
  return number(
    name,
    value,
    `Errors: ${errors.map(show).join(', ')}. ${isSquared ? 'Squared' : 'Absolute'}: ${terms.map(show).join(', ')}. Mean = ${show(mean)}${isRoot ? `, and its square root = ${show(value)}` : ''}.`,
    [...actual, ...predicted],
  );
};
