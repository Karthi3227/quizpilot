import { labelled, show, type Solver } from './numbers';

const WORDS: Readonly<Record<string, number>> = {
  a: 1,
  one: 1,
  single: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};
const count = (word: string | undefined) =>
  word ? (WORDS[word.toLowerCase()] ?? Number(word)) : NaN;

const ratio = (name: string, value: number, explanation: string, used: readonly number[]) =>
  value >= 0 && value <= 1
    ? { name, result: { kind: 'number', value, isRatio: true } as const, explanation, used }
    : null;

const choose = (n: number, k: number): number => (k === 0 ? 1 : (choose(n - 1, k - 1) * n) / k);

const coins: Solver = ({ text }) => {
  if (!/\bcoins?\b/i.test(text) || /biased|unfair|given/i.test(text)) return null;
  const several =
    /\b(two|three|four|five|six|\d+)\s+(?:fair\s+|unbiased\s+)?(?:coins|times)\b/i.exec(
      text,
    )?.[1] ?? (/\btwice\b/i.test(text) ? 'two' : undefined);
  const n = several ? count(several) : 1;
  if (!(n >= 1 && n <= 20)) return null;
  const total = 2 ** n;
  const used = [n];
  if (/at least (?:one|1) (?:head|tail)/i.test(text)) {
    return ratio(
      'Coin probability',
      1 - 1 / total,
      `1 − P(none) = 1 − 1/${total} = ${show(1 - 1 / total)}.`,
      [...used, 1],
    );
  }
  const exact = /exactly\s+(one|two|three|four|\d+)\s+(?:heads?|tails?)/i.exec(text)?.[1];
  const all =
    /\b(?:both|all|two|three|four)\s+(?:of them\s+|coins\s+)?(?:\w+\s+)?(?:heads|tails)\b/i.test(
      text,
    );
  const k = exact
    ? count(exact)
    : all
      ? n
      : n === 1 && /\b(?:heads?|tails?)\b/i.test(text)
        ? 1
        : NaN;
  if (Number.isNaN(k) || k > n || /at (?:least|most)/i.test(text)) return null;
  const ways = choose(n, k);
  return ratio(
    'Coin probability',
    ways / total,
    `${ways} of ${total} equally likely outcomes = ${show(ways / total)}.`,
    [...used, k],
  );
};

const dice: Solver = ({ text, ask }) => {
  if (!/\b(?:die|dice)\b/i.test(text) || /biased|loaded|given/i.test(text)) return null;
  const isPair = /\btwo\b[^.]*\bdice\b|\bpair of dice\b|\b2\b[^.]*\bdice\b/i.test(text);
  const faces = [1, 2, 3, 4, 5, 6];
  const outcomes = isPair ? faces.flatMap((a) => faces.map((b) => a + b)) : faces;
  if (isPair && !/\b(?:sum|total)\b/i.test(text)) return null;
  const n = Number(
    /\d+/.exec(
      ask.replace(/\b(?:6|six)-?\s?sided\b/i, '').replace(/\b2\b(?=[^.]*dice)/i, ''),
    )?.[0] ?? NaN,
  );
  const tests: [RegExp, (v: number) => boolean, number][] = [
    [/\beven\b/i, (v) => v % 2 === 0, 0],
    [/\bodd\b/i, (v) => v % 2 === 1, 0],
    [/\bprime\b/i, (v) => [2, 3, 5, 7, 11].includes(v), 0],
    [/greater than or equal|at least/i, (v) => v >= n, 1],
    [/less than or equal|at most/i, (v) => v <= n, 1],
    [/greater than|more than|above/i, (v) => v > n, 1],
    [/less than|below/i, (v) => v < n, 1],
  ];
  const test = tests.find(([pattern]) => pattern.test(ask));
  if (test ? test[2] === 1 && Number.isNaN(n) : Number.isNaN(n)) return null;
  if (test?.[2] === 0 && !Number.isNaN(n)) return null;
  if (/\b(?:and|or|not)\b/i.test(ask.replace(/\bor equal\b/i, ''))) return null;
  const hits = outcomes.filter(test ? test[1] : (v) => v === n).length;
  return ratio(
    'Dice probability',
    hits / outcomes.length,
    `${hits} of ${outcomes.length} equally likely outcomes = ${show(hits / outcomes.length)}.`,
    [n, 6, 2].filter((v) => !Number.isNaN(v)),
  );
};

