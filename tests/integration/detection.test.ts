/** Runs the real observer, adapter and detector against simulator scenarios. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendOptions,
  editOption,
  makeNoise,
  renderQuiz,
  type QuizView,
} from '../../simulator/quizView';
import { SCENARIOS } from '../../simulator/scenarios';
import { findAdapter } from '../../src/content/adapters';
import { DetectionRunner } from '../../src/content/detectionRunner';
import { visibleText } from '../../src/content/domExtractor';
import type { DetectorEvent } from '../../src/detection/questionDetector';

let quiz: HTMLElement;
let runner: DetectionRunner | undefined;
let events: DetectorEvent[];

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '<meta name="quizpilot-simulator" content="1">';
  document.body.innerHTML =
    '<h1>What is this page?</h1><p data-ticker>0</p><div id="quiz"></div><ul><li>Menu item</li></ul>';
  quiz = document.getElementById('quiz') as HTMLElement;
  events = [];
});
afterEach(() => {
  runner?.stop();
  runner = undefined;
  vi.useRealTimers();
});

function monitor(): DetectionRunner {
  const adapter = findAdapter(document);
  if (!adapter) throw new Error('simulator page not recognised');
  runner = new DetectionRunner({ adapter, emit: (e) => events.push(e) });
  runner.start();
  return runner;
}
const tick = (ms = 150) => vi.advanceTimersByTimeAsync(ms);
const types = () => events.map((e) => e.type);
const lastQuestion = () => {
  const event = events.at(-1);
  return event && 'question' in event ? event.question : null;
};

describe('simulator scenarios', () => {
  it('covers at least 20 distinct scenarios', () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBeGreaterThanOrEqual(20);
  });

  it.each(SCENARIOS)('$name', async ({ steps, expected }) => {
    monitor();
    await tick();
    expect(types()).toEqual(['DETECTION_STATUS_CHANGED']);
    events.length = 0;

    for (const step of steps) {
      await tick(step.wait === 'options' ? 1500 : step.wait);
      step.run(quiz);
    }
    await tick(150 + (expected.settleMs ?? 0));

    expect(types()).toEqual(expected.events);
    const last = events.at(-1);
    if (expected.reason) expect(last).toMatchObject({ reason: expected.reason });
    if (expected.question) expect(lastQuestion()?.questionText).toBe(expected.question);
    if (expected.options) {
      expect(lastQuestion()?.options.map((o) => o.optionText)).toEqual(expected.options);
      expect(lastQuestion()?.optionCount).toBe(expected.options.length);
    }
  });
});

describe('monitoring lifecycle', () => {
  const view: QuizView = { question: 'What is a tensor?', options: ['An array', 'A loss'] };

  it('stops reacting after stop, and a new run picks up the current question', async () => {
    const first = monitor();
    first.stop();
    events.length = 0;
    renderQuiz(quiz, view);
    await tick(1000);
    expect(events).toEqual([]);

    monitor();
    expect(types()).toEqual(['DETECTION_STATUS_CHANGED', 'QUESTION_READY']);
  });

  it('drops a batch that was pending when stopped', async () => {
    const run = monitor();
    renderQuiz(quiz, view);
    await Promise.resolve(); // mutation delivered, batch timer running
    run.stop();
    await tick(1000);
    expect(types()).toEqual(['DETECTION_STATUS_CHANGED']);
  });

  it('detects a question while the page changes constantly', async () => {
    monitor();
    renderQuiz(quiz, view);
    for (let i = 0; i < 15; i++) {
      makeNoise(quiz);
      await tick(10); // always inside the quiet period
    }
    expect(types()).toContain('QUESTION_READY');
  });

  it('does not scan when nothing changes', async () => {
    const run = monitor();
    renderQuiz(quiz, view);
    await tick(60_000);
    expect(run.metrics.summary().latency.mutationDetection?.count).toBe(2);
  });

  it('reads options only once they are revealed', async () => {
    renderQuiz(quiz, { question: 'What is a tensor?', hiddenOptions: ['An array', 'A loss'] });
    monitor();
    expect(types().at(-1)).toBe('QUESTION_DETECTED');
    for (const li of quiz.querySelectorAll('li')) li.hidden = false;
    await tick();
    expect(lastQuestion()?.optionCount).toBe(2);
  });

  it('notices content that finishes fading in', async () => {
    renderQuiz(quiz, view);
    quiz.style.opacity = '0';
    monitor();
    expect(types()).toEqual(['DETECTION_STATUS_CHANGED']);
    quiz.style.opacity = '1';
    quiz.dispatchEvent(new Event('transitionend'));
    await tick();
    expect(types().at(-1)).toBe('QUESTION_READY');
  });

  it('survives a page it cannot read, then recovers', async () => {
    const adapter = findAdapter(document);
    if (!adapter) throw new Error('no adapter');
    const broken = vi.spyOn(adapter, 'extractOptions').mockImplementation(() => {
      throw new Error('layout changed');
    });
    renderQuiz(quiz, view);
    monitor();
    expect(types().at(-1)).toBe('DETECTION_ERROR');
    broken.mockRestore();
    makeNoise(quiz);
    await tick();
    expect(types().at(-1)).toBe('QUESTION_READY');
  });

  it('keeps one question id through delayed options and edits', async () => {
    monitor();
    renderQuiz(quiz, { question: 'What is a tensor?' });
    await tick();
    appendOptions(quiz, ['An array', 'A loss', 'A layer']);
    await tick();
    editOption(quiz, 1, 'A metric');
    await tick();
    const ids = events.flatMap((e) => ('question' in e ? [e.question.questionId] : []));
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(1);
  });
});

describe('page support and visible text', () => {
  it('supports only pages an adapter recognises', () => {
    expect(findAdapter(document)?.source).toBe('simulator');
    document.head.innerHTML = '';
    expect(findAdapter(document)).toBeNull();
  });

  it('skips hidden, transparent, clipped and non-content elements', () => {
    quiz.innerHTML =
      'Seen<span style="display:none">a</span><span style="visibility:hidden">b</span>' +
      '<span style="opacity:0">c</span><script>d</script><style>.e{}</style>' +
      '<span style="position:absolute;clip:rect(0px, 0px, 0px, 0px)">f</span>';
    expect(visibleText(quiz).trim()).toBe('Seen');
    quiz.style.display = 'none';
    expect(visibleText(quiz)).toBe('');
  });
});
