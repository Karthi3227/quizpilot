import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PageDetectionEvent } from '../../src/session/detectionSession';
import { NO_SESSION } from '../../src/sidepanel/QuestionSection';
import { SidePanel } from '../../src/sidepanel/SidePanel';
import { installChromeMock, type ChromeMock } from '../setup/chromeMock';
import { installFakeBackground } from '../setup/fakeBackground';
import { makeQuestion } from '../setup/questions';

let chromeMock: ChromeMock;

beforeEach(() => {
  chromeMock = installChromeMock();
});

const sessionCard = () => screen.getByRole('region', { name: 'Session' });

describe('Side panel', () => {
  it('shows honest empty states when no session is active', async () => {
    installFakeBackground(chromeMock);
    render(<SidePanel />);
    await within(sessionCard()).findByText('Inactive');

    const question = screen.getByRole('region', { name: 'Current question' });
    expect(within(question).getByText(NO_SESSION)).toBeInTheDocument();
    expect(screen.getByText('No activity yet')).toBeInTheDocument();
    expect(screen.queryByText(/suggested answer|confidence/i)).not.toBeInTheDocument();
  });

  it('starts a session and records real activity', async () => {
    installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<SidePanel />);
    await within(sessionCard()).findByText('Inactive');

    await user.click(screen.getByRole('button', { name: 'Start Session' }));
    await within(sessionCard()).findByText('Active');

    const question = screen.getByRole('region', { name: 'Current question' });
    expect(within(question).queryByText(NO_SESSION)).not.toBeInTheDocument();
    expect(within(question).getByRole('status', { name: 'Detection status' })).toHaveTextContent(
      'Monitoring',
    );

    await user.click(screen.getByRole('button', { name: 'Stop Session' }));
    await within(sessionCard()).findByText('Stopped');

    const entries = within(screen.getByRole('list', { name: 'Session activity' })).getAllByRole(
      'listitem',
    );
    expect(entries.map((li) => li.textContent?.replace(/^[\d:\s.APM]+/i, ''))).toEqual([
      'Session stopped',
      'Session started',
      'Session starting',
    ]);
  });

  it('toggles the settings view with an accessible button', async () => {
    installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<SidePanel />);
    const settings = screen.getByRole('button', { name: 'Settings' });
    expect(settings).toHaveAttribute('aria-expanded', 'false');

    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: 'Settings' });
    for (const permission of ['storage', 'sidePanel', 'activeTab', 'scripting']) {
      expect(within(panel).getByText(permission)).toBeInTheDocument();
    }
    expect(within(panel).getByText(/Version 0\.1\.0/)).toBeInTheDocument();

    await user.click(settings);
    expect(screen.queryByRole('region', { name: 'Settings' })).not.toBeInTheDocument();
  });
});

describe('Side panel — detected questions', () => {
  async function running() {
    const background = installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<SidePanel />);
    await within(sessionCard()).findByText('Inactive');
    await user.click(screen.getByRole('button', { name: 'Start Session' }));
    await within(sessionCard()).findByText('Active');
    const detect = (event: PageDetectionEvent) => act(() => background.detection.apply(event));
    return { ...background, user, detect };
  }
  const status = () => screen.getByRole('status', { name: 'Detection status' });
  const ready = (id: string, text: string, options = ['One', 'Two']): PageDetectionEvent => ({
    type: 'QUESTION_READY',
    question: makeQuestion({ questionId: id, questionText: text }, options),
  });

  it('follows a question from waiting to ready', async () => {
    const { detect } = await running();
    await detect({ type: 'DETECTION_STATUS_CHANGED', state: 'OBSERVING', source: 'simulator' });
    expect(status()).toHaveTextContent('No question detected yet.');

    const waiting = makeQuestion({ detectionStatus: 'WAITING_FOR_OPTIONS' }, []);
    await detect({ type: 'QUESTION_DETECTED', question: waiting });
    expect(status()).toHaveTextContent('Question detected. Waiting for answer options...');
    expect(screen.getByTestId('question-text')).toHaveTextContent('What is ML?');
    expect(screen.queryByRole('list', { name: 'Answer options' })).not.toBeInTheDocument();

    await detect(ready('q1', 'What is ML?', ['Learning from data', 'A database', 'A chip']));
    expect(status()).toHaveTextContent('Question and options extracted successfully.');
    const options = within(screen.getByRole('list', { name: 'Answer options' }));
    expect(options.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'ALearning from data',
      'BA database',
      'CA chip',
    ]);
    expect(screen.getByText('12.3 ms')).toBeInTheDocument();
    expect(screen.queryByText(/correct answer/i)).not.toBeInTheDocument();
  });

  it('shows page text as text, never as markup', async () => {
    const { detect } = await running();
    await detect(ready('q1', '<img src=x onerror=alert(1)> What is ML?'));
    expect(screen.getByTestId('question-text')).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(screen.getByTestId('question-text').querySelector('img')).toBeNull();
  });

  it.each<[PageDetectionEvent, string]>([
    [{ type: 'DETECTION_STATUS_CHANGED', state: 'IDLE', source: null }, 'Unsupported page'],
    [{ type: 'DETECTION_ERROR' }, 'Detection error'],
    [
      { type: 'QUESTION_INVALID', reason: 'OPTIONS_MISSING' },
      'Unable to extract a valid MCQ from this page. No answer options have appeared.',
    ],
  ])('explains $0.type', async (event, text) => {
    const { detect } = await running();
    await detect(event);
    expect(status()).toHaveTextContent(text);
    expect(screen.queryByTestId('question-text')).not.toBeInTheDocument();
  });

  it('lists earlier questions, and clears current and history separately', async () => {
    const { detect, user } = await running();
    await detect(ready('q1', 'First question?'));
    await detect(ready('q2', 'Second question?'));
    await detect(ready('q3', 'Third question?'));
    const earlier = () => screen.queryByRole('list', { name: 'Earlier questions' });
    expect(earlier()).toHaveTextContent(/Second question\?.*First question\?/);
    expect(earlier()).not.toHaveTextContent('Third question?');

    await user.click(screen.getByRole('button', { name: 'Clear current question' }));
    expect(screen.queryByText('Third question?')).not.toBeInTheDocument();
    expect(earlier()).toHaveTextContent('Second question?');

    await user.click(screen.getByRole('button', { name: 'Clear question history' }));
    expect(earlier()).not.toBeInTheDocument();
  });

  it('pauses monitoring visibly and clears everything on stop', async () => {
    const { detect, user, connector, detection } = await running();
    await detect(ready('q1', 'First question?'));
    await detect(ready('q2', 'Second question?'));
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(status()).toHaveTextContent('Monitoring paused');
    expect(connector.pauseDetection).toHaveBeenCalledWith(7);

    await user.click(screen.getByRole('button', { name: 'Stop Session' }));
    expect(await screen.findByText(NO_SESSION)).toBeInTheDocument();
    expect(screen.queryByText(/First question|Second question/)).not.toBeInTheDocument();
    expect(detection.snapshot).toMatchObject({ current: null, history: [], state: 'IDLE' });
  });
});
