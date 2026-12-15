import type { QuestionOption, RawExtraction } from './detectionTypes';

export interface NormalizedQuestion {
  readonly questionText: string;
  readonly options: readonly QuestionOption[];
  readonly hasTextInput: boolean;
}

/**
 * Invisible characters that carry no meaning: control codes (except tab and
 * newline), soft hyphen, zero-width space, word joiner, BOM, and the
 * bidirectional overrides that can make text display differently from its
 * content. Zero-width (non-)joiners stay: Indic scripts and emoji need them.
 */
const isInvisible = (code: number): boolean =>
  (code < 0x20 && code !== 0x09 && code !== 0x0a) ||
  (code >= 0x7f && code <= 0x9f) ||
  code === 0xad ||
  code === 0x200b ||
  (code >= 0x202a && code <= 0x202e) ||
  code === 0x2060 ||
  (code >= 0x2066 && code <= 0x2069) ||
  code === 0xfeff;

function clean(text: string): string {
  const unified = text.normalize('NFC').replace(/\r\n?|\p{Zl}|\p{Zp}/gu, '\n');
  return Array.from(unified)
    .filter((ch) => !isInvisible(ch.codePointAt(0) ?? 0))
    .join('')
    .replace(/[^\S\n\t]/g, ' ');
}

/** Single-line text: every whitespace run becomes one space. */
export function normalizeInline(text: string): string {
  return clean(text).replace(/\s+/g, ' ').trim();
}

/** Keeps line breaks and indentation, which matter in code questions. */
export function normalizeMultiline(text: string): string {
  return clean(text)
    .split('\n')
    .map((line) => {
      const indent = /^[ \t]*/.exec(line)?.[0].replace(/\t/g, '    ') ?? '';
      const body = line.trim().replace(/[ \t]+/g, ' ');
      return body && indent + body;
    })
    .filter(Boolean)
    .join('\n')
    .trim();
}

/** 0 → A, 25 → Z, 26 → AA. */
export function optionLabel(order: number): string {
  const rest = Math.floor(order / 26);
  return (rest > 0 ? optionLabel(rest - 1) : '') + String.fromCharCode(65 + (order % 26));
}

/**
 * Removes "A." / "B)" / "(C)" / "1." prefixes, but only when every option is
 * labelled in sequence. A lone "A) ..." or "1.5" is content, not a label.
 */
export function stripLabels(options: readonly string[]): string[] {
  if (options.length < 2) return [...options];
  const matches = options.map((o) => /^\(?([A-Za-z]|\d{1,2})[.):]\s+(\S[\s\S]*)$/.exec(o));
  const sequential = (expected: (order: number) => string) =>
    matches.every((m, order) => m?.[1]?.toUpperCase() === expected(order));
  if (!sequential(optionLabel) && !sequential((order) => String(order + 1))) return [...options];
  return matches.map((m, order) => m?.[2] ?? options[order] ?? '');
}

/** Cleans text, drops empty and repeated options, and assigns option ids. */
export function normalizeQuestion(raw: RawExtraction): NormalizedQuestion {
  const texts = stripLabels(raw.options.map(normalizeInline).filter(Boolean));
  return {
    questionText: normalizeMultiline(raw.questionText),
    options: [...new Set(texts)].map((optionText, optionOrder) => ({
      optionId: optionLabel(optionOrder),
      optionText,
      optionOrder,
    })),
    hasTextInput: raw.hasTextInput,
  };
}
