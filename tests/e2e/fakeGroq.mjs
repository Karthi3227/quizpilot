/**
 * Replaces Groq inside the test browser: no request leaves the computer.
 *
 * Chrome's own permission dialog cannot be clicked by a test, so this uses a
 * temporary copy of the build that already has access to Groq.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const KEY = 'fake-key-for-browser-tests';

export function buildWithAccess() {
  const folder = mkdtempSync(join(tmpdir(), 'quizpilot-cloud-test-'));
  cpSync(resolve(import.meta.dirname, '../../dist'), folder, { recursive: true });
  const path = join(folder, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(path, JSON.stringify(manifest));
  return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

export const answerWith = (optionId, delay = 0) => ({
  status: 200,
  delay,
  body: JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ optionId, explanation: 'Fake reply.' }) } }],
  }),
});

/** Set `respond` to decide the replies; `requests` lists what was sent. */
export async function fakeGroq(panel) {
  const groq = { requests: [], respond: () => ({ status: 500, body: '{}' }) };
  await panel.setRequestInterception(true);
  panel.on('request', (request) => {
    if (!request.url().startsWith('https://')) return void request.continue();
    if (request.method() === 'OPTIONS') return void request.respond({ status: 204 });
    groq.requests.push({
      url: request.url(),
      body: request.postData(),
      headers: request.headers(),
    });
    const { delay = 0, ...reply } = groq.respond();
    setTimeout(
      () => void request.respond({ contentType: 'application/json', ...reply }).catch(() => {}),
      delay,
    );
  });
  return groq;
}
