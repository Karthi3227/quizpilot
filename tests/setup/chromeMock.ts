/**
 * Minimal in-memory stand-in for the chrome.* APIs used by QuizPilot.
 * Only what the code under test touches is implemented.
 */
import { vi } from 'vitest';

type Listener = (...args: never[]) => unknown;

export function createEvent() {
  const listeners = new Set<Listener>();
  return {
    listeners,
    addListener: vi.fn((l: Listener) => void listeners.add(l)),
    removeListener: vi.fn((l: Listener) => void listeners.delete(l)),
    hasListener: (l: Listener) => listeners.has(l),
    /** Calls every listener with the given arguments and returns their results. */
    emit: (...args: unknown[]) =>
      [...listeners].map((l) => (l as (...a: unknown[]) => unknown)(...args)),
  };
}

export function createStorageArea() {
  let data: Record<string, unknown> = {};
  return {
    dump: () => structuredClone(data),
    seed: (items: Record<string, unknown>) => void (data = { ...data, ...structuredClone(items) }),
    get: vi.fn(async (key: string) => (key in data ? { [key]: structuredClone(data[key]) } : {})),
    set: vi.fn(async (items: Record<string, unknown>) => {
      data = { ...data, ...structuredClone(items) };
    }),
    remove: vi.fn(async (key: string) => {
      data = Object.fromEntries(Object.entries(data).filter(([k]) => k !== key));
    }),
  };
}

export const EXTENSION_ID = 'quizpilot-test-id';
export const EXTENSION_ORIGIN = `chrome-extension://${EXTENSION_ID}/`;

/** A sender as seen by the service worker for a message from the popup. */
export const POPUP_SENDER = { id: EXTENSION_ID, url: `${EXTENSION_ORIGIN}popup/index.html` };

export function installChromeMock() {
  const mock = {
    runtime: {
      id: EXTENSION_ID,
      getURL: (path = '') => `${EXTENSION_ORIGIN}${path}`,
      getManifest: () => ({ version: '0.1.0' }),
      sendMessage: vi.fn<(message: unknown) => Promise<unknown>>(async () => undefined),
      onMessage: createEvent(),
      onInstalled: createEvent(),
    },
    storage: { session: createStorageArea() },
    tabs: {
      query: vi.fn(async () => [{ id: 7, windowId: 3, active: true }]),
      sendMessage: vi.fn<(tabId: number, message: unknown) => Promise<unknown>>(async () => ({
        ok: true,
        ready: true,
      })),
      onRemoved: createEvent(),
      onUpdated: createEvent(),
    },
    windows: { getCurrent: vi.fn(async () => ({ id: 3 })) },
    scripting: { executeScript: vi.fn(async () => []) },
    permissions: {
      contains: vi.fn(async () => false),
      request: vi.fn(async () => true),
      remove: vi.fn(async () => true),
    },
    sidePanel: { open: vi.fn(async () => undefined) },
  };
  vi.stubGlobal('chrome', mock);
  return mock;
}

export type ChromeMock = ReturnType<typeof installChromeMock>;
