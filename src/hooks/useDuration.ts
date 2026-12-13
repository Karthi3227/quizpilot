import { useEffect, useState } from 'react';
import { getSessionDurationMs, type SessionSnapshot } from '../session/sessionTypes';
import { DURATION_TICK_MS } from '../shared/constants';

/**
 * Live session duration. Only ACTIVE sessions depend on the current time; for
 * every other state the duration is fixed by the snapshot's timestamps, so the
 * clock ticks only while ACTIVE.
 */
export function useDuration(snapshot: SessionSnapshot | null): number {
  const [now, setNow] = useState(() => Date.now());
  const ticking = snapshot?.state === 'ACTIVE';
  const version = snapshot?.updatedAt;

  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0); // refresh immediately after (re)activation
    const id = setInterval(tick, DURATION_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ticking, version]);

  return snapshot ? getSessionDurationMs(snapshot, now) : 0;
}
