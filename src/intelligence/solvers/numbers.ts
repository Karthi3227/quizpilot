/** Number parsing and matching shared by the numerical solvers. */

export type Value =
  | { readonly kind: 'number'; readonly value: number; readonly isRatio?: boolean }
  | { readonly kind: 'list'; readonly value: readonly number[] }
  | { readonly kind: 'shape'; readonly value: readonly number[] };

export interface Solution {
  readonly name: string;
  readonly result: Value;
  readonly explanation: string;
  /** Every number the calculation took from the question. */
  readonly used: readonly number[];
}

export type Solver = (question: ParsedText) => Solution | null;

export interface ParsedText {
  readonly text: string;
  /** The final sentence, which is normally the one that asks. */
  readonly ask: string;
}

/** A number not attached to a word, so "F1" and "x2" do not count. */
export const NUM = String.raw`[-−]?(?:\d+(?:,\d{3})+|\d+)?(?:\.\d+|(?<=\d))`;
const TOKEN = new RegExp(String.raw`(?<![\w.])${NUM}(?![\w]|\.\d)`, 'g');

export const toNumber = (text: string): number =>
  Number(text.replace('−', '-').replace(/,(?=\d{3})/g, ''));

export function parseText(raw: string): ParsedText {
  const text = raw
    .replace(/\s+/g, ' ')
    .replace(/[−–](?=\d)/g, '-')
    .trim();
  const sentences = text.split(/(?<=[.?!])\s+(?=[A-Z])/);
  return { text, ask: sentences.at(-1) ?? text };
}

export const numbersIn = (text: string): number[] =>
  (text.replace(/(\d)\s*[%°]/g, '$1 ').match(TOKEN) ?? []).map(toNumber);

/** Number after a label, as in "recall = 0.6" or "recall of 60%". Percent becomes a ratio. */
export function labelled(text: string, label: string): { value: number; raw: number } | null {
  const match = new RegExp(
    String.raw`(?<!\w)(?:${label})\s*(?:=|:|is|are|of|was|equals|value of)\s*(${NUM})\s*(%)?`,
    'i',
  ).exec(text);
  if (!match?.[1]) return null;
  const raw = toNumber(match[1]);
  return { raw, value: match[2] ? raw / 100 : raw };
}

/** "[1, 2, 3]" or "(1, 2, 3)" groups. */
export function vectorsIn(text: string): number[][] {
  return [...text.matchAll(/[[(]\s*(-?[\d.]+(?:\s*,\s*-?[\d.]+)+)\s*[\])]/g)].map((m) =>
    (m[1] ?? '').split(',').map(Number),
  );
}

/** "[[1, 2], [3, 4]]" groups. */
export function matricesIn(text: string): number[][][] {
  return [...text.matchAll(/\[\s*(\[[^[\]]*\](?:\s*,\s*\[[^[\]]*\])*)\s*\]/g)]
    .map((m) => vectorsIn((m[1] ?? '').replace(/\[([^,\]]*)\]/g, '[$1]')))
    .filter((rows) => rows.length > 0 && rows.every((r) => r.length === rows[0]?.length));
}

/** The longest run of numbers separated by commas or "and". */
export function listIn(text: string): number[] {
  const runs = [
    ...text.matchAll(
      /(?<![\w.])-?\d+(?:\.\d+)?(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)-?\d+(?:\.\d+)?)+/g,
    ),
  ];
  const longest = runs.map((m) => m[0]).sort((a, b) => b.length - a.length)[0] ?? '';
  return (longest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
}

/** Up to four decimals, without trailing zeros. */
export const show = (n: number): string => String(Number(n.toFixed(4)));

interface OptionNumber {
  readonly value: number;
  /** Half of the last written digit: how far rounding can move it. */
  readonly rounding: number;
  readonly hasPercent: boolean;
}

function optionNumber(text: string): OptionNumber | null {
  const compact = text
    .replace(/[−–](?=[\d.])/g, '-')
    .replace(/^(approximately|about|around|≈|~)\s*/i, '');
  const fraction = /^(-?\d+)\s*\/\s*(\d+)$/.exec(compact.trim());
  if (fraction) {
    const value = Number(fraction[1]) / Number(fraction[2]);
    return Number.isFinite(value) ? { value, rounding: 0, hasPercent: false } : null;
  }
  const match = new RegExp(
    String.raw`^(?:[a-zŷθ]\w?\s*=\s*)?\$?(${NUM})\s*(%|percent)?\s*[a-z]*\.?$`,
    'i',
  ).exec(compact.trim());
  if (!match?.[1] || !/\d/.test(match[1])) return null;
  const decimals = match[1].split('.')[1]?.length ?? 0;
  const hasPercent = Boolean(match[2]);
  const scale = hasPercent ? 100 : 1;
  return {
    value: toNumber(match[1]) / scale,
    rounding: decimals > 0 || hasPercent ? (0.5 * 10 ** -decimals) / scale : 0,
    hasPercent,
  };
}

const EXACT = 1e-9;
const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((n, i) => Math.abs(n - (b[i] ?? NaN)) < 1e-6);

/**
 * Index of the one option equal to the result. An exact match wins over a
 * rounded one; no match or several matches give null.
 */
export function matchOption(result: Value, options: readonly string[]): number | null {
  const only = (test: (option: string) => boolean): number | null => {
    const hits = options.flatMap((option, i) => (test(option) ? [i] : []));
    return hits.length === 1 ? (hits[0] ?? null) : null;
  };
  if (result.kind !== 'number') {
    return only((option) =>
      sameList(
        (option.replace(/[−–](?=\d)/g, '-').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number),
        result.value,
      ),
    );
  }
  const within = (option: string, tolerance: (o: OptionNumber) => number): boolean => {
    const parsed = optionNumber(option);
    if (!parsed) return false;
    const targets = [result.value];
    // "80" can stand for 80% when the result is a ratio.
    if (result.isRatio && !parsed.hasPercent && parsed.value > 1) targets.push(result.value * 100);
    return targets.some((t) => Math.abs(parsed.value - t) <= tolerance(parsed) + EXACT);
  };
  return only((o) => within(o, () => 0)) ?? only((o) => within(o, (p) => p.rounding));
}
