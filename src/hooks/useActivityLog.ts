import { useEffect, useRef, useState } from 'react';
import type { SessionSnapshot } from '../session/sessionTypes';
import { onSessionStateChanged } from '../shared/messaging';

export interface ActivityEntry {
  id: string;
  at: number;
  text: string;
}

const MAX_ENTRIES = 20;

/** Describes a real transition between two observed snapshots, if any. */
export function describeChange(prev: SessionSnapshot | null, next: SessionSnapshot): string | null {
  if (!prev) return null;
  if (prev.state !== next.state) {
    switch (next.state) {
      case 'STARTING':
        return 'Session starting';
      case 'ACTIVE':
        return prev.state === 'PAUSED' ? 'Session resumed' : 'Session started';
      case 'PAUSED':
        return 'Session paused';
      case 'STOPPED':
        return 'Session stopped';
      case 'ERROR':
        return next.error ? `Session error: ${next.error}` : 'Session error';
      case 'IDLE':
        return null;
    }
  }
  if (prev.pageStatus !== next.pageStatus && next.pageStatus === 'DISCONNECTED') {
    return 'Tab reloaded or changed; page disconnected';
  }
  return null;
}

/**
 * Activity seen while this view is open (not persisted). It listens to the
 * broadcast stream itself rather than diffing renders, because React may
 * batch several quick transitions into one render and drop the middle ones.
 *
 * @param current the view's latest known snapshot, used as the baseline for
 *   the first broadcast received.
 */
export function useActivityLog(current: SessionSnapshot | null): ActivityEntry[] {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const baseline = useRef<SessionSnapshot | null>(current);

  useEffect(() => {
    baseline.current ??= current;
  }, [current]);

  useEffect(() => {
    let prev: SessionSnapshot | null = null;
    return onSessionStateChanged((next) => {
      const from = prev ?? baseline.current;
      if (from && next.updatedAt < from.updatedAt) return; // stale, out-of-order
      prev = next;
      const text = describeChange(from, next);
      if (!text) return;
      const entry = {
        id: `${next.updatedAt}-${next.state}-${next.pageStatus}`,
        at: next.updatedAt,
        text,
      };
      setEntries((list) => [entry, ...list].slice(0, MAX_ENTRIES));
    });
  }, []);

  return entries;
}
