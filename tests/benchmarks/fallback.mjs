/**
 * Measures the automatic cloud fallback in real Chrome with a FAKE Groq that
 * always replies after a fixed time. It shows what QuizPilot itself adds; it
 * says nothing about the speed or accuracy of the real service.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { answerWith, buildWithAccess, fakeGroq, KEY } from '../e2e/fakeGroq.mjs';
import { click, launch, sessionText, sleep, until } from '../e2e/harness.mjs';

const REPLY_MS = 500;
const questions = ['tuning', 'heldout'].flatMap((set) =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `dataset/${set}.json`), 'utf8')),
);
const build = buildWithAccess();
const app = await launch({ dist: build.folder });
let failed = false;
try {
  const page = await app.open(app.simulatorUrl);
  const popup = await app.popup(page);
  await click(popup, 'Start Session');
  await until(
    () => sessionText(popup),
    (t) => /Active.*Connected/.test(t ?? ''),
  );
  await click(popup, 'Open Side Panel');
  const panel = await app.view('sidepanel');
  const groq = await fakeGroq(panel);
  groq.respond = () => answerWith('A', REPLY_MS);
  await click(panel, 'Settings');
  await panel.type('#groq-key', KEY);
  await click(panel, 'Turn on cloud AI');

  // Wall-clock time at which the final answer to the shown question is visible.
  await panel.evaluate(() => {
    globalThis.shown = null;
    new MutationObserver(() => {
      const text = document.querySelector('[data-testid="question-text"]')?.textContent;
      const status = document.querySelector('[aria-label="Answer status"]')?.textContent ?? '';
      const kind = status.startsWith('Local answer found')
        ? 'local'
        : status.startsWith('Groq answer received')
          ? 'cloud'
          : null;
      if (!text || !kind || globalThis.shown?.text === text) return;
      globalThis.shown = { text, kind, at: performance.timeOrigin + performance.now() };
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  const run = async (list) => {
    const times = { local: [], cloud: [] };
    for (const q of list) {
      const start = await page.evaluate((v) => {
        const at = performance.timeOrigin + performance.now();
        window.simulator.render(v);
        return at;
      }, q);
      const shown = await until(
        () => panel.evaluate(() => globalThis.shown),
        (s) => s?.text === q.question,
        4000,
      );
      if (shown?.text === q.question) times[shown.kind].push({ q, ms: shown.at - start });
      else {
        failed = true;
        console.log(`Not answered: ${q.question}`);
      }
      await sleep(30);
    }
    return times;
  };

  const first = await run(questions);
  const sentFirst = groq.requests.length;
  const open = first.cloud.map((x) => x.q);
  const second = await run(open);
  const sentAgain = groq.requests.length - sentFirst;

  const row = (name, list) => {
    const sorted = list.map((x) => x.ms).sort((a, b) => a - b);
    const at = (p) => (sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? NaN).toFixed(1);
    console.log(`| ${name} | ${sorted.length} | ${at(0.5)} | ${at(0.95)} | ${at(0.99)} |`);
  };
  const percent = (n, d) => `${n} of ${d} (${((100 * n) / d).toFixed(1)}%)`;
  console.log(`Fake Groq, fixed reply time ${REPLY_MS} ms. ${await app.browser.version()}\n`);
  console.log('| Page change → answer visible (ms) | Samples | Median | P95 | P99 |');
  console.log('| --- | --- | --- | --- | --- |');
  row('Reliable local answer', first.local);
  row('Groq fallback, including the fake reply time', first.cloud);
  row('Saved Groq answer', second.cloud);
  console.log(`\nQuestions that needed Groq: ${percent(open.length, questions.length)}`);
  console.log(`Requests sent in the first pass: ${sentFirst}`);
  console.log(
    `Saved answers used in a repeat pass: ${percent(open.length - sentAgain, open.length)}`,
  );
  if (sentFirst !== open.length || sentAgain !== 0) failed = true;
} finally {
  await app.close();
  build.remove();
}
process.exit(failed ? 1 : 0);
