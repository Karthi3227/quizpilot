import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTLE_MS } from '../../src/cloud/fallback';
import type { ExtractedQuestion } from '../../src/detection/detectionTypes';
import { DetectionSession, parseDetectionSnapshot } from '../../src/session/detectionSession';
import { confidenceText } from '../../src/sidepanel/components/AnswerCard';
import { SidePanel } from '../../src/sidepanel/SidePanel';
import { installChromeMock, type ChromeMock } from '../setup/chromeMock';
import { installFakeBackground } from '../setup/fakeBackground';
import { makeQuestion } from '../setup/questions';

const KEY = 'test-key-not-a-real-one';
let chromeMock: ChromeMock;
const fetchMock = vi.fn<typeof fetch>();

const mean = makeQuestion({ questionId: 'q1', questionText: 'What is the mean of 1, 2 and 6?' }, [
  '3',
  '4',
]);
const category = makeQuestion(
  { questionId: 'q2', questionText: 'Which of these is a clustering algorithm?' },
  ['Linear regression', 'K-means'],
);
const unknown = makeQuestion({ questionId: 'q3', questionText: 'What is the capital of France?' }, [
  'Paris',
  'Rome',
]);

const ambiguous = makeQuestion(
  { questionId: 'q4', questionText: 'Which of these is an activation function?' },
  ['ReLU', 'Tanh', 'Adam'],
);

const groqReply = (optionId: string) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ optionId, explanation: 'From Groq.' }) } }],
    }),
  );

