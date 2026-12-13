import { useCallback, useEffect, useState } from 'react';

/**
 * chrome.sidePanel.open() must run synchronously inside the click handler
 * (Chrome requires a user gesture), so the window id is fetched in advance.
 */
export function useOpenSidePanel(onOpened?: () => void) {
  const [windowId, setWindowId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    chrome.windows
      .getCurrent()
      .then((win) => {
        if (alive && win.id !== undefined) setWindowId(win.id);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const open = useCallback(() => {
    if (windowId === null) {
      setError('The browser window is not ready yet. Try again.');
      return;
    }
    setError(null);
    chrome.sidePanel
      .open({ windowId })
      .then(() => onOpened?.())
      .catch(() => setError('Chrome could not open the side panel.'));
  }, [windowId, onOpened]);

  return { open, ready: windowId !== null, error };
}
