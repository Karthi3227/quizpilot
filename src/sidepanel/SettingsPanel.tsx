import { SectionHeader } from '../components/SectionHeader';

const PERMISSIONS: ReadonlyArray<[string, string]> = [
  ['storage', 'Keeps session state for this browser session only.'],
  ['sidePanel', 'Shows this panel.'],
  ['activeTab', 'Temporary access to the current tab, only after you use QuizPilot on it.'],
  ['scripting', 'Adds a small connection-check script to that tab when a session starts.'],
];

export function SettingsPanel() {
  const version = chrome.runtime.getManifest().version;
  return (
    <section
      id="settings-panel"
      aria-labelledby="settings-heading"
      className="rounded-xl bg-navy-800 p-4 ring-1 ring-navy-600 ring-inset"
    >
      <SectionHeader title="Settings" id="settings-heading" />
      <p className="text-sm text-slate-300">No settings can be changed in Phase 1.</p>
      <h3 className="mt-4 mb-1.5 text-xs font-semibold text-slate-400">Permissions in use</h3>
      <dl className="space-y-1.5 text-xs">
        {PERMISSIONS.map(([name, why]) => (
          <div key={name}>
            <dt className="font-mono text-blue-200">{name}</dt>
            <dd className="text-slate-400">{why}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[11px] text-slate-400">
        Version {version}. No data leaves your browser, and no account or API key is used.
      </p>
    </section>
  );
}