/** One draw from "3 red and 5 blue balls". */
const draw: Solver = ({ text, ask }) => {
  if (!/\b(?:balls?|marbles?|candies|cards?|beads?|pens?|socks?)\b/i.test(text)) return null;
  if (/without replacement|with replacement|\btwo\b|\bboth\b|given|\bor\b/i.test(text)) return null;
  const colours = 'red|blue|green|yellow|white|black|orange|purple|pink|brown';
  const groups = [...text.matchAll(new RegExp(String.raw`(\d+)\s+(${colours})\b`, 'gi'))];
  const asked = [
    ...ask.matchAll(new RegExp(String.raw`(?<!\d\s)\b(not\s+(?:a\s+)?)?(${colours})\b`, 'gi')),
  ];
  const [target] = asked;
  if (groups.length < 2 || asked.length !== 1 || !target) return null;
  const total = groups.reduce((sum, g) => sum + Number(g[1]), 0);
  const hit = groups.filter((g) => g[2]?.toLowerCase() === target[2]?.toLowerCase());
  if (hit.length !== 1) return null;
  const wanted = target[1] ? total - Number(hit[0]?.[1]) : Number(hit[0]?.[1]);
  return ratio(
    'Simple probability',
    wanted / total,
    `Favourable / total = ${wanted} / ${total} = ${show(wanted / total)}.`,
    [...groups.map((g) => Number(g[1])), total],
  );
};

/** P(A|B), independent events and complements from stated probabilities. */
const stated: Solver = ({ text, ask }) => {
  const p = (inside: string) => labelled(text, String.raw`P\(\s*${inside}\s*\)`);
  const [a, b, bGivenA] = [p('A'), p('B'), p('B\\s*\\|\\s*A')];
  const both = p('A\\s*(?:∩|and|,)\\s*B');
  const asks = (inside: string) =>
    new RegExp(String.raw`P\(\s*${inside}\s*\)(?!\s*(?:=|is)\s*\d)`, 'i').test(ask);
  if (asks('A\\s*\\|\\s*B') && b && b.value > 0) {
    if (bGivenA && a) {
      const value = (bGivenA.value * a.value) / b.value;
      return ratio(
        "Bayes' theorem",
        value,
        `P(A|B) = P(B|A) × P(A) / P(B) = ${show(bGivenA.value)} × ${show(a.value)} / ${show(b.value)} = ${show(value)}.`,
        [a.raw, b.raw, bGivenA.raw],
      );
    }
    if (both) {
      const value = both.value / b.value;
      return ratio(
        'Conditional probability',
        value,
        `P(A|B) = P(A and B) / P(B) = ${show(both.value)} / ${show(b.value)} = ${show(value)}.`,
        [both.raw, b.raw, a?.raw ?? b.raw],
      );
    }
  }
  if (/\bindependent\b/i.test(text) && a && b) {
    const product = a.value * b.value;
    if (asks('A\\s*(?:∩|and)\\s*B')) {
      return ratio(
        'Independent events',
        product,
        `P(A and B) = P(A) × P(B) = ${show(a.value)} × ${show(b.value)} = ${show(product)}.`,
        [a.raw, b.raw],
      );
    }
    if (asks('A\\s*(?:∪|or)\\s*B')) {
      const value = a.value + b.value - product;
      return ratio(
        'Independent events',
        value,
        `P(A or B) = P(A) + P(B) − P(A)P(B) = ${show(value)}.`,
        [a.raw, b.raw],
      );
    }
  }
  const event =
    /probability (?:of|that) (?:an? |the |it )?([\w ]+?) (?:is|=) (\d*\.?\d+)\s*(%)?/i.exec(text);
  if (
    event?.[2] &&
    /\b(?:not|no|won't|does not|doesn't)\b/i.test(ask) &&
    !/\d/.test(ask.replace(event[0], ''))
  ) {
    const raw = Number(event[2]);
    const value = event[3] ? raw / 100 : raw;
    return ratio(
      'Complement',
      1 - value,
      `P(not A) = 1 − P(A) = 1 − ${show(value)} = ${show(1 - value)}.`,
      [raw],
    );
  }
  return null;
};

export const probability: Solver = (question) =>
  /probability|chance|likelihood|P\(/i.test(question.text)
    ? (coins(question) ?? dice(question) ?? draw(question) ?? stated(question))
    : null;
