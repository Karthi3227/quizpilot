/**
 * Measures extraction speed in real Chrome on the local simulator.
 * Usage: npm run benchmark [questions]. Other websites are not measured.
 */
import os from 'node:os';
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

  const rows = Object.entries({ ...metrics.latency, pageToSidePanel: summarize(toPanel) });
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
  if (missed || metrics.failed || metrics.successful !== rounds) failed = true;
} finally {
  await app.close();
}
process.exit(failed ? 1 : 0);
