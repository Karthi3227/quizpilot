import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canDetectionTransition,
  DETECTION_STATES,
  type ExtractedQuestion,
} from '../../src/detection/detectionTypes';
import { DetectionMetrics } from '../../src/detection/metrics';
import { QuestionDetector, type DetectorEvent } from '../../src/detection/questionDetector';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup(known: ExtractedQuestion[] = []) {
  const events: DetectorEvent[] = [];
  const metrics = new DetectionMetrics();
  let n = 0;
  const detector = new QuestionDetector({
    source: 'simulator',
    emit: (e) => events.push(e),
    known,
    metrics,
    createId: () => `q${++n}`,
  });
  detector.start();
  events.length = 0;
  return {
    detector,
    metrics,
    show: (questionText: string, options: string[] = [], hasTextInput = false) =>
      detector.process({ questionText, options, hasTextInput }),
    /** Events since the last call, as "TYPE id [options]" or "TYPE reason". */
    take: () =>
      events.splice(0).map((e) => {
        if ('question' in e) {
          return `${e.type} ${e.question.questionId} [${e.question.options.map((o) => o.optionText).join()}]`;
        }
        return 'reason' in e ? `${e.type} ${e.reason}` : e.type;
      }),
    events,
  };
}

describe('QuestionDetector', () => {
  it('waits for options, then becomes ready with the same id', () => {
    const { detector, show, take } = setup();
    show('What is ML?');
    expect(detector.state).toBe('WAITING_FOR_OPTIONS');
    expect(take()).toEqual(['QUESTION_DETECTED q1 []']);
    show('What is ML?', ['a', 'b']);
    expect(detector.state).toBe('QUESTION_READY');
    expect(take()).toEqual(['QUESTION_READY q1 [a,b]']);
  });

  it('goes straight to ready when everything appears together', () => {
    const { show, take } = setup();
    show('What is ML?', ['a', 'b', 'c']);
    expect(take()).toEqual(['QUESTION_READY q1 [a,b,c]']);
  });

  it('stays silent for repeated identical content and counts it', () => {
    const { show, take, metrics } = setup();
    show('What is ML?', ['a', 'b']);
    take();
    show('What is ML?', ['a', 'b']);
    show(' What  is ML? ', ['a', 'b']);
    expect(take()).toEqual([]);
    expect(metrics.duplicates).toBe(2);
    expect(metrics.successful).toBe(1);
  });

  it('reports an edited option as an update, and a new question as new', () => {
    const { show, take } = setup();
    show('What is ML?', ['a', 'b', 'c']);
    show('What is ML?', ['a', 'b', 'd']);
    show('What is DL?', ['a', 'b', 'd']);
    expect(take()).toEqual([
      'QUESTION_READY q1 [a,b,c]',
      'QUESTION_UPDATED q1 [a,b,d]',
      'QUESTION_READY q2 [a,b,d]',
    ]);
  });

  it('reuses the id when a question disappears and returns', () => {
    const { detector, show, take } = setup();
    show('What is ML?', ['a', 'b']);
    detector.process(null);
    show('What is ML?', ['a', 'b']);
    expect(take()).toEqual([
      'QUESTION_READY q1 [a,b]',
      'DETECTION_STATUS_CHANGED',
      'QUESTION_READY q1 [a,b]',
    ]);
  });

  it('keeps ids across a restart when seeded with known questions', () => {
    const first = setup();
    first.show('What is ML?', ['a', 'b']);
    const event = first.events[0];
    const question = event && 'question' in event ? event.question : null;
    const second = setup(question ? [{ ...question, questionId: 'old' }] : []);
    second.show('What is ML?', ['a', 'b']);
    expect(second.take()).toEqual(['QUESTION_READY old [a,b]']);
  });

  it('ignores content that is invalid only briefly', () => {
    const { show, take } = setup();
    show('', ['a', 'b']);
    vi.advanceTimersByTime(200);
    show('What is ML?', ['a', 'b']);
    vi.advanceTimersByTime(5000);
    expect(take()).toEqual(['QUESTION_READY q1 [a,b]']);
  });

  it('reports lasting invalid content once, then recovers', () => {
    const { show, take, metrics } = setup();
    show('', ['a', 'b']);
    vi.advanceTimersByTime(200);
    show('', ['a', 'c']); // still invalid: the clock must not restart
    vi.advanceTimersByTime(100);
    show('', ['a', 'b']);
    vi.advanceTimersByTime(1000);
    expect(take()).toEqual(['QUESTION_INVALID EMPTY_QUESTION']);
    expect(metrics.failed).toBe(1);
    show('What is ML?', ['a', 'b']);
    expect(take()).toEqual(['QUESTION_READY q1 [a,b]']);
  });

  it('reports options that never arrive, without flapping, and accepts them late', () => {
    const { show, take } = setup();
    show('What is ML?');
    vi.advanceTimersByTime(10_000);
    show('What is ML?');
    show('What is ML?');
    vi.advanceTimersByTime(20_000);
    expect(take()).toEqual(['QUESTION_DETECTED q1 []', 'QUESTION_INVALID OPTIONS_MISSING']);
    show('What is ML?', ['a', 'b']);
    expect(take()).toEqual(['QUESTION_READY q1 [a,b]']);
  });

  it('keeps the options time limit after a brief invalid render', () => {
    const { show, take } = setup();
    show('What is ML?');
    show('', ['a', 'b']);
    show('What is ML?');
    vi.advanceTimersByTime(5000);
    expect(take()).toEqual(['QUESTION_DETECTED q1 []']);
    vi.advanceTimersByTime(5000);
    expect(take()).toEqual(['QUESTION_INVALID OPTIONS_MISSING']);
  });

  it('rejects typed-answer questions', () => {
    const { show, take } = setup();
    show('Explain ML', [], true);
    vi.advanceTimersByTime(300);
    expect(take()).toEqual(['QUESTION_INVALID NOT_MULTIPLE_CHOICE']);
  });

  it('reports a page error once and recovers', () => {
    const { detector, show, take } = setup();
    show('What is ML?', ['a', 'b']);
    detector.fail();
    detector.fail();
    show('What is ML?', ['a', 'b']);
    expect(take()).toEqual([
      'QUESTION_READY q1 [a,b]',
      'DETECTION_ERROR',
      'QUESTION_READY q1 [a,b]',
    ]);
  });

  it('emits nothing after stop, including pending timers', () => {
    const { detector, show, take } = setup();
    show('What is ML?');
    take();
    detector.stop();
    show('What is DL?', ['a', 'b']);
    vi.advanceTimersByTime(20_000);
    expect(detector.state).toBe('STOPPED');
    expect(take()).toEqual([]);
  });

  it('measures latency from the page change', () => {
    let t = 100;
    const events: DetectorEvent[] = [];
    const detector = new QuestionDetector({
      source: 'simulator',
      emit: (e) => events.push(e),
      perf: () => t,
      now: () => 5000,
    });
    detector.start();
    t = 142.26;
    detector.process(
      { questionText: 'What is ML?', options: ['a', 'b'], hasTextInput: false },
      100,
    );
    expect(events[1]).toMatchObject({
      question: { extractionLatencyMs: 42.3, detectedAt: 5000, extractedAt: 5000, optionCount: 2 },
    });
  });
});

describe('detection transitions', () => {
  it('can stop from every live state, and only restart from STOPPED', () => {
    for (const state of DETECTION_STATES) {
      expect(canDetectionTransition(state, 'STOPPED')).toBe(state !== 'STOPPED');
    }
    expect(canDetectionTransition('STOPPED', 'QUESTION_READY')).toBe(false);
    expect(canDetectionTransition('OBSERVING', 'QUESTION_READY')).toBe(false);
    expect(canDetectionTransition('WAITING_FOR_OPTIONS', 'QUESTION_UPDATED')).toBe(false);
  });
});
