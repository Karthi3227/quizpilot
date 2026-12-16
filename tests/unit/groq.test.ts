import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askGroq, buildRequest } from '../../src/cloud/groq';
import { makeQuestion } from '../setup/questions';

const KEY = 'test-key-not-a-real-one';
const question = makeQuestion();
const fetchMock = vi.fn<typeof fetch>();

const reply = (content: unknown, init?: ResponseInit) =>
  new Response(
    JSON.stringify({
      choices: [
        { message: { content: typeof content === 'string' ? content : JSON.stringify(content) } },
      ],
    }),
    init,
  );
const ask = (signal = new AbortController().signal, timeoutMs?: number) =>
  askGroq(question, KEY, signal, timeoutMs);
/** Like the real fetch: waits until cancelled. */
const hang: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('askGroq (mock server)', () => {
  it('returns a validated suggestion, without claiming a confidence', async () => {
    fetchMock.mockResolvedValue(reply({ optionId: 'A', explanation: ' It learns from data. ' }));
    const result = await ask();
    expect(result).toMatchObject({
      ok: true,
      answer: {
        questionHash: question.questionHash,
        status: 'SUGGESTED',
        suggestedOptionId: 'A',
        suggestedAnswer: 'Learning from data',
        explanation: 'It learns from data.',
        reasoningMethod: 'CLOUD',
        confidence: null,
      },
    });
  });

  it('sends only the question, its options and the instruction, to Groq only', async () => {
    fetchMock.mockResolvedValue(reply({ optionId: 'A', explanation: 'x' }));
    await ask();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init).toMatchObject({
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    });
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${KEY}` });
    const body = String(init?.body);
    for (const secret of [KEY, question.questionId, question.questionHash, 'simulator']) {
      expect(body).not.toContain(secret);
    }
    const sent = JSON.parse(buildRequest(question).messages[1]?.content ?? '') as object;
    expect(sent).toEqual({
      question: 'What is ML?',
      options: [
        { id: 'A', text: 'Learning from data' },
        { id: 'B', text: 'A database' },
      ],
    });
  });

  it('accepts that the model is unsure', async () => {
    fetchMock.mockResolvedValue(reply({ optionId: 'UNSURE', explanation: 'Both fit.' }));
    expect(await ask()).toMatchObject({
      ok: true,
      answer: { status: 'UNCERTAIN', suggestedOptionId: null, suggestedAnswer: null },
    });
  });

  it.each<[string, () => Response]>([
    ['an option that does not exist', () => reply({ optionId: 'Z', explanation: 'x' })],
    ['a missing explanation', () => reply({ optionId: 'A' })],
    ['plain text', () => reply('The answer is A')],
    ['an empty object', () => new Response('{}')],
    ['a null body', () => new Response('null')],
  ])('ignores %s', async (_label, response) => {
    fetchMock.mockResolvedValue(response());
    expect(await ask()).toMatchObject({
      ok: false,
      message: expect.stringContaining('unusable') as string,
    });
  });

  it.each<[number, string, Record<string, string>]>([
    [401, 'did not accept the API key', {}],
    [403, 'not allowed', {}],
    [429, 'Try again in 8 seconds', { 'retry-after': '7.2' }],
    [429, 'Try again later', {}],
    [400, 'error 400', {}],
    [503, 'not available right now', {}],
  ])('explains status %i', async (status, text, headers) => {
    fetchMock.mockResolvedValue(
      new Response(`{"error":{"message":"${KEY}"}}`, { status, headers }),
    );
    const result = await ask();
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining(text) as string });
    expect(JSON.stringify(result)).not.toContain(KEY);
    expect(fetchMock).toHaveBeenCalledTimes(1); // No automatic retry.
  });

  it('explains being offline and an unreadable reply', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await ask()).toMatchObject({
      ok: false,
      message: expect.stringContaining('reached') as string,
    });
    fetchMock.mockResolvedValueOnce(new Response('<html>'));
    expect(await ask()).toMatchObject({
      ok: false,
      message: expect.stringContaining('unreadable') as string,
    });
  });

  it('gives up after the time limit', async () => {
    fetchMock.mockImplementation(hang);
    expect(await ask(undefined, 20)).toMatchObject({
      message: expect.stringContaining('too long') as string,
    });
  });

  it('stops when cancelled', async () => {
    fetchMock.mockImplementation(hang);
    const controller = new AbortController();
    const result = ask(controller.signal);
    controller.abort();
    expect(await result).toMatchObject({ message: 'The request was cancelled.' });
  });
});
