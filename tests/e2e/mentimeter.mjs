/**
 * Mentimeter support in real Chrome, on a local copy of the slide's structure
 * served under Mentimeter's address. The real site is never contacted.
 * Needs Node 22.18+ (imports a TypeScript file).
 */
import { menti } from '../setup/mentimeter.ts';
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

const build = buildWithAccess();
const app = await launch({ dist: build.folder });
try {
  const page = await app.browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    const isPage = r.url() === 'https://www.menti.com/test';
    void (isPage
      ? r.respond({ contentType: 'text/html; charset=utf-8', body: `<body>${menti.lobby}</body>` })
      : r.abort());
  });
  await page.goto('https://www.menti.com/test');
  await page.evaluate(() => {
    globalThis.taps = 0;
    document.addEventListener('click', () => globalThis.taps++, true);
  });
  const show = (html) => page.evaluate((h) => void (document.body.innerHTML = h), html);

  const popup = await app.popup(page);
  await click(popup, 'Start Session');
  await until(
    () => sessionText(popup),
    (t) => /Active.*Connected/.test(t ?? ''),
  );
  await click(popup, 'Open Side Panel');
  const panel = await app.view('sidepanel');
  const groq = await fakeGroq(panel);
  groq.respond = () => answerWith('A');
  await click(panel, 'Settings');
  await panel.type('#groq-key', KEY);
  await click(panel, 'Turn on cloud AI');
  const text = () => panel.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  const expects = async (name, pattern) => {
    const seen = await until(text, (t) => pattern.test(t ?? ''));
    check(name, pattern.test(seen ?? ''), String(seen).slice(0, 900));
  };

  await expects('the page is supported', /Waiting for question/);
  await show(
    menti.question('Name the seventh planet from the sun', ['Uranus', 'Jupiter', 'Saturnus']),
  );
  await expects('an open question is announced', /Timed question open/);
  await sleep(1500);
  const open = await text();
  const stored = await panel.evaluate(async () =>
    JSON.stringify(await chrome.storage.session.get()),
  );
  check('its content is not shown or stored', !/planet|Uranus/.test(open + stored));
  check('nothing is sent to Groq while it is open', groq.requests.length === 0);

  await show(menti.result);
  await expects('the question appears after it closes', /Name the seventh planet/);
  await expects('Groq then answers it', /Suggested answer A Uranus/);
  check('with one request', groq.requests.length === 1, String(groq.requests.length));

  await show(menti.leaderboard);
  await sleep(800);
  await expects('the answer stays during the leaderboard', /Suggested answer A Uranus/);

  await show(
    menti.question('Which of these is an activation function?', ['Adam', 'K-means', 'ReLU']),
  );
  await expects('the next question is held again', /Timed question open/);
  await show(menti.result);
  await expects('and answered locally after it closes', /Suggested answer C ReLU .*Rule-based/);
  check('without another request', groq.requests.length === 1, String(groq.requests.length));
  check('the page was never clicked', (await page.evaluate(() => globalThis.taps)) === 0);

  await click(panel, 'Stop Session');
  await expects('stop erases everything', /No active practice session/);
  check('no question is left', !/planet|ReLU/.test(await text()));
} catch (err) {
  failures++;
  console.error('FAIL  run aborted:', err);
} finally {
  await app.close();
  build.remove();
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
