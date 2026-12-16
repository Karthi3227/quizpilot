import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
const askButton = () => screen.queryByRole('button', { name: 'Ask Cloud AI' });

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
    expect(askButton()).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(chromeMock.permissions.request).not.toHaveBeenCalled();
  });
});

describe('optional cloud AI in the side panel', () => {
  it('asks Chrome for access, then Groq only on a click', async () => {
    const { detect, turnOn, user } = await start();
    await detect(unknown);
    await turnOn();
    expect(chromeMock.permissions.request).toHaveBeenCalledWith({
      origins: ['https://api.groq.com/*'],
    });
    expect(screen.getByText('Cloud AI (Groq): on')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(groqReply('A'));
    await user.click(askButton() as HTMLElement);
    const cloud = await screen.findByRole('article', { name: 'Cloud AI answer' });
    expect(cloud).toHaveTextContent('AParis');
    expect(cloud).toHaveTextContent('Cloud AI (Groq)');
    expect(cloud).toHaveTextContent('AI-generated, not verified');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(askButton()).not.toBeInTheDocument(); // Answered: no repeat request.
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
    await detect(unknown);
    await turnOn();
    expect(screen.getByRole('alert')).toHaveTextContent('stays off');
    expect(askButton()).not.toBeInTheDocument();
  });

  it('never shows a late reply under a newer question', async () => {
    const { detect, turnOn, user } = await start();
    await detect(unknown);
    await turnOn();
    let finish: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await user.click(askButton() as HTMLElement);
    await detect(mean);
    await act(async () => finish(groqReply('B')));
    expect(screen.queryByRole('article', { name: 'Cloud AI answer' })).not.toBeInTheDocument();
    expect(local()).toHaveTextContent('Numerical');
    await detect(unknown); // Back to the first question: its own reply is still there.
    expect(screen.getByRole('article', { name: 'Cloud AI answer' })).toHaveTextContent('BRome');
  });

  it('cancels requests and erases replies on stop', async () => {
    const { detect, turnOn, user } = await start();
    await detect(unknown);
    await turnOn();
    let signal: AbortSignal | null | undefined;
    fetchMock.mockImplementation((_url, init) => {
      signal = init?.signal;
      return new Promise(() => undefined);
    });
    await user.click(askButton() as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Stop Session' }));
    await waitFor(() => expect(signal?.aborted).toBe(true));
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('forgets a rejected key and explains why', async () => {
    const { detect, turnOn, user } = await start();
    await detect(unknown);
    await turnOn();
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    await user.click(askButton() as HTMLElement);
    expect(await screen.findByRole('alert')).toHaveTextContent('did not accept the API key');
    expect(screen.getByText('Cloud AI (Groq): off')).toBeInTheDocument();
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
