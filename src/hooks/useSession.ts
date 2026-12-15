import { useCallback, useEffect, useState } from 'react';
import type { SessionSnapshot } from '../session/sessionTypes';
import type { SessionRequest } from '../shared/messages';
import { onSessionStateChanged, sendRequest } from '../shared/messaging';
import type { ErrorPayload, SessionResponse } from '../shared/types';

export interface SessionApi {
  /** null until the first status reply arrives. */
  snapshot: SessionSnapshot | null;
  error: ErrorPayload | null;
  pending: SessionRequest['type'] | null;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
}

/** Keeps only the newest snapshot, whichever channel (reply or broadcast) delivers it. */
function newer(prev: SessionSnapshot | null, next: SessionSnapshot): SessionSnapshot {
  return prev && prev.updatedAt > next.updatedAt ? prev : next;
}

/**
 * Session state for a UI surface. The service worker is the source of truth:
 * this hook asks for the current status on mount, listens for broadcasts, and
 * sends commands. It never changes state locally.
 */
export function useSession(): SessionApi {
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [error, setError] = useState<ErrorPayload | null>(null);
  const [pending, setPending] = useState<SessionRequest['type'] | null>(null);

  const apply = useCallback((response: SessionResponse) => {
    if (response.ok) setSnapshot((prev) => newer(prev, response.snapshot));
    else setError(response.error);
  }, []);

  const refresh = useCallback(async () => {
    const status = await sendRequest({ type: 'GET_SESSION_STATUS' });
    if (status.ok) setSnapshot((prev) => newer(prev, status.snapshot));
    return status;
  }, []);

  useEffect(() => {
    let alive = true;
    const unsubscribe = onSessionStateChanged((next) => {
      if (alive) setSnapshot((prev) => newer(prev, next));
    });
    void sendRequest({ type: 'GET_SESSION_STATUS' }).then((status) => {
      if (!alive) return;
      if (status.ok) setSnapshot((prev) => newer(prev, status.snapshot));
      else setError(status.error);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const run = useCallback(
    async (message: SessionRequest) => {
      setPending(message.type);
      setError(null);
      try {
        const response = await sendRequest(message);
        apply(response);
        if (!response.ok) await refresh(); // show the real state after a failure
      } finally {
        setPending((p) => (p === message.type ? null : p));
      }
    },
    [apply, refresh],
  );

  const start = useCallback(async () => {
    let tabId: number | undefined;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      tabId = tab?.id;
    } catch {
      tabId = undefined;
    }
    if (tabId === undefined) {
      setError({ code: 'INVALID_ARGUMENT', message: 'No active tab found to start a session on.' });
      return;
    }
    await run({ type: 'START_SESSION', tabId });
  }, [run]);

  const stop = useCallback(() => run({ type: 'STOP_SESSION' }), [run]);
  const pause = useCallback(() => run({ type: 'PAUSE_SESSION' }), [run]);
  const resume = useCallback(() => run({ type: 'RESUME_SESSION' }), [run]);

  return { snapshot, error, pending, start, stop, pause, resume };
}
