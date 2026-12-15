import { describe, expect, it } from 'vitest';
import { websiteStatusText, WAITING_FOR_ENVIRONMENT } from '../../src/components/sessionText';
import { describeChange } from '../../src/hooks/useActivityLog';
import { INITIAL_SNAPSHOT, type SessionSnapshot } from '../../src/session/sessionTypes';
import { formatDuration } from '../../src/utils/formatDuration';

const snap = (patch: Partial<SessionSnapshot>): SessionSnapshot => ({
  ...INITIAL_SNAPSHOT,
  ...patch,
});

describe('formatDuration', () => {
  it.each([
    [0, '00:00:00'],
    [999, '00:00:00'],
    [61_000, '00:01:01'],
    [3_723_000, '01:02:03'],
    [-5, '00:00:00'],
    [360_000_000, '100:00:00'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('websiteStatusText', () => {
  it('waits by default and when stopped', () => {
    expect(websiteStatusText(INITIAL_SNAPSHOT)).toBe(WAITING_FOR_ENVIRONMENT);
    expect(websiteStatusText(snap({ state: 'STOPPED' }))).toBe(WAITING_FOR_ENVIRONMENT);
  });

  it('describes each connection state', () => {
    expect(websiteStatusText(snap({ state: 'STARTING' }))).toMatch(/Connecting/);
    expect(websiteStatusText(snap({ state: 'ACTIVE', pageStatus: 'CONNECTED' }))).toMatch(
      /Connected/,
    );
    expect(websiteStatusText(snap({ state: 'ACTIVE', pageStatus: 'DISCONNECTED' }))).toMatch(
      /reconnect/,
    );
    expect(websiteStatusText(snap({ state: 'ERROR', pageStatus: 'UNSUPPORTED' }))).toMatch(
      /Not connected/,
    );
  });
});

describe('describeChange', () => {
  it('ignores the first snapshot and non-changes', () => {
    expect(describeChange(null, INITIAL_SNAPSHOT)).toBeNull();
    expect(describeChange(INITIAL_SNAPSHOT, snap({ updatedAt: 5 }))).toBeNull();
  });

  it('names lifecycle changes', () => {
    expect(describeChange(snap({ state: 'STARTING' }), snap({ state: 'ACTIVE' }))).toBe(
      'Session started',
    );
    expect(describeChange(snap({ state: 'PAUSED' }), snap({ state: 'ACTIVE' }))).toBe(
      'Session resumed',
    );
    expect(describeChange(snap({ state: 'ACTIVE' }), snap({ state: 'ERROR', error: 'x' }))).toBe(
      'Session error: x',
    );
    expect(
      describeChange(
        snap({ state: 'ACTIVE', pageStatus: 'CONNECTED' }),
        snap({ state: 'ACTIVE', pageStatus: 'DISCONNECTED' }),
      ),
    ).toMatch(/disconnected/);
  });
});
