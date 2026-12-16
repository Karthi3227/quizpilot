/**
 * Answer engine and cloud checks in real Chrome. Groq is replaced by a fake
 * reply inside the test browser: no request leaves the computer.
 *
 * Chrome's own permission dialog cannot be clicked by a test, so the cloud
 * part uses a temporary copy of the build that already has that access.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { click, launch, sessionText, sleep, until } from './harness.mjs';

const KEY = 'fake-key-for-browser-tests';
let failures = 0;
let passes = 0;
function check(name, passed, detail = '') {
  if (passed) passes++;
  else failures++;
  console.log(
    `${passed ? 'PASS' : 'FAIL'}  ${name}${!passed && detail ? `\n      ${detail}` : ''}`,
  );
}

async function withPanel(options, run) {
  const app = await launch(options);
  try {
    const site = await app.open(app.simulatorUrl);
    const popup = await app.popup(site);
    await click(popup, 'Start Session');
    await until(
      () => sessionText(popup),
      (t) => /Active.*Connected/.test(t ?? ''),
    );
    await click(popup, 'Open Side Panel');
    const panel = await app.view('sidepanel');
    const show = (question, choices) =>
      site.evaluate((v) => window.simulator.render(v), { question, options: choices });
    const card = (label) => () =>
      panel.evaluate(
        (l) => document.querySelector(`article[aria-label="${l}"]`)?.innerText.replace(/\s+/g, ' '),
        label,
      );
    const expects = async (name, label, pattern) => {
      const text = await until(card(label), (t) => pattern.test(t ?? ''));
      check(name, pattern.test(text ?? ''), String(text));
    };
    await run({ app, site, panel, show, card, expects });
  } catch (err) {
    failures++;
    console.error('FAIL  run aborted:', err);
  } finally {
    await app.close();
  }
}

// ---- the unmodified build ----------------------------------------------------
await withPanel({}, async ({ site, panel, show, expects }) => {
  const LOCAL = 'Local answer';
  await show('A model has TP = 40 and FP = 10. What is its precision?', ['0.5', '0.8', '0.4']);
  await expects(
    'numerical answer',
    LOCAL,
    /Suggested answer B 0\.8 .*Method Numerical.*About \d+%/,
  );
  await show('Which of these is an activation function?', ['Adam', 'K-means', 'ReLU']);
  await expects('rule-based answer', LOCAL, /Suggested answer C ReLU .*Method Rule-based/);
  await show('Which method explores a graph level by level using a queue?', [
    'Breadth-first search',
    'Depth-first search',
  ]);
  await expects(
    'knowledge answer with evidence',
    LOCAL,
    /A Breadth-first.*Local knowledge.*Evidence \(1\)/,
  );
  await show('Which of these is an activation function?', ['ReLU', 'Tanh', 'Adam']);
  await expects('several correct options: not sure', LOCAL, /^Not sure/);
  await show('What is the capital of Australia?', ['Sydney', 'Canberra']);
  await expects('unrelated question: no answer', LOCAL, /^No local answer/);

  const untouched = await site.evaluate(() => document.querySelectorAll('#quiz :checked').length);
  check('no option is selected on the page', untouched === 0);
  const access = await panel.evaluate(() =>
    chrome.permissions.contains({ origins: ['https://api.groq.com/*'] }),
  );
  check('no access to Groq by default', access === false);
  const hasButton = await panel.evaluate(() => document.body.innerText.includes('Ask Cloud AI'));
  check('cloud button is hidden by default', !hasButton);
  const blocked = await panel.evaluate(() =>
    fetch('https://example.com/').then(
      () => false,
      () => true,
    ),
  );
  check('extension pages cannot contact other sites', blocked);

  await click(panel, 'Stop Session');
  const stored = await until(
    () => panel.evaluate(async () => JSON.stringify(await chrome.storage.session.get())),
    (t) => !/capital|Canberra/.test(t),
  );
  check('stop erases the question and its answer', !/capital|Canberra/.test(stored), stored);
});

// ---- cloud AI with a fake Groq ---------------------------------------------------
const folder = mkdtempSync(join(tmpdir(), 'quizpilot-cloud-test-'));
cpSync(resolve(import.meta.dirname, '../../dist'), folder, { recursive: true });
const manifestPath = join(folder, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.host_permissions = manifest.optional_host_permissions;
delete manifest.optional_host_permissions;
writeFileSync(manifestPath, JSON.stringify(manifest));

await withPanel({ dist: folder }, async ({ panel, show, card, expects }) => {
  const CLOUD = 'Cloud AI answer';
  const requests = [];
  let respond = () => ({ status: 500, body: '{}' });
  await panel.setRequestInterception(true);
  panel.on('request', (request) => {
    if (!request.url().startsWith('https://')) return void request.continue();
    if (request.method() === 'OPTIONS') return void request.respond({ status: 204 });
    requests.push({ url: request.url(), body: request.postData(), headers: request.headers() });
    const { delay = 0, ...reply } = respond();
    setTimeout(
      () => void request.respond({ contentType: 'application/json', ...reply }).catch(() => {}),
      delay,
    );
  });
  const answer = (optionId, delay) => () => ({
    status: 200,
    delay,
    body: JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ optionId, explanation: 'Fake reply.' }) } }],
    }),
  });

  await show('What is the capital of Australia?', ['Sydney', 'Canberra']);
  await click(panel, 'Settings');
  await panel.type('#groq-key', KEY);
  await click(panel, 'Turn on cloud AI');
  await panel.waitForSelector('::-p-text(Ask Cloud AI)');
  await sleep(300);
  check('turning it on sends nothing', requests.length === 0);

  respond = answer('B');
  await click(panel, 'Ask Cloud AI');
  await expects(
    'cloud answer is labelled',
    CLOUD,
    /B Canberra Fake reply\..*Cloud AI \(Groq\).*not verified/,
  );
  check('one click, one request', requests.length === 1, String(requests.length));
  check(
    'it goes to Groq with the key in the header only',
    requests[0]?.url === 'https://api.groq.com/openai/v1/chat/completions' &&
      requests[0]?.headers.authorization === `Bearer ${KEY}` &&
      !requests[0]?.body.includes(KEY),
  );
  const leaks = await panel.evaluate(async (key) => {
    const stores = [await chrome.storage.session.get(), await chrome.storage.local.get()];
    return (JSON.stringify(stores) + document.documentElement.outerHTML).includes(key);
  }, KEY);
  check('the key is not in storage or the page', !leaks);

  respond = () => ({
    status: 429,
    headers: { 'retry-after': '5', 'access-control-expose-headers': '*' },
    body: '{}',
  });
  await show('What is the capital of Canada?', ['Toronto', 'Ottawa']);
  await until(card('Local answer'), (t) => /No local answer/.test(t ?? ''));
  await click(panel, 'Ask Cloud AI');
  const alert = await until(() =>
    panel.evaluate(() => document.querySelector('[role="alert"]')?.textContent),
  );
  check('rate limit is explained', /rate limit/.test(alert ?? ''), alert);

  respond = answer('A', 800);
  await show('What is the capital of Peru?', ['Lima', 'Cusco']);
  await until(() => panel.evaluate(() => !document.querySelector('[role="alert"]')));
  await click(panel, 'Ask Cloud AI');
  await show('What is the mean of 2, 4 and 6?', ['4', '5']);
  await expects('the newer question is answered locally', 'Local answer', /A 4 .*Numerical/);
  await sleep(1200);
  check('a late cloud reply does not appear under it', (await card(CLOUD)()) === undefined);

  await panel.reload();
  await panel.waitForSelector('[aria-label="Session"]');
  await sleep(400);
  const text = await panel.evaluate(() => document.body.innerText);
  check('reopening the panel forgets the key', !text.includes('Ask Cloud AI'));
});
rmSync(folder, { recursive: true, force: true });

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
