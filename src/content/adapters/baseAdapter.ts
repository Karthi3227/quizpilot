import type { QuestionSource, RawExtraction } from '../../detection/detectionTypes';
import { isVisible, visibleText } from '../domExtractor';

/**
 * All knowledge about one website's markup. The detection engine never sees a
 * selector, and a site without an adapter is simply not supported.
 */
export interface QuizAdapter {
  readonly source: QuestionSource;
  /** Questions are scored by speed: report each one only after its options close. */
  readonly isTimed: boolean;
  isSupportedPage(doc: Document): boolean;
  findQuestionContainer(doc: Document): Element | null;
  extractQuestionText(container: Element): string;
  extractOptions(container: Element): string[];
  hasTextInput(container: Element): boolean;
  /** Cheap identity of raw content, used to skip work when nothing changed. */
  getQuestionSignature(raw: RawExtraction): string;
}

export interface AdapterSelectors {
  container: string;
  question: string;
  option: string;
}

/** Shared behaviour for pages that can be described with three selectors. */
export abstract class SelectorAdapter implements QuizAdapter {
  abstract readonly source: QuestionSource;
  readonly isTimed: boolean = false;
  protected abstract readonly selectors: AdapterSelectors;
  abstract isSupportedPage(doc: Document): boolean;

  findQuestionContainer(doc: Document): Element | null {
    return [...doc.querySelectorAll(this.selectors.container)].find(isVisible) ?? null;
  }

  extractQuestionText(container: Element): string {
    const element = [...container.querySelectorAll(this.selectors.question)].find(isVisible);
    return element ? visibleText(element) : '';
  }

  extractOptions(container: Element): string[] {
    return [...container.querySelectorAll(this.selectors.option)].map(visibleText).filter(Boolean);
  }

  hasTextInput(container: Element): boolean {
    return [...container.querySelectorAll('textarea, input[type="text"], input:not([type])')].some(
      isVisible,
    );
  }

  getQuestionSignature(raw: RawExtraction): string {
    return JSON.stringify([raw.questionText, raw.options, raw.hasTextInput]);
  }
}
