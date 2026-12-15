import { useCallback, useEffect, useState } from 'react';
import { INITIAL_DETECTION, type DetectionSnapshot } from '../session/detectionSession';
import type { DetectionRequest } from '../shared/messages';
import { onDetectionChanged, sendDetectionRequest } from '../shared/messaging';

export interface DetectionApi {
  detection: DetectionSnapshot;
  error: string | null;
  clearCurrent: () => Promise<void>;
  clearHistory: () => Promise<void>;
}

const newer = (prev: DetectionSnapshot, next: DetectionSnapshot) =>
  prev.revision > next.revision ? prev : next;

/** Detection results as held by the service worker. Never changes them locally. */
export function useDetection(): DetectionApi {
  const [detection, setDetection] = useState(INITIAL_DETECTION);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(async (type: DetectionRequest['type']) => {
    const response = await sendDetectionRequest({ type });
    if (!response.ok) return setError(response.error.message);
    const next = response.detection;
    setError(null);
    if (next) setDetection((prev) => newer(prev, next));
  }, []);

  useEffect(() => {
    const unsubscribe = onDetectionChanged((next) => setDetection((prev) => newer(prev, next)));
    const first = setTimeout(() => void request('GET_CURRENT_QUESTION'), 0);
    return () => {
      clearTimeout(first);
      unsubscribe();
    };
  }, [request]);

  return {
    detection,
    error,
    clearCurrent: useCallback(() => request('CLEAR_CURRENT_QUESTION'), [request]),
    clearHistory: useCallback(() => request('CLEAR_QUESTION_HISTORY'), [request]),
  };
}
