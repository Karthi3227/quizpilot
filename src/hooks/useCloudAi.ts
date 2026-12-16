import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { CloudFallback, type CloudState } from '../cloud/fallback';
import { GROQ_ORIGIN } from '../cloud/groq';
import type { ExtractedQuestion } from '../detection/detectionTypes';

export interface CloudAi extends CloudState {
  /** Chrome currently allows contact with Groq. */
  isAllowed: boolean;
  error: string | null;
  turnOn: (apiKey: string) => Promise<void>;
  turnOff: () => Promise<void>;
  show: (question: ExtractedQuestion | null, isNeeded: boolean) => void;
  ask: () => Promise<void>;
}

/**
 * Optional cloud AI. The key exists only in this panel's memory: it is never
 * stored, logged, or sent to another part of the extension, and is gone when
 * the side panel closes. Replies are erased when the session ends.
 */
export function useCloudAi(sessionId: string | null): CloudAi {
  const [fallback] = useState(() => new CloudFallback());
  const state = useSyncExternalStore(fallback.subscribe, fallback.getState);
  const [isAllowed, setIsAllowed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isOpen = true;
    void chrome.permissions.contains({ origins: [GROQ_ORIGIN] }).then((allowed) => {
      if (isOpen) setIsAllowed(allowed);
    });
    return () => {
      isOpen = false;
    };
  }, []);

  useEffect(() => () => fallback.clear(), [fallback, sessionId]);

  const turnOn = useCallback(
    async (key: string) => {
      const trimmed = key.trim();
      // Printable ASCII only: anything else cannot be a key or a valid header.
      if (!/^[\x21-\x7e]{20,200}$/.test(trimmed)) {
        return setError('That does not look like an API key.');
      }
      // Must run directly from the click, or Chrome refuses to ask.
      const allowed = await chrome.permissions
        .request({ origins: [GROQ_ORIGIN] })
        .catch(() => false);
      setIsAllowed(allowed);
      if (!allowed) return setError('Chrome did not allow access to Groq, so cloud AI stays off.');
      fallback.setKey(trimmed);
      setError(null);
    },
    [fallback],
  );

  const turnOff = useCallback(async () => {
    fallback.forgetKey();
    setError(null);
    await chrome.permissions.remove({ origins: [GROQ_ORIGIN] }).catch(() => false);
    setIsAllowed(await chrome.permissions.contains({ origins: [GROQ_ORIGIN] }));
  }, [fallback]);

  return {
    ...state,
    isAllowed,
    error,
    turnOn,
    turnOff,
    show: useCallback((question, isNeeded) => fallback.show(question, isNeeded), [fallback]),
    ask: useCallback(() => fallback.ask(), [fallback]),
  };
}
