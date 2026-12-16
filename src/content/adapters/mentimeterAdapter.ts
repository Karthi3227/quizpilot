import { SelectorAdapter } from './baseAdapter';

const HOSTS = new Set(['www.menti.com', 'menti.com']);

/**
 * Timed "choose an answer" quiz slides on Mentimeter's participant page. Other
 * slide types have not been tested and are not read.
 */
export class MentimeterAdapter extends SelectorAdapter {
  readonly source = 'mentimeter';
  /** Faster answers score more there, so nothing is suggested while one is open. */
  override readonly isTimed = true;
  protected readonly selectors = {
    container: '[data-testid="quiz-choices-voter"]',
    question: '[data-testid="voting-title"]',
    option: 'button[type="submit"]',
  };

  isSupportedPage(doc: Document): boolean {
    return HOSTS.has(doc.location.hostname);
  }
}
