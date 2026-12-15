import { SelectorAdapter } from './baseAdapter';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/** The local quiz simulator in simulator/. */
export class SimulatorAdapter extends SelectorAdapter {
  readonly source = 'simulator';
  protected readonly selectors = {
    container: '[data-quiz-container]',
    question: '[data-quiz-question]',
    option: '[data-quiz-option]',
  };

  isSupportedPage(doc: Document): boolean {
    return (
      LOCAL_HOSTS.has(doc.location.hostname) &&
      doc.querySelector('meta[name="quizpilot-simulator"]') !== null
    );
  }
}
