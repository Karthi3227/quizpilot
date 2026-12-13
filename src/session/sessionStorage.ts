import { SESSION_STORAGE_KEY } from '../shared/constants';
import type { SessionStore } from './sessionTypes';

/**
 * Persists the session snapshot in chrome.storage.session: it survives
 * service-worker restarts, is cleared when the browser closes, and by default
 * is readable only by trusted extension contexts (not content scripts).
 */
export function createChromeSessionStore(
  key: string = SESSION_STORAGE_KEY,
  area: chrome.storage.StorageArea = chrome.storage.session,
): SessionStore {
  return {
    async load() {
      const result = await area.get(key);
      return result[key];
    },
    async save(snapshot) {
      await area.set({ [key]: snapshot });
    },
  };
}
