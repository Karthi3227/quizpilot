import { isSessionRunning, type SessionSnapshot, type SessionState } from '../session/sessionTypes';

export const STATE_LABEL: Readonly<Record<SessionState, string>> = {
  IDLE: 'Inactive',
  STARTING: 'Starting…',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  STOPPED: 'Stopped',
  ERROR: 'Error',
};

export const WAITING_FOR_ENVIRONMENT = 'Waiting for supported practice environment';

/** Honest, user-facing description of the tab connection. */
export function websiteStatusText(snapshot: SessionSnapshot): string {
  if (snapshot.pageStatus === 'UNSUPPORTED') return 'Not connected to this page';
  if (snapshot.pageStatus === 'DISCONNECTED') {
    return 'The page was reloaded or changed. If it does not reconnect, stop and start the session again.';
  }
  if (snapshot.pageStatus === 'CONNECTED' && isSessionRunning(snapshot.state)) {
    return 'Connected to the session tab';
  }
  if (snapshot.state === 'STARTING') return 'Connecting to the current tab…';
  return WAITING_FOR_ENVIRONMENT;
}
