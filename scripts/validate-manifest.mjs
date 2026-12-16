// Validates the built extension in dist/: Manifest V3 shape, permission policy,
// that every referenced file exists, and that the content script is import-free.
// Exits non-zero on the first set of failures. Usage: npm run validate:manifest
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(rootDir, process.argv[2] ?? 'dist');

const ALLOWED_PERMISSIONS = new Set(['storage', 'sidePanel', 'activeTab', 'scripting']);
const FORBIDDEN_KEYS = ['host_permissions', 'optional_permissions', 'content_scripts'];
// Asked for only when the user turns cloud AI on.
const OPTIONAL_HOSTS = ['https://api.groq.com/*'];
const CSP = "script-src 'self'; object-src 'self'; connect-src 'self' https://api.groq.com";
const CONTENT_SCRIPT = 'content/content.js';

const errors = [];
const fail = (msg) => errors.push(msg);
const fileExists = (rel) => existsSync(resolve(dist, rel));

const manifestPath = resolve(dist, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error(`✖ ${manifestPath} not found — run npm run build first`);
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (err) {
  console.error(`✖ manifest.json is not valid JSON: ${err.message}`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));

if (manifest.manifest_version !== 3) fail('manifest_version must be 3');
for (const key of ['name', 'version', 'description']) {
  if (typeof manifest[key] !== 'string' || !manifest[key]) fail(`missing "${key}"`);
}
if (manifest.version !== pkg.version) {
  fail(`manifest version ${manifest.version} != package.json version ${pkg.version}`);
}

for (const perm of manifest.permissions ?? []) {
  if (!ALLOWED_PERMISSIONS.has(perm)) fail(`permission "${perm}" is not in the approved list`);
}
for (const key of FORBIDDEN_KEYS) {
  if (key in manifest) fail(`"${key}" must not be declared (no broad site access)`);
}
if (JSON.stringify(manifest).includes('<all_urls>')) fail('"<all_urls>" must not appear');

if (JSON.stringify(manifest.optional_host_permissions) !== JSON.stringify(OPTIONAL_HOSTS)) {
  fail(`optional_host_permissions must be exactly ${OPTIONAL_HOSTS.join(', ')}`);
}

const csp = manifest.content_security_policy?.extension_pages ?? '';
if (csp !== CSP) fail(`unexpected CSP: ${csp}`);

if (manifest.background?.type !== 'module') fail('background.type must be "module"');

const referenced = [
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  manifest.action?.default_popup,
  manifest.background?.service_worker,
  manifest.side_panel?.default_path,
  CONTENT_SCRIPT,
];
for (const rel of referenced) {
  if (!rel) fail('a required entry (popup, service worker or side panel) is missing');
  else if (!fileExists(rel)) fail(`referenced file missing from dist: ${rel}`);
}

// Every script/stylesheet an HTML page loads must exist in dist.
for (const page of [manifest.action?.default_popup, manifest.side_panel?.default_path]) {
  if (!page || !fileExists(page)) continue;
  const html = readFileSync(resolve(dist, page), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:)?\/\//.test(ref)) {
      fail(`${page} loads a remote resource: ${ref}`);
      continue;
    }
    const target = ref.startsWith('/') ? ref.slice(1) : resolve(dirname(resolve(dist, page)), ref);
    if (!existsSync(resolve(dist, target))) fail(`${page} references missing file ${ref}`);
  }
}

if (fileExists(CONTENT_SCRIPT)) {
  const code = readFileSync(resolve(dist, CONTENT_SCRIPT), 'utf8');
  if (/^\s*import[\s{*]|^\s*export\s|import\(|import\.meta/m.test(code)) {
    fail(`${CONTENT_SCRIPT} must be a classic script without ES module syntax`);
  }
}

if (errors.length) {
  console.error('✖ Manifest validation failed:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(
  `✔ Manifest valid: MV3, v${manifest.version}, permissions [${manifest.permissions.join(', ')}], ${referenced.length} referenced files present`,
);
