import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { FUTURE_SUGGESTIONS, NO_SESSION, SidePanel } from '../../src/sidepanel/SidePanel';
import { installChromeMock, type ChromeMock } from '../setup/chromeMock';
import { installFakeBackground } from '../setup/fakeBackground';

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
    expect(within(question).getByText(FUTURE_SUGGESTIONS)).toBeInTheDocument();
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
    expect(within(question).getByText(FUTURE_SUGGESTIONS)).toBeInTheDocument();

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
