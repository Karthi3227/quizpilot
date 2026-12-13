import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Popup } from '../../src/popup/Popup';
import { installChromeMock, type ChromeMock } from '../setup/chromeMock';
import { installFakeBackground } from '../setup/fakeBackground';

let chromeMock: ChromeMock;

beforeEach(() => {
  chromeMock = installChromeMock();
});

const sessionCard = () => screen.getByRole('region', { name: 'Session' });
const startButton = () => screen.getByRole('button', { name: 'Start Session' });
const stopButton = () => screen.getByRole('button', { name: 'Stop Session' });

describe('Popup', () => {
  it('renders the inactive state without any fabricated data', async () => {
    installFakeBackground(chromeMock);
    render(<Popup />);

    expect(screen.getByRole('heading', { name: 'QuizPilot AI' })).toBeInTheDocument();
    expect(await within(sessionCard()).findByText('Inactive')).toBeInTheDocument();
    expect(screen.getByTestId('website-status')).toHaveTextContent(
      'Waiting for supported practice environment',
    );
    expect(screen.getByTestId('session-duration')).toHaveTextContent('00:00:00');
    expect(startButton()).toBeEnabled();
    expect(stopButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(
      screen.getByText(/Question detection and answer suggestions are not available yet/),
    ).toBeInTheDocument();
  });

  it('Start Session sends START_SESSION for the active tab and shows ACTIVE', async () => {
    const { connector } = installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<Popup />);
    await within(sessionCard()).findByText('Inactive');

    await user.click(startButton());

    expect(chromeMock.tabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'START_SESSION',
      tabId: 7,
    });
    expect(connector.connect).toHaveBeenCalledWith(7);
    expect(await within(sessionCard()).findByText('Active')).toBeInTheDocument();
    expect(screen.getByTestId('website-status')).toHaveTextContent('Connected to the session tab');
    expect(startButton()).toBeDisabled();
    expect(stopButton()).toBeEnabled();
  });

  it('Stop Session sends STOP_SESSION and shows STOPPED', async () => {
    const { connector } = installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<Popup />);
    await within(sessionCard()).findByText('Inactive');
    await user.click(startButton());
    await within(sessionCard()).findByText('Active');

    await user.click(stopButton());

    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({ type: 'STOP_SESSION' });
    expect(await within(sessionCard()).findByText('Stopped')).toBeInTheDocument();
    expect(connector.disconnect).toHaveBeenCalledWith(7);
    expect(startButton()).toBeEnabled();
    expect(stopButton()).toBeDisabled();
  });

  it('Pause and Resume toggle the session', async () => {
    installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<Popup />);
    await within(sessionCard()).findByText('Inactive');
    await user.click(startButton());
    await within(sessionCard()).findByText('Active');

    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(await within(sessionCard()).findByText('Paused')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(await within(sessionCard()).findByText('Active')).toBeInTheDocument();
  });

  it('shows the reason when the page cannot be used', async () => {
    installFakeBackground(chromeMock, { ok: false, message: 'This page is blocked.' });
    const user = userEvent.setup();
    render(<Popup />);
    await within(sessionCard()).findByText('Inactive');

    await user.click(startButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('This page is blocked.');
    expect(within(sessionCard()).getByText('Error')).toBeInTheDocument();
    expect(startButton()).toBeEnabled(); // can retry on another tab
  });

  it('reports an unreachable background instead of failing silently', async () => {
    chromeMock.runtime.sendMessage.mockRejectedValue(new Error('Receiving end does not exist.'));
    render(<Popup />);
    expect(await screen.findByRole('alert')).toHaveTextContent('not reachable');
  });

  it('updates when another view changes the session (broadcast)', async () => {
    const { controller } = installFakeBackground(chromeMock);
    render(<Popup />);
    await within(sessionCard()).findByText('Inactive');

    await controller.start(7);
    await controller.activate();
    expect(await within(sessionCard()).findByText('Active')).toBeInTheDocument();
  });

  it('Open Side Panel calls chrome.sidePanel.open for this window, then closes the popup', async () => {
    installFakeBackground(chromeMock);
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(<Popup />);
    const button = screen.getByRole('button', { name: 'Open Side Panel' });
    await vi.waitFor(() => expect(button).toBeEnabled());

    await user.click(button);

    expect(chromeMock.sidePanel.open).toHaveBeenCalledWith({ windowId: 3 });
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
  });

  it('is keyboard operable', async () => {
    installFakeBackground(chromeMock);
    const user = userEvent.setup();
    render(<Popup />);
    await within(sessionCard()).findByText('Inactive');

    await user.tab();
    expect(startButton()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await within(sessionCard()).findByText('Active')).toBeInTheDocument();
  });
});
