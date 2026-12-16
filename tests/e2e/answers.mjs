/** Answer engine and automatic cloud fallback in real Chrome, with a fake Groq. */
import { answerWith, buildWithAccess, fakeGroq, KEY } from './fakeGroq.mjs';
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
  const isOff = await panel.evaluate(() => !document.body.innerText.includes('with Groq'));
  check('cloud AI is off by default', isOff);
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

// ---- automatic cloud fallback with a fake Groq ------------------------------------
const build = buildWithAccess();
await withPanel({ dist: build.folder }, async ({ site, panel, show, card, expects }) => {
  const LOCAL = 'Local answer';
  const CLOUD = 'Cloud AI answer';
  const groq = await fakeGroq(panel);
  const { requests } = groq;
  const status = () =>
    panel.evaluate(() => document.querySelector('[aria-label="Answer status"]')?.textContent);
  const expectStatus = async (name, pattern) => {
    const text = await until(status, (v) => pattern.test(v ?? ''));
    check(name, pattern.test(text ?? ''), String(text));
  };

  await show('What is the capital of Australia?', ['Sydney', 'Canberra']);
  await until(card(LOCAL), (v) => /No local answer/.test(v ?? ''));
  await sleep(600);
  check('nothing is sent without a key', requests.length === 0);

  groq.respond = () => answerWith('B', 300);
  await click(panel, 'Settings');
  await panel.type('#groq-key', KEY);
  await click(panel, 'Turn on cloud AI');
  await expectStatus('contacting Groq is shown', /contacting Groq/);
  await expects(
    'an unresolved question is answered without a click',
    CLOUD,
    /B Canberra Fake reply\..*Cloud AI \(Groq\).*not verified/,
  );
  await expectStatus('the reply is announced', /Groq answer received/);
  check('one question, one request', requests.length === 1, String(requests.length));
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

  await show('What is the mean of 2, 4 and 6?', ['4', '5']);
  await expectStatus('a reliable local answer is announced', /Local answer found/);
  await sleep(600);
  check('a reliable local answer sends nothing', requests.length === 1, String(requests.length));

  await show('Which of these is an activation function?', ['ReLU', 'Tanh', 'Adam']);
  await expects('an ambiguous question goes to Groq', CLOUD, /B Tanh/);
  check('that took one more request', requests.length === 2, String(requests.length));

  await show('What is the capital of Australia?', ['Sydney', 'Canberra']);
  await expects('a returning question shows its saved answer', CLOUD, /B Canberra/);
  await sleep(600);
  check('the saved answer sends nothing', requests.length === 2, String(requests.length));

  groq.respond = () => ({
    status: 429,
    headers: { 'retry-after': '30', 'access-control-expose-headers': '*' },
    body: '{}',
  });
  await show('What is the capital of Canada?', ['Toronto', 'Ottawa']);
  await expectStatus('a rate limit is explained', /Cloud request failed/);
  await show('What is the capital of Kenya?', ['Nairobi', 'Mombasa']);
  await sleep(800);
  check('no automatic requests during the limit', requests.length === 3, String(requests.length));
  groq.respond = () => answerWith('A');
  await click(panel, 'Retry Groq');
  await expects('a manual retry works', CLOUD, /A Nairobi/);

  // Entering the key again lifts the wait, so the remaining checks can run.
  await click(panel, 'Turn off and forget key');
  await panel.waitForSelector('#groq-key');
  await panel.type('#groq-key', KEY);
  await panel.evaluate(() => {
    // The temporary build has fixed access, so Chrome cannot grant or remove it.
    chrome.permissions.request = async () => true;
  });
  await click(panel, 'Turn on cloud AI');
  await panel.waitForSelector('::-p-text(Turn off and forget key)');

  groq.respond = () => answerWith('A', 800);
  let before = requests.length;
  await show('What is the capital of Peru?', ['Lima', 'Cusco']);
  await until(async () => requests.length > before);
  await show('What is the mean of 3, 5 and 7?', ['4', '5']);
  await expects('the newer question is answered locally', LOCAL, /B 5 .*Numerical/);
  await sleep(1200);
  check('a late reply does not appear under it', (await card(CLOUD)()) === undefined);

  before = requests.length;
  await show('What is the capital of Chile?', ['Santiago', 'Arica']);
  await until(async () => requests.length > before);
  await click(panel, 'Pause');
  await sleep(1200);
  check('pause cancels the request', (await card(CLOUD)()) === undefined);
  check('pause sends nothing new', requests.length === before + 1);
  await click(panel, 'Resume');
  await expects('resume answers the current question', CLOUD, /A Santiago/);

  before = requests.length;
  await show('What is the capital of Norway?', ['Oslo', 'Bergen']);
  await until(async () => requests.length > before);
  await click(panel, 'Stop Session');
  await sleep(1200);
  const left = await panel.evaluate(() => document.querySelectorAll('article').length);
  check('stop erases all answers and ignores the late reply', left === 0, String(left));
  check('stop sends nothing new', requests.length === before + 1);
  const selected = await site.evaluate(() => document.querySelectorAll('#quiz :checked').length);
  check('still no option is selected on the page', selected === 0);

  await panel.reload();
  await panel.waitForSelector('[aria-label="Session"]');
  await click(panel, 'Settings');
  const hasForm = await until(() => panel.evaluate(() => !!document.querySelector('#groq-key')));
  check('reopening the panel forgets the key', hasForm === true);
});
build.remove();

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