beforeEach(() => {
  chromeMock = installChromeMock();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

async function start() {
  const background = installFakeBackground(chromeMock);
  const user = userEvent.setup();
  const view = render(<SidePanel />);
  await screen.findByText('Inactive');
  await user.click(screen.getByRole('button', { name: 'Start Session' }));
  await screen.findByText('Active');
  const detect = (question: ExtractedQuestion) =>
    act(() => background.detection.apply({ type: 'QUESTION_READY', question }));
  const turnOn = async () => {
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.type(screen.getByLabelText('Groq API key'), KEY);
    await user.click(screen.getByRole('button', { name: 'Turn on cloud AI' }));
  };
  return { ...background, ...view, user, detect, turnOn };
}
const local = () => screen.getByRole('article', { name: 'Local answer' });
const status = () => screen.getByRole('status', { name: 'Answer status' });
const cloudAnswer = () => screen.findByRole('article', { name: 'Cloud AI answer' });
/** Longer than the fallback waits before sending. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, SETTLE_MS + 100)));

describe('local answers in the side panel', () => {
  it('shows the suggestion, explanation, method, confidence and time', async () => {
    const { detect } = await start();
    await detect(mean);
    expect(local()).toHaveTextContent('Suggested answerA3');
    expect(local()).toHaveTextContent('Mean = sum / count = 9 / 3 = 3.');
    expect(local()).toHaveTextContent('MethodNumerical');
    expect(local()).toHaveTextContent(/ConfidenceAbout \d+% \(right on \d+ of \d+ similar/);
    expect(local()).toHaveTextContent(/Time\d+\.\d ms/);
  });

  it('shows evidence with its source, and replaces the answer with the question', async () => {
    const { detect } = await start();
    await detect(mean);
    await detect(category);
    expect(local()).toHaveTextContent('BK-means');
    expect(local()).not.toHaveTextContent('Mean = sum');
    expect(within(local()).getByRole('list', { name: 'Evidence', hidden: true })).toHaveTextContent(
      'scikit-learn.org',
    );
  });

  it('says so when it has no answer, without a confidence', async () => {
    const { detect } = await start();
    await detect(unknown);
    expect(local()).toHaveTextContent('No local answer');
    expect(local()).not.toHaveTextContent('Confidence');
  });

  it('never sends anything by itself', async () => {
    const { detect } = await start();
    await detect(unknown);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(chromeMock.permissions.request).not.toHaveBeenCalled();
  });
});

describe('automatic cloud fallback in the side panel', () => {
  it('asks Groq without a click when there is no local answer', async () => {
    const { detect, turnOn } = await start();
    await turnOn();
    expect(chromeMock.permissions.request).toHaveBeenCalledWith({
      origins: ['https://api.groq.com/*'],
    });
    fetchMock.mockResolvedValue(groqReply('A'));
    await detect(unknown);
    expect(status()).toHaveTextContent('Local answer unavailable — contacting Groq…');
    const cloud = await cloudAnswer();
    expect(status()).toHaveTextContent('Groq answer received.');
    expect(cloud).toHaveTextContent('AParis');
    expect(cloud).toHaveTextContent('Cloud AI (Groq)');
    expect(cloud).toHaveTextContent('AI-generated, not verified');
    expect(screen.queryByRole('article', { name: 'Local answer' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks Groq when several options fit', async () => {
    const { detect, turnOn } = await start();
    await turnOn();
    fetchMock.mockResolvedValue(groqReply('UNSURE'));
    await detect(ambiguous);
    expect(local()).toHaveTextContent('Not sure');
    await cloudAnswer();
    expect(status()).toHaveTextContent('Not sure — insufficient evidence.');
  });

  it('shows a reliable local answer without asking Groq, unless the user does', async () => {
    const { detect, turnOn, user } = await start();
    await turnOn();
    await detect(mean);
    expect(status()).toHaveTextContent('Local answer found.');
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValue(groqReply('A'));
    await user.click(screen.getByRole('button', { name: 'Check with Groq' }));
    expect(await cloudAnswer()).toHaveTextContent('A3');
    expect(local()).toHaveTextContent('Numerical');
  });

  it('works without a key, and says how to add one', async () => {
    const { detect } = await start();
    await detect(unknown);
    expect(status()).toHaveTextContent('Not sure — insufficient evidence.');
    expect(status()).toHaveTextContent('add an API key in Settings');
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    await detect(mean);
    expect(local()).toHaveTextContent('Numerical');
  });

  it('does not send a question that is waiting for options', async () => {
    const { detection, turnOn } = await start();
    await turnOn();
    const waiting = makeQuestion({ detectionStatus: 'WAITING_FOR_OPTIONS' }, []);
    await act(() => detection.apply({ type: 'QUESTION_DETECTED', question: waiting }));
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: 'Answer status' })).not.toBeInTheDocument();
  });

  it('explains a failure and offers a retry', async () => {
    const { detect, turnOn, user } = await start();
    await turnOn();
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }));
    await detect(unknown);
    expect(await screen.findByRole('alert')).toHaveTextContent('error 400');
    expect(status()).toHaveTextContent('Cloud request failed.');
    fetchMock.mockResolvedValue(groqReply('A'));
    await user.click(screen.getByRole('button', { name: 'Retry Groq' }));
    expect(await cloudAnswer()).toHaveTextContent('AParis');
  });

  it('keeps the key out of the page, messages and storage', async () => {
    const { turnOn, container } = await start();
    await turnOn();
    expect(container.innerHTML).not.toContain(KEY);
    expect(JSON.stringify(chromeMock.runtime.sendMessage.mock.calls)).not.toContain(KEY);
    expect(JSON.stringify(chromeMock.storage.session.dump())).not.toContain(KEY);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(KEY);
  });

  it('stays off when Chrome access is refused', async () => {
    chromeMock.permissions.request.mockResolvedValue(false);
    const { detect, turnOn } = await start();
    await turnOn();
    expect(screen.getByRole('alert')).toHaveTextContent('stays off');
    await detect(unknown);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never shows a late reply under a newer question, and reuses saved ones', async () => {
    const { detect, turnOn } = await start();
    await turnOn();
    let finish: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await detect(unknown);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await detect(mean);
    await act(async () => finish(groqReply('B')));
    expect(screen.queryByRole('article', { name: 'Cloud AI answer' })).not.toBeInTheDocument();
    expect(local()).toHaveTextContent('Numerical');

    fetchMock.mockResolvedValue(groqReply('A'));
    await detect(unknown);
    expect(await cloudAnswer()).toHaveTextContent('AParis');
    await detect(mean);
    await detect(unknown);
    expect(await cloudAnswer()).toHaveTextContent('AParis');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/2 sent to Groq, 1 saved answer reused/)).toBeInTheDocument();
  });

  it('sends nothing while paused, and continues after resuming', async () => {
    const { detect, turnOn, user } = await start();
    await turnOn();
    fetchMock.mockReturnValueOnce(new Promise(() => undefined));
    await detect(unknown);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(status()).toHaveTextContent('not asked while monitoring is off');

    fetchMock.mockResolvedValue(groqReply('A'));
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(await cloudAnswer()).toHaveTextContent('AParis');
  });

  it('cancels requests and erases replies on stop', async () => {
    const { detect, turnOn, user } = await start();
    await turnOn();
    fetchMock.mockReturnValue(new Promise(() => undefined));
    await detect(unknown);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Stop Session' }));
    await waitFor(() => expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('asks again in a new session instead of using the old reply', async () => {
    const { detect, turnOn, user } = await start();
    await turnOn();
    fetchMock.mockImplementation(async () => groqReply('A'));
    await detect(unknown);
    await cloudAnswer();
    await user.click(screen.getByRole('button', { name: 'Stop Session' }));
    await user.click(await screen.findByRole('button', { name: 'Start Session' }));
    await screen.findByText('Active');
    await detect(unknown);
    await cloudAnswer();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('forgets a rejected key and explains why', async () => {
    const { detect, turnOn } = await start();
    await turnOn();
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    await detect(unknown);
    expect(await screen.findByRole('alert')).toHaveTextContent('did not accept the API key');
    expect(screen.getByText('Cloud AI (Groq): off')).toBeInTheDocument();
    await detect(mean);
    expect(local()).toHaveTextContent('Numerical');
  });

  it('turning it off removes the access and the key', async () => {
    const { turnOn, user } = await start();
    await turnOn();
    await user.click(screen.getByRole('button', { name: 'Turn off and forget key' }));
    expect(chromeMock.permissions.remove).toHaveBeenCalledWith({
      origins: ['https://api.groq.com/*'],
    });
    expect(await screen.findByText('Cloud AI (Groq): off')).toBeInTheDocument();
  });

  it('refuses text that cannot be a key', async () => {
    const { user } = await start();
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.type(screen.getByLabelText('Groq API key'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Turn on cloud AI' }));
    expect(screen.getByRole('alert')).toHaveTextContent('does not look like an API key');
    expect(chromeMock.permissions.request).not.toHaveBeenCalled();
  });
});

describe('answers in the session state', () => {
  const store = { load: async () => undefined, save: async () => undefined };

  it('are removed with the question and not computed for incomplete ones', async () => {
    const { detection } = installFakeBackground(chromeMock);
    await detection.apply({ type: 'QUESTION_READY', question: mean });
    expect(detection.snapshot.answer?.questionHash).toBe(mean.questionHash);
    expect(parseDetectionSnapshot(structuredClone(detection.snapshot))).toEqual(detection.snapshot);
    const waiting = makeQuestion({ detectionStatus: 'WAITING_FOR_OPTIONS' }, []);
    await detection.apply({ type: 'QUESTION_DETECTED', question: waiting });
    expect(detection.snapshot.answer).toBeNull();
    await detection.apply({ type: 'QUESTION_READY', question: mean });
    await detection.clearCurrent();
    expect(detection.snapshot.answer).toBeNull();
  });

  it('are refused when they belong to another question', async () => {
    const { detection } = installFakeBackground(chromeMock);
    await detection.apply({ type: 'QUESTION_READY', question: mean });
    expect(parseDetectionSnapshot({ ...detection.snapshot, current: category })).toBeNull();
  });

  it('are forgotten by the engine on reset', async () => {
    const answerer = { answer: vi.fn(() => null as never), clear: vi.fn() };
    await new DetectionSession(store, undefined, answerer).reset();
    expect(answerer.clear).toHaveBeenCalled();
  });
});

describe('confidenceText', () => {
  it.each([
    [{ correct: 21, total: 22 }, 'About 92% (right on 21 of 22 similar test questions)'],
    [{ correct: 5, total: 5 }, 'About 86% (right on 5 of 5 similar test questions)'],
    [{ correct: 4, total: 4 }, 'Not enough data'],
    [{ correct: 0, total: 0 }, 'Not enough data'],
  ])('%j', (confidence, text) => {
    expect(confidenceText(confidence)).toBe(text);
  });
});
