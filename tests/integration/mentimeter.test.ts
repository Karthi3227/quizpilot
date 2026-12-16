import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MentimeterAdapter } from '../../src/content/adapters/mentimeterAdapter';
import { CLOSE_SETTLE_MS, DetectionRunner } from '../../src/content/detectionRunner';
import type { DetectorEvent } from '../../src/detection/questionDetector';
import { menti } from '../setup/mentimeter';

const adapter = new MentimeterAdapter();
const PLANETS = ['Uranus', 'The moon', 'Jupiter', 'Saturnus'];
const ASK = 'Name the seventh planet from the sun';
let events: DetectorEvent[];
let runner: DetectionRunner;

const show = async (html: string, ms = 200) => {
  document.body.innerHTML = html;
  await vi.advanceTimersByTimeAsync(ms);
};
const closed = CLOSE_SETTLE_MS + 200;
const summary = () =>
  events.map((e) =>
    e.type === 'DETECTION_STATUS_CHANGED'
      ? e.state
      : 'question' in e
        ? e.question.questionText
        : e.type,
  );

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '';
  document.body.innerHTML = menti.lobby;
  events = [];
  runner = new DetectionRunner({ adapter, emit: (e) => events.push(e) });
  runner.start();
});
afterEach(() => {
  runner.stop();
  vi.useRealTimers();
});

describe('MentimeterAdapter', () => {
  it.each([
    ['www.menti.com', true],
    ['menti.com', true],
    ['www.mentimeter.com', false],
    ['menti.com.example.org', false],
    ['localhost', false],
  ])('supports %s: %s', (hostname, expected) => {
    expect(adapter.isSupportedPage({ location: { hostname } } as Document)).toBe(expected);
  });

  it('says only that a question is open, and reports it after it closes', async () => {
    await show(menti.loading(ASK));
    await show(menti.question(ASK, PLANETS), 10_000);
    expect(summary()).toEqual(['OBSERVING', 'QUESTION_OPEN']);
    expect(JSON.stringify(events)).not.toMatch(/planet|Uranus/);

    await show(menti.loading(ASK), closed);
    expect(summary()).toEqual(['OBSERVING', 'QUESTION_OPEN', ASK]);
    const last = events.at(-1);
    expect(last).toMatchObject({ type: 'QUESTION_READY', question: { source: 'mentimeter' } });
    expect(last && 'question' in last && last.question.options.map((o) => o.optionText)).toEqual(
      PLANETS,
    );
  });

  it('keeps the closed question until the next one opens', async () => {
    await show(menti.question(ASK, PLANETS));
    await show(menti.result, closed);
    await show(menti.leaderboard, 5000);
    expect(summary().at(-1)).toBe(ASK);
    await show(menti.question('Next?', ['a', 'b']));
    expect(summary().slice(-2)).toEqual([ASK, 'QUESTION_OPEN']);
    await show(menti.leaderboard, closed);
    expect(summary().at(-1)).toBe('Next?');
  });

  it('does not treat a brief re-render as closing', async () => {
    await show(menti.question(ASK, PLANETS));
    await show(menti.loading(ASK), CLOSE_SETTLE_MS - 100);
    await show(menti.question(ASK, PLANETS), 5000);
    expect(summary()).toEqual(['OBSERVING', 'QUESTION_OPEN']);
  });

  it('keeps all options when they leave one by one', async () => {
    await show(menti.question(ASK, PLANETS));
    await show(menti.question(ASK, PLANETS.slice(0, 1)), 3000);
    expect(summary().at(-1)).toBe('QUESTION_OPEN');
    await show(menti.result, closed);
    expect(events.at(-1)).toMatchObject({ question: { optionCount: 4 } });
  });

  it('reports nothing when joining after the time ran out', async () => {
    await show(menti.result, closed);
    await show(menti.leaderboard, closed);
    expect(summary()).toEqual(['OBSERVING']);
  });

  it('drops the open question on stop', async () => {
    await show(menti.question(ASK, PLANETS));
    await show(menti.result, 100);
    runner.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(summary()).toEqual(['OBSERVING', 'QUESTION_OPEN']);
  });
});
