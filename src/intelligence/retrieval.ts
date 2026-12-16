import { CONCEPTS, type Concept } from './knowledge';
import { nameKey, termsOf } from './text';

interface Indexed {
  readonly concept: Concept;
  readonly terms: ReadonlySet<string>;
  readonly clauses: readonly ReadonlySet<string>[];
}

/** Common words that are also concept names: only counted if nothing better is named. */
const GENERIC = new Set(
  `set list range mode feature label string parameter policy reward token filter fit transform model batch target
  average iteration prompt classification regression tuple accuracy python loc generator attention scaling
  artificial intelligence machine learning deep learning ai ml`
    .split(/[\t\n ]+/)
    .map((w) => w.replace(/ /g, ' ')),
);

const POLAR = new Set(['low', 'high', 'small', 'large', 'positive', 'negative']);

const splitClauses = (text: string): string[] => text.split(/[.;:,(]\s|\sand\s|\sbut\s|\swhile\s/);

/** Keyword search over the concepts, weighting rare terms more (IDF). */
export class KnowledgeIndex {
  readonly #entries: readonly Indexed[];
  readonly #byName = new Map<string, Indexed>();
  readonly #frequency = new Map<string, number>();

  constructor(concepts: readonly Concept[] = CONCEPTS) {
    this.#entries = concepts.map((concept) => ({
      concept,
      terms: new Set(
        termsOf([...concept.names, ...concept.categories, concept.description].join(' . ')),
      ),
      clauses: [...splitClauses(concept.description), ...concept.categories].map(
        (c) => new Set(termsOf(c)),
      ),
    }));
    for (const entry of this.#entries) {
      for (const name of entry.concept.names) {
        const key = nameKey(name);
        if (key && !this.#byName.has(key)) this.#byName.set(key, entry);
      }
      for (const term of entry.terms)
        this.#frequency.set(term, (this.#frequency.get(term) ?? 0) + 1);
    }
    // "dropna" also finds dropna(), unless the plain word means something else.
    for (const [key, entry] of [...this.#byName]) {
      const plain = key.replace(/ call$/, '');
      if (!this.#byName.has(plain)) this.#byName.set(plain, entry);
    }
  }

  #weight(term: string): number {
    return Math.log(1 + this.#entries.length / (this.#frequency.get(term) ?? 2));
  }

  /** Share of `wanted` that `present` contains, between 0 and 1. */
  #coverage(wanted: readonly string[], present: ReadonlySet<string>): number {
    let total = 0;
    let found = 0;
    for (const term of new Set(wanted)) {
      const weight = this.#weight(term);
      total += weight;
      if (present.has(term)) found += weight;
    }
    return total === 0 ? 0 : found / total;
  }

  /** The concept an option names, such as "L1 (Lasso)" or "CNN". */
  find(text: string): Concept | null {
    const inside = /\(([^)]+)\)/.exec(text)?.[1] ?? '';
    for (const candidate of [text, text.replace(/\([^)]*\)/g, ''), inside]) {
      const key = nameKey(candidate).replace(/^(?:an?|the) /, '');
      const entry = this.#byName.get(key) ?? this.#byName.get(key.replace(/ call$/, ''));
      if (entry) return entry.concept;
    }
    return null;
  }

  /** Concepts named in a sentence, longest names first; generic words last. */
  mentioned(text: string): Concept[] {
    const tokens = nameKey(text.replace(/[?!,;:()]/g, ' ')).split(' ');
    const found: { entry: Indexed; size: number }[] = [];
    for (let i = 0; i < tokens.length; i++) {
      for (let size = Math.min(7, tokens.length - i); size > 0; size--) {
        const key = tokens.slice(i, i + size).join(' ');
        const entry = this.#byName.get(key);
        if (!entry) continue;
        found.push({ entry, size: GENERIC.has(key) ? 0 : size });
        i += size - 1;
        break;
      }
    }
    // "A heuristic is called admissible" names the admissible heuristic.
    const present = new Set(tokens);
    for (const [key, entry] of this.#byName) {
      const parts = key.split(' ');
      if (parts.length > 1 && !GENERIC.has(key) && parts.every((p) => present.has(p))) {
        found.push({ entry, size: parts.length });
      }
    }
    found.sort((a, b) => b.size - a.size);
    const specific = found.filter((f) => f.size > 0);
    return [...new Set((specific.length > 0 ? specific : found).map((f) => f.entry.concept))];
  }

  #entry(concept: Concept): Indexed | undefined {
    return this.#entries.find((e) => e.concept === concept);
  }

  /** How well the concept fits a description of it. */
  fits(concept: Concept, description: string): number {
    const entry = this.#entry(concept);
    return entry ? this.#coverage(termsOf(description), entry.terms) : 0;
  }

  /** How well `claim` is supported by what is known about the concept, given the question. */
  supports(concept: Concept, claim: string, question: string): number {
    const entry = this.#entry(concept);
    const asked = termsOf(question);
    const wanted = termsOf(claim).filter((t) => !concept.names.some((n) => termsOf(n).includes(t)));
    if (!entry || wanted.length === 0) return 0;
    // "Too high" and "low" have opposite effects: keep to clauses about the one asked.
    const polar = asked.filter((t) => POLAR.has(t));
    const matching = entry.clauses.filter((c) => polar.some((t) => c.has(t)));
    const clauses = matching.length > 0 ? matching : entry.clauses;
    const overall = this.#coverage(
      wanted,
      matching.length > 0 ? new Set(matching.flatMap((c) => [...c])) : entry.terms,
    );
    // The same clause answering the question is stronger than a stray word.
    const together = Math.max(
      0,
      ...clauses.map((c) => this.#coverage(wanted, c) * (0.5 + 0.5 * this.#coverage(asked, c))),
    );
    return 0.5 * overall + 0.5 * together;
  }

  /** The concepts that best match a text, best first. */
  search(text: string, limit = 3): { concept: Concept; score: number }[] {
    const wanted = termsOf(text);
    return this.#entries
      .map((e) => ({ concept: e.concept, score: this.#coverage(wanted, e.terms) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  get categories(): string[] {
    return [...new Set(this.#entries.flatMap((e) => e.concept.categories))];
  }
}
