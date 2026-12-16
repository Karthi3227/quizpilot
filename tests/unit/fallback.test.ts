import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CloudFallback, isReliable, SETTLE_MS } from '../../src/cloud/fallback';
import type { Answer } from '../../src/intelligence/answer';
import { CALIBRATION } from '../../src/intelligence/calibration';
import { AnswerEngine } from '../../src/intelligence/engine';
import { makeQuestion } from '../setup/questions';

const KEY = 'test-key-not-a-real-one';
const fetchMock = vi.fn<typeof fetch>();
const a = makeQuestion({ questionId: 'a', questionText: 'Question A?' });
const b = makeQuestion({ questionId: 'b', questionText: 'Question B?' });

const reply = (optionId = 'A') =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ optionId, explanation: 'x' }) } }],
    }),
  );
const limited = (seconds: number) =>
  new Response('{}', { status: 429, headers: { 'retry-after': String(seconds) } });
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const resultOf = (q: typeof a) => cloud.getState().results[q.questionHash];

let cloud: CloudFallback;
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => reply());
  vi.stubGlobal('fetch', fetchMock);
  cloud = new CloudFallback();
  cloud.setKey(KEY);
});
afterEach(() => {
  cloud.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('isReliable', () => {
  const answer = (patch: Partial<Answer>): Answer => ({
    ...new AnswerEngine().answer(
      makeQuestion({ questionText: 'What is the mean of 1, 2 and 6?' }, ['3', '5']),
    ),
    ...patch,
  });

  it('accepts suggestions with enough measured confidence', () => {
    expect(isReliable(answer({}))).toBe(true);
    for (const confidence of Object.values(CALIBRATION)) {
      expect(isReliable(answer({ confidence }))).toBe(true);
    }
  });

  it.each<[string, Partial<Answer>]>([
    ['low confidence', { confidence: { correct: 7, total: 10 } }],
    ['too few results', { confidence: { correct: 4, total: 4 } }],
    ['no confidence', { confidence: null }],
    ['uncertain', { status: 'UNCERTAIN' }],
    ['unresolved', { status: 'UNRESOLVED' }],
    ['error', { status: 'ERROR' }],
  ])('refuses: %s', (_label, patch) => {
    expect(isReliable(answer(patch))).toBe(false);
  });
});

describe('CloudFallback', () => {
  it('sends a question that needs it once, after it settles', async () => {
    cloud.show(a, true);
    await pass(SETTLE_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();
    await pass(1);
    expect(resultOf(a)).toMatchObject({ ok: true });
    cloud.show({ ...a }, true);
    await pass(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never sends a question with a reliable local answer by itself', async () => {
    cloud.show(a, false);
    await pass(60_000);
    expect(fetchMock).not.toHaveBeenCalled();
    await cloud.ask(); // Only when the user asks.
    expect(resultOf(a)).toMatchObject({ ok: true });
  });

  it('sends nothing without a key, and starts once there is one', async () => {
    cloud.forgetKey();
    cloud.show(a, true);
    await pass(60_000);
    expect(fetchMock).not.toHaveBeenCalled();
    cloud.setKey(KEY);
    await pass(SETTLE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends only the last of several quick changes', async () => {
    const versions = [2, 3, 4].map((n) =>
      makeQuestion({ questionText: 'Same?' }, ['w', 'x', 'y', 'z'].slice(0, n)),
    );
    for (const version of versions) {
      cloud.show(version, true);
      await pass(100);
    }
    await pass(SETTLE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[1]?.body)).toContain('\\"z\\"');
  });

  it('does not repeat a request that is running or answered', async () => {
    let finish: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    cloud.show(a, true);
    await pass(SETTLE_MS);
    void cloud.ask();
    void cloud.ask();
    finish(reply());
    await pass(0);
    await cloud.ask();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reuses a saved answer when a question returns', async () => {
    cloud.show(a, true);
    await pass(SETTLE_MS);
    cloud.show(b, true);
    await pass(SETTLE_MS);
    cloud.show(a, true);
    await pass(SETTLE_MS);
    expect(cloud.getState()).toMatchObject({ sent: 2, reused: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each<[string, () => void]>([
    ['a newer question', () => cloud.show(b, false)],
    ['pause', () => cloud.show(null, false)],
    ['stop', () => cloud.clear()],
    ['turning it off', () => cloud.forgetKey()],
  ])('cancels and ignores a late reply after %s', async (_label, interrupt) => {
    let finish: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    cloud.show(a, true);
    await pass(SETTLE_MS);
    expect(resultOf(a)).toBe('loading');
    interrupt();
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    finish(reply());
    await pass(60_000);
    expect(cloud.getState().results).toEqual({});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not send when interrupted before the question settles', async () => {
    cloud.show(a, true);
    await pass(100);
    cloud.show(null, false);
    await pass(60_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('processes the current question again after resuming', async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => undefined));
    cloud.show(a, true);
    await pass(SETTLE_MS);
    cloud.show(null, false);
    cloud.show(a, true);
    await pass(SETTLE_MS);
    expect(resultOf(a)).toMatchObject({ ok: true });
  });

  it('holds new questions until the rate limit ends, then sends the shown one', async () => {
    fetchMock.mockImplementationOnce(async () => limited(30));
    cloud.show(a, true);
    await pass(SETTLE_MS);
    expect(resultOf(a)).toMatchObject({ ok: false });
    cloud.show(b, true);
    await pass(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resultOf(b)).toMatchObject({
      ok: false,
      message: expect.stringContaining('limit') as string,
    });
    await pass(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(resultOf(b)).toMatchObject({ ok: true });
  });

  it('forgets a rejected key but keeps the explanation', async () => {
    fetchMock.mockImplementation(async () => new Response('{}', { status: 401 }));
    cloud.show(a, true);
    await pass(SETTLE_MS);
    expect(cloud.getState().hasKey).toBe(false);
    expect(resultOf(a)).toMatchObject({ ok: false, isBadKey: true });
    cloud.show(b, true);
    await pass(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the key out of its state', () => {
    expect(JSON.stringify(cloud.getState())).not.toContain(KEY);
  });
});
