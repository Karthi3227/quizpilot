/**
 * Scores the local answer engine on the benchmark questions.
 *
 *   node tests/benchmarks/intelligence.mjs              tuning questions, with details
 *   node tests/benchmarks/intelligence.mjs --calibrate  also rewrites calibration.json
 *   node tests/benchmarks/intelligence.mjs --heldout    final score on held-out questions
 *
 * Never change the engine because of a held-out result: that would make the
 * held-out score meaningless.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const isHeldOut = process.argv.includes('--heldout');
const name = isHeldOut ? 'heldout' : 'tuning';
const questions = JSON.parse(
  readFileSync(resolve(import.meta.dirname, `dataset/${name}.json`), 'utf8'),
);

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});
const { reason } = await server.ssrLoadModule('/src/intelligence/engine.ts');

const percent = (n, d) => (d ? `${((100 * n) / d).toFixed(1)}%` : 'n/a');
const results = questions.map((q) => {
  const r = reason(q.question, q.options);
  const given = r.index === null ? null : q.options[r.index];
  return { ...q, r, given, isRight: given !== null && given === q.answer };
});

const answerable = results.filter((x) => x.answer !== null);
const impossible = results.filter((x) => x.answer === null);
const suggested = (list) => list.filter((x) => x.given !== null);
const right = (list) => list.filter((x) => x.isRight);

function table(title, list, keyOf) {
  console.log(
    `\n| ${title} | Questions | Right | Wrong | Not answered |\n| --- | --- | --- | --- | --- |`,
  );
  for (const key of [...new Set(list.map(keyOf))].sort()) {
    const rows = list.filter((x) => keyOf(x) === key);
    const ok = right(rows).length;
    const wrong = suggested(rows).length - ok;
    console.log(`| ${key} | ${rows.length} | ${ok} | ${wrong} | ${rows.length - ok - wrong} |`);
  }
}

console.log(
  `Set: ${name}. ${answerable.length} answerable and ${impossible.length} unanswerable questions.`,
);
const ok = right(answerable).length;
const tried = suggested(answerable).length;
console.log(`Right: ${ok} of ${answerable.length} (${percent(ok, answerable.length)})`);
console.log(`Wrong: ${tried - ok} (${percent(tried - ok, answerable.length)})`);
console.log(
  `Not answered: ${answerable.length - tried} (${percent(answerable.length - tried, answerable.length)})`,
);
console.log(`Right when it suggests an answer: ${ok} of ${tried} (${percent(ok, tried)})`);
console.log(
  `Unanswerable questions correctly left open: ${impossible.length - suggested(impossible).length} of ${impossible.length}`,
);
table('Subject', answerable, (x) => x.subject);
table('Difficulty', answerable, (x) => x.difficulty);
const bucket = (x) => `${x.r.method}:${x.r.strength}`;
table('Method', suggested(results), bucket);

// Retrieval: is the expected concept among the evidence of knowledge and rule answers?
const withEvidence = suggested(answerable).filter((x) => x.r.method !== 'NUMERICAL');
console.log(
  `\nSuggestions with supporting evidence shown: ${withEvidence.filter((x) => x.r.evidence.length > 0).length} of ${withEvidence.length}`,
);

// Retrieval alone: is the concept that answers the question among the best matches?
const { KnowledgeIndex } = await server.ssrLoadModule('/src/intelligence/retrieval.ts');
const index = new KnowledgeIndex();
const named = answerable.filter((x) => index.find(x.answer));
const foundWithin = (n) =>
  named.filter((x) => index.search(x.question, n).some((r) => r.concept === index.find(x.answer)))
    .length;
console.log(
  `Retrieval, for the ${named.length} questions whose answer is a concept: first match ${foundWithin(1)}, within three ${foundWithin(3)}`,
);

const { CALIBRATION } = await server.ssrLoadModule('/src/intelligence/calibration.ts');
if (isHeldOut) {
  console.log(
    '\n| Confidence group | Predicted from tuning | Measured on held-out |\n| --- | --- | --- |',
  );
  for (const key of [...new Set(suggested(results).map(bucket))].sort()) {
    const rows = suggested(results).filter((x) => bucket(x) === key);
    const c = CALIBRATION[key];
    console.log(
      `| ${key} | ${c ? `${c.correct} of ${c.total}` : 'none'} | ${right(rows).length} of ${rows.length} |`,
    );
  }
}

// Latency: the first call also builds the index.
const samples = [];
for (let round = 0; round < 20; round++) {
  for (const q of questions) {
    const t = performance.now();
    reason(q.question, q.options);
    samples.push(performance.now() - t);
  }
}
samples.sort((a, b) => a - b);
const at = (p) => samples[Math.max(0, Math.ceil(p * samples.length) - 1)].toFixed(3);
console.log(
  `\nLatency in Node (ms), ${samples.length} runs: median ${at(0.5)}, P95 ${at(0.95)}, P99 ${at(0.99)}, max ${at(1)}`,
);

if (isHeldOut || process.argv.includes('--details')) {
  console.log('\nNot right:');
  for (const x of results.filter((x) => (x.answer === null ? x.given !== null : !x.isRight))) {
    console.log(
      `- [${x.r.method}:${x.r.strength} ${x.r.status}] ${x.question}\n    expected: ${x.answer}; given: ${x.given}`,
    );
  }
}

if (process.argv.includes('--calibrate') && !isHeldOut) {
  const counts = {};
  for (const x of suggested(results)) {
    const entry = (counts[bucket(x)] ??= { correct: 0, total: 0 });
    entry.total++;
    if (x.isRight) entry.correct++;
  }
  writeFileSync(
    resolve(root, 'src/intelligence/calibration.json'),
    `${JSON.stringify(counts, null, 2)}\n`,
  );
  console.log('\ncalibration.json updated');
}
await server.close();
