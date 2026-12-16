/**
 * Measures extraction speed in real Chrome on the local simulator.
 * Usage: npm run benchmark [questions]. Other websites are not measured.
 */
import { readFileSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { click, launch, sessionText, sleep, until } from '../e2e/harness.mjs';

const rounds = Number(process.argv[2] ?? 300);
const TARGETS = {
  mutationDetection: 50,
  questionExtraction: 100,
  optionExtraction: 100,
  normalization: 20,
  endToEnd: 200,
};

/** Nearest-rank percentiles, as in src/detection/metrics.ts. */
function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (p) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
  return {
    count: sorted.length,
    min: at(0),
    median: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: at(1),
  };
}

const app = await launch();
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
  // Wall-clock time at which each question is in the side panel's DOM.
  await panel.evaluate(() => {
    globalThis.seen = {};
    new MutationObserver(() => {
      const text = document.querySelector('[data-testid="question-text"]')?.textContent;
      if (text) globalThis.seen[text] ??= performance.timeOrigin + performance.now();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  const toPanel = [];
  let missed = 0;
  for (let i = 0; i < rounds; i++) {
    const question = `Benchmark question ${i}: which method reduces overfitting?`;
    const shownAt = await page.evaluate(
      (text, n) => {
        const at = performance.timeOrigin + performance.now();
        window.simulator.render({
          question: text,
          options: ['Dropout', 'More layers', 'No validation', `Choice ${n}`],
        });
        return at;
      },
      question,
      i,
    );
    const seenAt = await until(
      () => panel.evaluate((q) => globalThis.seen[q], question),
      Boolean,
      3000,
    );
    if (seenAt) toPanel.push(seenAt - shownAt);
    else missed++;
    await sleep(40);
  }

  const metrics = await panel.evaluate(async () => {
    const { snapshot } = await chrome.runtime.sendMessage({ type: 'GET_SESSION_STATUS' });
    const reply = await chrome.tabs.sendMessage(snapshot.tabId, { type: 'CONTENT_GET_METRICS' });
    return reply.metrics;
  });

  // Every benchmark question through the whole path: page, worker, side panel.
  await panel.evaluate(() => {
    globalThis.answers = {};
    chrome.runtime.onMessage.addListener((m) => {
      const { current, answer } = m.detection ?? {};
      if (current && answer) globalThis.answers[current.questionText] = answer;
    });
  });
  const answerMs = [];
  const score = {};
  for (const set of ['tuning', 'heldout']) {
    const file = resolve(import.meta.dirname, `dataset/${set}.json`);
    const questions = JSON.parse(readFileSync(file, 'utf8'));
    score[set] = { right: 0, wrong: 0, open: 0 };
    for (const q of questions) {
      await page.evaluate((v) => window.simulator.render(v), q);
      const answer = await until(
        () => panel.evaluate((t) => globalThis.answers[t], q.question),
        Boolean,
        3000,
      );
      if (!answer) {
        missed++;
        continue;
      }
      answerMs.push(answer.processingLatencyMs);
      const given = answer.suggestedAnswer;
      score[set][given === null ? 'open' : given === q.answer ? 'right' : 'wrong']++;
    }
  }

  const rows = Object.entries({
    ...metrics.latency,
    pageToSidePanel: summarize(toPanel),
    localAnswer: summarize(answerMs),
  });
  console.log(`Source: local simulator, ${rounds} questions, one at a time`);
  console.log(`${await app.browser.version()}, ${os.version()}, ${os.cpus()[0].model.trim()}\n`);
  console.log(
    '| Measurement (ms) | Samples | Min | Median | P95 | P99 | Max | Target | P95 in target |',
  );
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [name, s] of rows) {
    const target = TARGETS[name];
    const ok = target === undefined || s.p95 < target;
    if (!ok) failed = true;
    const values = [s.min, s.median, s.p95, s.p99, s.max].map((v) => v.toFixed(2));
    console.log(
      `| ${[name, s.count, ...values, target ? `< ${target}` : 'none', target ? (ok ? 'yes' : 'NO') : 'n/a'].join(' | ')} |`,
    );
  }
  console.log(
    `\nExtracted: ${metrics.successful}, failed: ${metrics.failed}, ` +
      `duplicates ignored: ${metrics.duplicates}, not shown in panel: ${missed}`,
  );
  for (const [set, s] of Object.entries(score)) {
    console.log(
      `Answers in Chrome, ${set}: ${s.right} right, ${s.wrong} wrong, ${s.open} left open`,
    );
  }
  if (missed || metrics.failed || metrics.successful !== rounds) failed = true;
} finally {
  await app.close();
}
process.exit(failed ? 1 : 0);
