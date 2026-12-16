/** End-to-end checks in real Chrome. Usage: npm run test:e2e */
import { click, launch, sessionText, sleep, until } from './harness.mjs';

let failures = 0;
let passes = 0;
function check(name, passed, detail = '') {
  if (passed) passes++;
  else failures++;
  console.log(
    `${passed ? 'PASS' : 'FAIL'}  ${name}${!passed && detail ? `\n      ${detail}` : ''}`,
  );
}

const STATE_OF_EVENT = {
  QUESTION_DETECTED: 'WAITING_FOR_OPTIONS',
  QUESTION_READY: 'QUESTION_READY',
  QUESTION_UPDATED: 'QUESTION_UPDATED',
  QUESTION_INVALID: 'QUESTION_INVALID',
  DETECTION_STATUS_CHANGED: 'OBSERVING',
};

const chrome_ = await launch();
try {
  const { browser, id, simulatorUrl } = chrome_;

  // ---- Phase 1 behaviour ----------------------------------------------------
  const site = await chrome_.open(simulatorUrl);
  const popup = await chrome_.popup(site);
  const session = (page, pattern) =>
    until(
      () => sessionText(page),
      (t) => pattern.test(t ?? ''),
    );
  check('popup starts inactive', /Inactive/.test(await session(popup, /Inactive/)));
  const warnings = await popup.evaluate(async () =>
    chrome.management.getPermissionWarningsByManifest(await (await fetch('/manifest.json')).text()),
  );
  check('no permission warnings', warnings.length === 0, JSON.stringify(warnings));
  await click(popup, 'Start Session');
  check('session starts', /Active.*Connected/.test(await session(popup, /Active.*Connected/)));
  await click(popup, 'Open Side Panel');
  const panel = await chrome_.view('sidepanel');
  check('side panel shows the same session', /Active/.test(await session(panel, /Active/)));

  // ---- helpers on the side panel --------------------------------------------
  const record = () =>
    panel.evaluate(() => {
      globalThis.states = [];
      globalThis.recorder ??= chrome.runtime.onMessage.addListener((m) => {
        if (m.type === 'DETECTION_SNAPSHOT_CHANGED') globalThis.states.push(m.detection.state);
      });
      globalThis.recorder = true;
    });
  const states = () => panel.evaluate(() => globalThis.states);
  const shown = () =>
    panel.evaluate(() => ({
      status: document.querySelector('[role="status"]')?.innerText.replace(/\s+/g, ' ') ?? '',
      question: document.querySelector('[data-testid="question-text"]')?.textContent ?? null,
      options: [
        ...document.querySelectorAll(
          'section[aria-labelledby="question-heading"] [aria-label="Answer options"] li',
        ),
      ].map((li) => li.lastElementChild.textContent),
      earlier: document.querySelectorAll('[aria-label="Earlier questions"] > li').length,
    }));
  const shows = async (name, accept) => {
    const value = await until(shown, (v) => v && accept(v));
    check(name, Boolean(value && accept(value)), JSON.stringify(value));
  };
  const render = (page, question, options) =>
    page.evaluate((v) => window.simulator.render(v), question ? { question, options } : null);
  const restart = async () => {
    await click(panel, 'Stop Session');
    await session(panel, /Stopped/);
    await click(panel, 'Start Session');
    await session(panel, /Active.*Connected/);
    await until(shown, (v) => /Waiting for question/.test(v?.status));
  };

  // ---- every simulator scenario ---------------------------------------------
  await shows('waits for a question', (v) => /No question detected yet/.test(v.status));
  const scenarios = await site.evaluate(() => window.simulator.scenarios);
  for (const { id: scenario, name, expected } of scenarios) {
    await render(site, null);
    await restart();
    await record();
    await site.evaluate((s) => window.simulator.run(s, 300), scenario);
    const want = expected.events.map((e) => STATE_OF_EVENT[e]);
    await until(states, (s) => s?.length >= want.length, 4000 + (expected.settleMs ?? 0));
    await sleep(250); // Anything extra, such as a duplicate, would arrive now.
    const got = await states();
    const ui = await shown();
    const correct =
      JSON.stringify(got) === JSON.stringify(want) &&
      (expected.question === undefined || ui.question === expected.question) &&
      (expected.options === undefined ||
        JSON.stringify(ui.options) === JSON.stringify(expected.options));
    check(`scenario: ${name}`, correct, JSON.stringify({ want, got, expected, ui }));
  }

  // ---- user control -----------------------------------------------------------
  await render(site, null);
  await restart();
  await render(site, 'What is recall?', ['One', 'Two']);
  await shows('shows a detected question', (v) => v.question === 'What is recall?');
  const untouched = await site.evaluate(() => ({
    checked: document.querySelectorAll('#quiz :checked').length,
    attributes: document.querySelectorAll('[class*="quizpilot"], [id*="quizpilot"]').length,
  }));
  check('page is not changed and nothing is selected', !untouched.checked && !untouched.attributes);

  await click(panel, 'Pause');
  await shows('pause is visible', (v) => /Monitoring paused/.test(v.status));
  await record();
  await render(site, 'What is precision?', ['Three', 'Four']);
  await sleep(600);
  check('nothing is read while paused', (await states()).length === 0);
  await click(panel, 'Resume');
  await shows(
    'resume reads the current question and keeps history',
    (v) => v.question === 'What is precision?' && v.earlier === 1,
  );

  // ---- worker restart ----------------------------------------------------------
  const worker = await (await chrome_.worker()).worker();
  await worker.close();
  await until(async () => !chrome_.isWorkerRunning());
  check('service worker stopped', !chrome_.isWorkerRunning());
  await render(site, 'What is the F1 score?', ['Five', 'Six']);
  await shows(
    'detection wakes the worker and history survives',
    (v) => v.question === 'What is the F1 score?' && v.earlier === 2,
  );

  // ---- reload ------------------------------------------------------------------
  await site.reload();
  await shows('reconnects after a reload', (v) => /Waiting for question/.test(v.status));
  await render(site, 'What is recall?', ['One', 'Two']);
  await shows(
    'a known question after reload is not duplicated in history',
    (v) => v.question === 'What is recall?' && v.earlier === 2,
  );

  // ---- stop --------------------------------------------------------------------
  await click(panel, 'Stop Session');
  await session(panel, /Stopped/);
  await record();
  await render(site, 'What is boosting?', ['Seven', 'Eight']);
  await sleep(600);
  check('nothing is read after stop', (await states()).length === 0);
  const ended = await shown();
  check('stop clears question and history', ended.question === null && ended.earlier === 0);
  const stored = await panel.evaluate(async () =>
    JSON.stringify(await chrome.storage.session.get()),
  );
  check(
    'no question text left in storage',
    !/recall|precision|F1 score|boosting/.test(stored),
    stored,
  );

  // ---- unsupported page ----------------------------------------------------------
  const other = await chrome_.open('https://example.com');
  const otherPopup = await chrome_.popup(other);
  await click(otherPopup, 'Start Session');
  await shows('unsupported page is reported', (v) => /Unsupported page/.test(v.status));
  await other.close();
  check('closing the tab stops the session', /Stopped/.test(await session(panel, /Stopped/)));

  // ---- extension reload ------------------------------------------------------------
  await site.bringToFront();
  await render(site, null);
  await click(await chrome_.popup(site), 'Start Session');
  await session(panel, /Active.*Connected/);
  const admin = await chrome_.open('chrome://extensions');
  const info = await admin.evaluate((i) => chrome.developerPrivate.getExtensionInfo(i), id);
  check(
    'no manifest or runtime errors',
    !info.manifestErrors.length && !info.runtimeErrors.length,
    JSON.stringify([info.manifestErrors, info.runtimeErrors.map((e) => e.message)]),
  );
  // As for anyone using an unpacked extension, reloading needs developer mode.
  await admin.evaluate(async (i) => {
    await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
    await chrome.developerPrivate.reload(i, { failQuietly: true });
  }, id);
  const reloaded = await until(
    () => admin.evaluate((i) => chrome.developerPrivate.getExtensionInfo(i), id),
    (i) => i?.state === 'ENABLED',
  );
  check(
    'extension is enabled after a reload',
    reloaded?.state === 'ENABLED',
    JSON.stringify([reloaded?.state, reloaded?.disableReasons]),
  );
  await sleep(1000);
  await admin.close();
  const popup2 = await chrome_.popup(site);
  check('reloaded extension starts clean', /Inactive/.test(await session(popup2, /Inactive/)));
  await click(popup2, 'Start Session');
  await session(popup2, /Active.*Connected/);
  // The side panel stays open if the window loses focus; a popup does not.
  await click(popup2, 'Open Side Panel');
  const panel2 = await chrome_.view('sidepanel');
  await panel2.evaluate(() => {
    globalThis.states = [];
    chrome.runtime.onMessage.addListener((m) => {
      if (m.type === 'DETECTION_SNAPSHOT_CHANGED') globalThis.states.push(m.detection.state);
    });
  });
  await render(site, 'What is bagging?', ['Nine', 'Ten']);
  await sleep(600);
  const afterReload = await panel2.evaluate(() => globalThis.states);
  check(
    'same page works after an extension reload, without duplicates',
    afterReload.filter((s) => s === 'QUESTION_READY').length === 1,
    JSON.stringify(afterReload),
  );
  console.log(`\nChrome: ${await browser.version()}`);
} catch (err) {
  failures++;
  console.error('FAIL  run aborted:', err);
} finally {
  await chrome_.close();
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
