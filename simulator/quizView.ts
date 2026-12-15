/** Renders quiz states the way a live quiz page would. Plain DOM, no framework. */
export interface QuizView {
  question?: string;
  /** Trusted markup from scenarios.ts, for formulas and code. */
  questionHtml?: string;
  options?: readonly string[];
  /** Present in the page but not shown to the participant. */
  hiddenOptions?: readonly string[];
  textInput?: boolean;
}

function optionElement(doc: Document, text: string, hidden = false): HTMLElement {
  const li = doc.createElement('li');
  li.setAttribute('data-quiz-option', '');
  li.textContent = text;
  li.hidden = hidden;
  return li;
}

/** Replaces the whole question, as frameworks do when a slide changes. */
export function renderQuiz(root: Element, view: QuizView | null): void {
  root.replaceChildren();
  if (!view) return;
  const doc = root.ownerDocument;
  const container = doc.createElement('section');
  container.setAttribute('data-quiz-container', '');

  const heading = doc.createElement('h2');
  heading.setAttribute('data-quiz-question', '');
  if (view.questionHtml !== undefined) heading.innerHTML = view.questionHtml;
  else heading.textContent = view.question ?? '';

  const list = doc.createElement('ul');
  list.append(
    ...(view.options ?? []).map((text) => optionElement(doc, text)),
    ...(view.hiddenOptions ?? []).map((text) => optionElement(doc, text, true)),
  );
  container.append(heading, list);
  if (view.textInput) container.append(doc.createElement('textarea'));
  root.append(container);
}

/** Adds options to the question already shown, leaving its nodes in place. */
export function appendOptions(root: Element, options: readonly string[]): void {
  root.querySelector('ul')?.append(...options.map((t) => optionElement(root.ownerDocument, t)));
}

/** Edits one option in place. */
export function editOption(root: Element, index: number, text: string): void {
  const option = root.querySelectorAll('[data-quiz-option]')[index];
  if (option) option.textContent = text;
}

/** Changes unrelated parts of the page: a timer outside and a class inside. */
export function makeNoise(root: Element): void {
  const ticker = root.ownerDocument.querySelector('[data-ticker]');
  if (ticker) ticker.textContent = String(Number(ticker.textContent) + 1);
  root.querySelector('[data-quiz-container]')?.classList.toggle('tick');
}
