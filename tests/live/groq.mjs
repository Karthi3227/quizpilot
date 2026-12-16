/**
 * Tests the REAL Groq service with your own key: npm run test:groq
 *
 * Sends only the benchmark questions that the local engine leaves open, about
 * one every 7 seconds to stay within the free limits. The key is typed into a
 * hidden prompt, used in memory, and never saved or printed.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { createServer } from 'vite';

const paceMs = Number(process.argv.find((a) => a.startsWith('--pace='))?.slice(7) ?? 7000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function askHidden(prompt) {
  process.stdout.write(prompt);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = Boolean(process.stdin.isTTY);
  const reader = createInterface({ input: process.stdin, output: silent, terminal });
  return new Promise((done) => {
    reader.on('SIGINT', () => process.exit(130));
    reader.question('', (text) => {
      reader.close();
      console.log();
      done(text.trim());
    });
  });
}

const server = await createServer({
  root: resolve(import.meta.dirname, '../..'),
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});
const { AnswerEngine } = await server.ssrLoadModule('/src/intelligence/engine.ts');
const { isReliable } = await server.ssrLoadModule('/src/cloud/fallback.ts');
const { askGroq, GROQ_MODEL } = await server.ssrLoadModule('/src/cloud/groq.ts');
const { optionLabel } = await server.ssrLoadModule('/src/detection/questionNormalizer.ts');
await server.close();

const engine = new AnswerEngine();
const open = ['tuning', 'heldout'].flatMap((set) =>
  JSON.parse(
    readFileSync(resolve(import.meta.dirname, `../benchmarks/dataset/${set}.json`), 'utf8'),
  )
    .map((q, i) => ({
      ...q,
      set,
      questionId: `${set}-${i}`,
      questionHash: `${set}-${i}`,
      questionText: q.question,
      options: q.options.map((optionText, optionOrder) => ({
        optionId: optionLabel(optionOrder),
        optionText,
        optionOrder,
      })),
    }))
    .filter((q) => !isReliable(engine.answer(q))),
);

console.log(
  `Model ${GROQ_MODEL}. ${open.length} questions, about ${Math.ceil((open.length * paceMs) / 60000)} minutes.`,
);
console.log('Questions and options are sent to Groq. Press Ctrl+C to stop.');
const key = await askHidden('Groq API key (hidden): ');
if (!/^[\x21-\x7e]{20,200}$/.test(key)) {
  console.error('That does not look like an API key.');
  process.exit(1);
}

const done = [];
let failures = 0;
for (const q of open) {
  let result = await askGroq(q, key, new AbortController().signal);
  const waitMs = !result.ok && result.blockedUntil ? result.blockedUntil - Date.now() : 0;
  if (waitMs > 0 && waitMs < 120_000) {
    console.log(`Rate limit: waiting ${Math.ceil(waitMs / 1000)} s.`);
    await sleep(waitMs);
    result = await askGroq(q, key, new AbortController().signal);
  }
  if (result.ok) {
    const given = result.answer.suggestedAnswer;
    const verdict = given === q.answer ? 'right' : given === null ? 'unsure' : 'wrong';
    done.push({ ...q, verdict, ms: result.answer.processingLatencyMs });
    console.log(
      `${verdict.padEnd(6)} ${Math.round(result.answer.processingLatencyMs)} ms  ${q.question}`,
    );
    if (verdict !== 'right') console.log(`       expected: ${q.answer}; given: ${given}`);
  } else {
    failures++;
    console.log(`FAILED ${q.question}\n       ${result.message}`);
    if (result.isBadKey || result.blockedUntil) break; // More requests would fail too.
  }
  await sleep(paceMs);
}

console.log(`\nAnswered ${done.length} of ${open.length}, failed requests: ${failures}`);
for (const set of ['tuning', 'heldout']) {
  const rows = done.filter((x) => x.set === set);
  const real = rows.filter((x) => x.answer !== null);
  const count = (v) => real.filter((x) => x.verdict === v).length;
  const trick = rows.filter((x) => x.answer === null);
  console.log(
    `${set}: ${count('right')} right, ${count('wrong')} wrong, ${count('unsure')} unsure of ${real.length}; ` +
      `unanswerable questions left open: ${trick.filter((x) => x.verdict === 'right').length} of ${trick.length}`,
  );
}
const ms = done.map((x) => x.ms).sort((a, b) => a - b);
const at = (p) => Math.round(ms[Math.max(0, Math.ceil(p * ms.length) - 1)] ?? NaN);
if (ms.length) console.log(`Groq time (ms): median ${at(0.5)}, P95 ${at(0.95)}, max ${at(1)}`);
process.exit(done.length === open.length ? 0 : 1);
