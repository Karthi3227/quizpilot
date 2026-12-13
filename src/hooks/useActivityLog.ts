import { useState } from 'react';
import type { SessionSnapshot } from '../session/sessionTypes';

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
 * Activity seen while this view is open (not persisted). Uses React's
 * "adjust state while rendering" pattern instead of an effect.
 */
export function useActivityLog(snapshot: SessionSnapshot | null): ActivityEntry[] {
  const [prev, setPrev] = useState<SessionSnapshot | null>(snapshot);
  const [entries, setEntries] = useState<ActivityEntry[]>([]);

  if (snapshot !== prev) {
    setPrev(snapshot);
    const text = snapshot ? describeChange(prev, snapshot) : null;
    if (snapshot && text) {
      const entry = { id: `${snapshot.updatedAt}-${snapshot.state}`, at: snapshot.updatedAt, text };
      setEntries((list) => [entry, ...list].slice(0, MAX_ENTRIES));
    }
  }
  return entries;
}
