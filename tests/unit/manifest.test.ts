/// <reference types="node" />
/** Guards the source manifest; scripts/validate-manifest.mjs checks the built dist/. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8')) as Record<
  string,
  unknown
> & {
  permissions: string[];
  icons: Record<string, string>;
  background: { service_worker: string; type: string };
  action: { default_popup: string };
  side_panel: { default_path: string };
  content_security_policy: { extension_pages: string };
};
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string };

describe('manifest.json', () => {
  it('is Manifest V3 with a version matching package.json', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.version).toBe(pkg.version);
  });

  it('requests exactly the approved permissions and no site access', () => {
    expect([...manifest.permissions].sort()).toEqual([
      'activeTab',
      'scripting',
      'sidePanel',
      'storage',
    ]);
    for (const key of [
      'host_permissions',
      'optional_permissions',
      'content_scripts',
      'externally_connectable',
    ]) {
      expect(manifest).not.toHaveProperty(key);
    }
    expect(manifest.optional_host_permissions).toEqual(['https://api.groq.com/*']);
    expect(JSON.stringify(manifest)).not.toContain('<all_urls>');
  });

  it('keeps a strict extension-page CSP', () => {
    expect(manifest.content_security_policy.extension_pages).toBe(
      "script-src 'self'; object-src 'self'; connect-src 'self' https://api.groq.com",
    );
  });

  it('points entries at the paths the Vite build produces', () => {
    expect(manifest.background).toEqual({
      service_worker: 'background/service-worker.js',
      type: 'module',
    });
    expect(manifest.action.default_popup).toBe('popup/index.html');
    expect(manifest.side_panel.default_path).toBe('sidepanel/index.html');
    expect(existsSync(resolve(root, 'src/popup/index.html'))).toBe(true);
    expect(existsSync(resolve(root, 'src/sidepanel/index.html'))).toBe(true);
  });

  it('references icons that exist in public/', () => {
    for (const path of Object.values(manifest.icons)) {
      expect(existsSync(resolve(root, 'public', path)), path).toBe(true);
    }
  });
});
