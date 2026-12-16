/**
 * Runs the built extension in an installed Chrome, with a fresh temporary
 * profile, against the local simulator. Never uses your own Chrome profile.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const builtExtension = resolve(root, 'dist');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Polls until `read` returns a value that `accept` likes; returns the last value. */
export async function until(read, accept = Boolean, timeoutMs = 8000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = await read().catch(() => undefined);
    if (accept(value) || Date.now() > end) return value;
    await sleep(40);
  }
}

/**
 * Looks again every 40 ms. waitForSelector only looks again when elements
 * change, so on a still page one early miss would never be corrected.
 */
export async function click(page, name) {
  const button = await until(() => page.$(`::-p-aria([name="${name}"][role="button"])`));
  if (!button) {
    const text = await page.evaluate(() => document.body.innerText).catch(String);
    throw new Error(`No button "${name}". The page shows:\n${text}`);
  }
  await button.click();
}

export async function launch({ dist = builtExtension } = {}) {
  if (!existsSync(resolve(dist, 'manifest.json'))) {
    throw new Error('dist/ is missing. Run "npm run build" first.');
  }
  const server = await createServer({
    configFile: resolve(root, 'vite.simulator.config.ts'),
    logLevel: 'warn',
    // Its own free port, so a simulator you have open is left alone.
    server: { port: 5184, strictPort: false },
  });
  await server.listen();
  const { CHROME_PATH } = process.env;
  let browser;
  try {
    browser = await puppeteer.launch({
      ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
      headless: false,
      enableExtensions: true,
      pipe: true,
      defaultViewport: null,
      args: [
        '--no-first-run',
        // Keep working when other windows cover the test window.
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-features=CalculateNativeWinOcclusion',
      ],
    });
  } catch (err) {
    await server.close();
    throw err;
  }
  const extension = await browser.installExtension(dist);
  const { id } = extension;

  const open = async (url) => {
    const page = await browser.newPage();
    await page.goto(url);
    await page.bringToFront();
    await sleep(300);
    return page;
  };
  const view = async (name) => {
    const target = await browser.waitForTarget((t) => t.url().includes(`${id}/${name}`), {
      timeout: 8000,
    });
    const page = await target.asPage();
    await page.waitForSelector('[aria-label="Session"]');
    return page;
  };

  return {
    browser,
    extension,
    id,
    simulatorUrl: server.resolvedUrls.local[0],
    open,
    view,
    /** Clicks the toolbar icon on a page and returns the popup. */
    async popup(page) {
      const isOpen = () => browser.targets().some((t) => t.url().includes(`${id}/popup`));
      // Focusing the page closes a popup that is still open.
      await page.bringToFront();
      await until(async () => !isOpen(), Boolean, 3000);
      await extension.triggerAction(page);
      return view('popup');
    },
    worker: () =>
      browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes(id), {
        timeout: 8000,
      }),
    isWorkerRunning: () =>
      browser.targets().some((t) => t.type() === 'service_worker' && t.url().includes(id)),
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

export const sessionText = (page) =>
  page.evaluate(() =>
    document.querySelector('[aria-label="Session"]').innerText.replace(/\s+/g, ' '),
  );
