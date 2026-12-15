import { SESSION_STORAGE_KEY } from '../shared/constants';
import type { SessionSnapshot } from './sessionTypes';

/**
 * Persists a snapshot in chrome.storage.session: it survives
 * service-worker restarts, is cleared when the browser closes, and by default
 * is readable only by trusted extension contexts (not content scripts).
 */
export function createChromeSessionStore<T = SessionSnapshot>(
  key: string = SESSION_STORAGE_KEY,
  area: chrome.storage.StorageArea = chrome.storage.session,
): { load(): Promise<unknown>; save(snapshot: T): Promise<void> } {
  return {
    async load() {
      const result = await area.get(key);
      return result[key];
    },
    async save(snapshot: T) {
      await area.set({ [key]: snapshot });
    },
  };
}
