/** Turns wording into comparable terms: lower case, common endings, synonyms. */

const STOP_WORDS = new Set(
  `a an and any are as at be been being by can could did do does each for from had has have how i if in into is it its
  itself may might more most much not of on one or other our should so some such than that the their them then there
  these they this those to too was we were what when where which while who whom why will with would you your
  following below above best statement describe describes called known refer refers term example examples mainly
  normally commonly usually often typically primarily used use uses using purpose main goal option correct true
  answer choose select identify kind type types way happens called between among both only very also
  technique method approach process concept means mean's define definition name names`
    .split(/\s+/)
    .filter(Boolean),
);

/** Each group is treated as one word. Entries are written as they are stemmed below. */
const SYNONYMS: readonly (readonly string[])[] = [
  ['label', 'labelled', 'labeled', 'labels'],
  ['color', 'colour', 'colours', 'colors', 'colored', 'coloured'],
  ['center', 'centre', 'centers', 'centres'],
  ['image', 'picture', 'photo', 'photograph', 'pictures', 'photos', 'images'],
  ['max', 'maximum', 'largest', 'biggest', 'highest', 'greatest'],
  ['min', 'minimum', 'smallest', 'lowest'],
  ['average', 'mean', 'averages'],
  ['remove', 'delete', 'drop', 'discard', 'eliminate', 'removing', 'removed', 'removes', 'drops'],
  ['group', 'segment', 'groups', 'grouping', 'grouped', 'segmentation'],
  ['number', 'numeric', 'numerical', 'numbers', 'amount'],
  ['continuous', 'real-valued'],
  ['word', 'words'],
  [
    'split',
    'break',
    'breaking',
    'divide',
    'divides',
    'splits',
    'splitting',
    'divided',
    'separate',
    'separates',
  ],
  ['neuron', 'node', 'unit', 'neurons', 'nodes', 'units'],
  ['ignore', 'deactivate', 'disable', 'ignores', 'ignoring', 'deactivates', 'disables', 'off'],
  ['random', 'randomly', 'randomness'],
  ['sequential', 'sequence', 'sequentially', 'sequences', 'series'],
  [
    'reduce',
    'shrink',
    'decrease',
    'lower',
    'reduces',
    'reducing',
    'shrinks',
    'decreases',
    'lowers',
    'reduction',
  ],
  ['increase', 'raise', 'increases', 'raises'],
  ['mistake', 'error', 'mistakes', 'errors', 'wrong', 'incorrect'],
  ['sample', 'example', 'record', 'observation', 'samples', 'records', 'observations'],
  ['chart', 'plot', 'graph', 'charts', 'plots', 'graphs', 'diagram'],
  ['document', 'documents', 'text', 'texts'],
  [
    'generate',
    'create',
    'creates',
    'generates',
    'produce',
    'produces',
    'generating',
    'creating',
    'creation',
    'generation',
  ],
  ['prediction', 'predict', 'predicts', 'predicting', 'predicted', 'predictions', 'forecast'],
  ['category', 'class', 'categories', 'classes', 'categorical'],
  ['feature', 'variable', 'attribute', 'column', 'features', 'variables', 'attributes', 'columns'],
  ['deterministic', 'predictable'],
  ['fast', 'quick', 'faster', 'quickly', 'speed', 'speeds'],
  ['understand', 'interpret', 'understandable', 'interpretable', 'understanding'],
  ['undo', 'reverse', 'backward', 'backwards'],
  ['human', 'people', 'person', 'humans', 'persons'],
  ['develop', 'build', 'develops', 'developed', 'building', 'develops'],
  ['missing', 'null', 'nan'],
  ['location', 'position', 'locate', 'locates', 'locations', 'positions'],
  ['new', 'unseen'],
  ['show', 'display', 'visualize', 'shows', 'showing', 'displays', 'visualise'],
];

function stem(word: string): string {
  if (word.length <= 4) return word.length === 4 && /[^su]s$/.test(word) ? word.slice(0, -1) : word;
  const base = word
    .replace(/ies$/, 'y')
    .replace(/(ss|x|ch|sh)es$/, '$1')
    .replace(/([^su])s$/, '$1')
    .replace(/(?:ization|isation)$/, 'ize')
    .replace(/ise$/, 'ize')
    .replace(/(?:ational|ation|ating|ated|ates|ator)$/, 'ate')
    .replace(/(?:ing|ed|ly)$/, '');
  return (base.length >= 3 ? base : word).replace(/([bdgmnprt])\1$/, '$1').replace(/e$/, '');
}

const CANONICAL = new Map<string, string>(
  SYNONYMS.flatMap((group) =>
    group.flatMap((w) => [
      [w, group[0] ?? w],
      [stem(w), group[0] ?? w],
    ]),
  ),
);

const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .match(/[a-z0-9²*+#-]+/g) ?? [];

/** Meaningful terms, for similarity. Hyphenated words also count as their parts. */
export function termsOf(text: string): string[] {
  return words(text)
    .flatMap((w) => w.split('-'))
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w))
    .map((w) => CANONICAL.get(w) ?? CANONICAL.get(stem(w)) ?? stem(w));
}

const singular = (word: string): string =>
  word.length > 3 && /[^su]s$/.test(word) ? word.slice(0, -1) : word;

/**
 * A name in a form that ignores case, hyphens and plural endings. Python's
 * range() becomes "range call", so it differs from the statistical range.
 */
export const nameKey = (text: string): string =>
  words(
    text
      .replace(/\(\s*\)/g, ' call ')
      .replace(/\[\s*\]/g, '')
      .replace(/[-_]/g, ' ')
      .replace(/[."“”]/g, ' '),
  )
    .map(singular)
    .join(' ');
