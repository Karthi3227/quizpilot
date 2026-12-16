// Checks that each cited page exists and mentions the concept it is cited for.
// This supports a review; it does not prove that a statement is correct.
// Needs internet access. Usage: node scripts/check-sources.mjs
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});
const { CONCEPTS } = await server.ssrLoadModule('/src/intelligence/knowledge/index.ts');
const { nameKey } = await server.ssrLoadModule('/src/intelligence/text.ts');
await server.close();

const questions = ['tuning', 'heldout'].flatMap((set) =>
  JSON.parse(readFileSync(resolve(root, `tests/benchmarks/dataset/${set}.json`), 'utf8')),
);
const urls = [...new Set([...CONCEPTS, ...questions].map((c) => c.source).filter(Boolean))];

const pages = new Map();
async function load(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, {
        // Without this, some sites return a machine-translated page at random.
        headers: { 'Accept-Language': 'en' },
        signal: AbortSignal.timeout(30000),
      });
      if (response.ok) {
        const html = await response.text();
        const text = html
          .replace(/<\/?su[bp]>/g, '')
          .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
          .replace(/<[^>]+>/g, ' ');
        return pages.set(
          url,
          ` ${nameKey(
            text
              .replace(/\(\s*\)/g, ' ')
              .replace(/&#39;|&#x27;|&rsquo;/g, "'")
              .replace(/&\w+;/g, ' '),
          )} `,
        );
      }
      if (response.status === 404) break;
    } catch {
      // Retried below.
    }
    await new Promise((r) => setTimeout(r, 3000 * attempt));
  }
  pages.set(url, null);
}
const queue = [...urls];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let url = queue.shift(); url; url = queue.shift()) await load(url);
  }),
);

const missingPages = urls.filter((url) => pages.get(url) === null);
const unmentioned = CONCEPTS.filter((c) => {
  const page = pages.get(c.source);
  return page && !c.names.some((name) => page.includes(` ${nameKey(name).replace(/ call$/, '')} `));
});
console.log(`${urls.length} pages cited, ${missingPages.length} could not be opened`);
for (const url of missingPages) console.log(`  ${url}`);
console.log(`${CONCEPTS.length} concepts, ${unmentioned.length} not named on their cited page`);
for (const c of unmentioned) console.log(`  ${c.term}: ${c.source}`);
process.exit(missingPages.length + unmentioned.length ? 1 : 0);
