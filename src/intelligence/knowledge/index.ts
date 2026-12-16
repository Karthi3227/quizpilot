import { APPLIED } from './applied';
import { FOUNDATIONS } from './foundations';
import { PRACTICE } from './practice';

/**
 * The knowledge base is plain text, one concept per line:
 *
 *   = Subject
 *   # Topic
 *   term | other names; … | categories; … | B or I | source | description
 *
 * Categories are listed completely, because rules also conclude what a
 * concept is not. The description is the last field and may contain "|".
 */
export type Difficulty = 'beginner' | 'intermediate';

export interface Concept {
  readonly term: string;
  readonly names: readonly string[];
  readonly categories: readonly string[];
  readonly subject: string;
  readonly topic: string;
  readonly difficulty: Difficulty;
  readonly description: string;
  readonly source: string;
}

const SOURCE_PREFIXES: Readonly<Record<string, string>> = {
  wiki: 'https://en.wikipedia.org/wiki/',
  skl: 'https://scikit-learn.org/stable/modules/',
  py: 'https://docs.python.org/3/',
  np: 'https://numpy.org/doc/stable/',
  pd: 'https://pandas.pydata.org/docs/',
};

export function sourceUrl(code: string): string {
  if (code === 'gloss') return 'https://developers.google.com/machine-learning/glossary';
  if (code === 'skl:getting_started') return 'https://scikit-learn.org/stable/getting_started.html';
  if (code.startsWith('https://')) return code;
  const at = code.indexOf(':');
  const prefix = SOURCE_PREFIXES[code.slice(0, at)];
  if (!prefix) throw new Error(`Unknown source "${code}"`);
  return prefix + code.slice(at + 1) + (code.startsWith('skl:') ? '.html' : '');
}

const listOf = (field: string) =>
  field
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

export function parseKnowledge(text: string): Concept[] {
  let subject = '';
  let topic = '';
  const concepts: Concept[] = [];
  for (const line of text.split('\n').map((l) => l.trim())) {
    if (!line) continue;
    if (line.startsWith('= ')) subject = line.slice(2);
    else if (line.startsWith('# ')) topic = line.slice(2);
    else {
      const [term = '', names = '', categories = '', level, source = '', ...rest] = line
        .split('|')
        .map((s) => s.trim());
      if (!term || rest.length === 0 || (level !== 'B' && level !== 'I')) {
        throw new Error(`Bad knowledge line: ${line.slice(0, 60)}`);
      }
      concepts.push({
        term,
        names: [term, ...listOf(names)],
        categories: listOf(categories),
        subject,
        topic,
        difficulty: level === 'B' ? 'beginner' : 'intermediate',
        description: rest.join('|'),
        source: sourceUrl(source),
      });
    }
  }
  return concepts;
}

export const CONCEPTS: readonly Concept[] = [FOUNDATIONS, APPLIED, PRACTICE].flatMap(
  parseKnowledge,
);
