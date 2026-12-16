import { useCallback, useEffect, useRef, useState } from 'react';
import { askGroq, GROQ_ORIGIN, type CloudResult } from '../cloud/groq';
import type { ExtractedQuestion } from '../detection/detectionTypes';

export interface CloudAi {
  /** Chrome currently allows contact with Groq. */
  isAllowed: boolean;
  hasKey: boolean;
  error: string | null;
  turnOn: (apiKey: string) => Promise<void>;
  turnOff: () => Promise<void>;
  ask: (question: ExtractedQuestion) => Promise<void>;
  /** By question fingerprint, so a reply can never appear under another question. */
  results: Readonly<Record<string, CloudResult | 'loading'>>;
}

/**
 * Optional cloud AI. The key exists only in this ref: it is never stored,
 * logged, or sent to another part of the extension, and is gone when the side
 * panel closes. Results are erased when the session ends.
 */
export function useCloudAi(isSessionRunning: boolean): CloudAi {
  const apiKey = useRef('');
  const requests = useRef(new AbortController());
  const [isAllowed, setIsAllowed] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<CloudAi['results']>({});

  useEffect(() => {
    let isOpen = true;
    void chrome.permissions.contains({ origins: [GROQ_ORIGIN] }).then((allowed) => {
      if (isOpen) setIsAllowed(allowed);
    });
    return () => {
      isOpen = false;
    };
  }, []);

  const eraseResults = useCallback(() => {
    requests.current.abort();
    requests.current = new AbortController();
    setResults({});
  }, []);

  useEffect(() => (isSessionRunning ? eraseResults : undefined), [isSessionRunning, eraseResults]);

  const forgetKey = useCallback(() => {
    apiKey.current = '';
    setHasKey(false);
  }, []);

  const turnOn = useCallback(async (key: string) => {
    const trimmed = key.trim();
    // Printable ASCII only: anything else cannot be a key or a valid header.
    if (!/^[\x21-\x7e]{20,200}$/.test(trimmed)) {
      return setError('That does not look like an API key.');
    }
    // Must run directly from the click, or Chrome refuses to ask.
    const allowed = await chrome.permissions.request({ origins: [GROQ_ORIGIN] }).catch(() => false);
    setIsAllowed(allowed);
    if (!allowed) return setError('Chrome did not allow access to Groq, so cloud AI stays off.');
    apiKey.current = trimmed;
    setHasKey(true);
    setError(null);
  }, []);

  const turnOff = useCallback(async () => {
    forgetKey();
    eraseResults();
    setError(null);
    await chrome.permissions.remove({ origins: [GROQ_ORIGIN] }).catch(() => false);
    setIsAllowed(await chrome.permissions.contains({ origins: [GROQ_ORIGIN] }));
  }, [eraseResults, forgetKey]);

  const ask = useCallback(
    async (question: ExtractedQuestion) => {
      const { signal } = requests.current;
      const hash = question.questionHash;
      if (!apiKey.current) return;
      setResults((all) => ({ ...all, [hash]: 'loading' }));
      const result = await askGroq(question, apiKey.current, signal);
      if (signal.aborted) return;
      if (!result.ok && result.isBadKey) forgetKey();
      setResults((all) => ({ ...all, [hash]: result }));
    },
    [forgetKey],
  );

  return { isAllowed, hasKey, error, turnOn, turnOff, ask, results };
}
