import { appendOptions, editOption, makeNoise, renderQuiz } from './quizView';
import { SCENARIOS } from './scenarios';

function get<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

const quiz = get('quiz');
const select = get<HTMLSelectElement>('scenario');
const delay = get<HTMLInputElement>('delay');
const status = get('status');
let currentRun = 0;

/** Clears the quiz, then plays a scenario. Starting another one cancels it. */
async function run(id: string, optionDelay = Number(delay.value)): Promise<void> {
  const scenario = SCENARIOS.find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario ${id}`);
  const thisRun = ++currentRun;
  renderQuiz(quiz, null);
  status.textContent = `Running: ${scenario.name}`;
  await new Promise((r) => setTimeout(r, 200));
  for (const step of scenario.steps) {
    const wait = step.wait === 'options' ? optionDelay : step.wait;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (thisRun !== currentRun) return;
    step.run(quiz);
  }
  status.textContent = `Finished: ${scenario.name}`;
}

select.append(...SCENARIOS.map((s) => new Option(s.name, s.id)));
const on = (id: string, action: () => void) => get(id).addEventListener('click', action);

get('controls').addEventListener('submit', (event) => {
  event.preventDefault();
  void run(select.value);
});
on('next', () => {
  select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
  void run(select.value);
});
const optionCount = () => quiz.querySelectorAll('[data-quiz-option]').length;
let edits = 0;
on('edit', () => editOption(quiz, optionCount() - 1, `Edited option ${++edits}`));
on('add', () => appendOptions(quiz, [`Added option ${optionCount() + 1}`]));
on('rerender', () => {
  quiz.replaceChildren(...[...quiz.childNodes].map((n) => n.cloneNode(true)));
});
on('noise', () => makeNoise(quiz));
on('clear', () => {
  currentRun++;
  renderQuiz(quiz, null);
});
on('own', () => {
  currentRun++;
  renderQuiz(quiz, {
    question: get<HTMLInputElement>('own-question').value,
    options: get<HTMLTextAreaElement>('own-options').value.split('\n'),
  });
});

/** Used by the real-Chrome tests and benchmarks. */
Object.assign(window, {
  simulator: {
    run,
    render: (view: Parameters<typeof renderQuiz>[1]) => renderQuiz(quiz, view),
    addOptions: (options: string[]) => appendOptions(quiz, options),
    noise: () => makeNoise(quiz),
    scenarios: SCENARIOS.map(({ id, name, expected }) => ({ id, name, expected })),
  },
});
