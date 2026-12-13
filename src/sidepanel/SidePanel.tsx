import { useState } from 'react';
import { AppHeader } from '../components/AppHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { SectionHeader } from '../components/SectionHeader';
import { SessionCard } from '../components/SessionCard';
import { SessionControls } from '../components/SessionControls';
import { useActivityLog } from '../hooks/useActivityLog';
import { useDuration } from '../hooks/useDuration';
import { useSession } from '../hooks/useSession';
import { INITIAL_SNAPSHOT, isSessionRunning } from '../session/sessionTypes';
import { SettingsPanel } from './SettingsPanel';

export const NO_SESSION = 'No active practice session';
export const FUTURE_SUGGESTIONS = 'Question suggestions will appear here in a future phase.';

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

function GearIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4">
      <path
        fillRule="evenodd"
        d="M8.34 1.8A1 1 0 0 1 9.32 1h1.36a1 1 0 0 1 .98.8l.28 1.4a7 7 0 0 1 1.5.87l1.35-.46a1 1 0 0 1 1.18.44l.68 1.18a1 1 0 0 1-.2 1.24l-1.07.94a7 7 0 0 1 0 1.74l1.07.94a1 1 0 0 1 .2 1.24l-.68 1.18a1 1 0 0 1-1.18.44l-1.35-.46a7 7 0 0 1-1.5.87l-.28 1.4a1 1 0 0 1-.98.8H9.32a1 1 0 0 1-.98-.8l-.28-1.4a7 7 0 0 1-1.5-.87l-1.35.46a1 1 0 0 1-1.18-.44l-.68-1.18a1 1 0 0 1 .2-1.24l1.07-.94a7 7 0 0 1 0-1.74l-1.07-.94a1 1 0 0 1-.2-1.24l.68-1.18a1 1 0 0 1 1.18-.44l1.35.46a7 7 0 0 1 1.5-.87l.28-1.4ZM10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function SidePanel() {
  const session = useSession();
  const snapshot = session.snapshot ?? INITIAL_SNAPSHOT;
  const durationMs = useDuration(session.snapshot);
  const activity = useActivityLog(session.snapshot);
  const [showSettings, setShowSettings] = useState(false);
  const running = isSessionRunning(snapshot.state);

  const errorMessage =
    session.error?.message ?? (snapshot.state === 'ERROR' ? snapshot.error : null);

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
      <AppHeader>
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          aria-label="Settings"
          aria-expanded={showSettings}
          aria-controls="settings-panel"
          className={`rounded-lg p-2 ring-1 ring-navy-600 transition ring-inset hover:bg-navy-700 ${showSettings ? 'bg-navy-700 text-white' : 'text-slate-300'}`}
        >
          <GearIcon />
        </button>
      </AppHeader>

      {showSettings && <SettingsPanel />}

      <SessionCard snapshot={snapshot} durationMs={durationMs} />
      {errorMessage && <ErrorBanner message={errorMessage} />}
      <SessionControls session={session} />

      <section aria-labelledby="question-heading">
        <SectionHeader title="Current question" id="question-heading" />
        <EmptyState
          title={running ? 'Session running. Question detection is not available yet.' : NO_SESSION}
          description={FUTURE_SUGGESTIONS}
        />
      </section>

      <section aria-labelledby="activity-heading">
        <SectionHeader title="Activity" id="activity-heading" />
        {activity.length === 0 ? (
          <EmptyState
            title="No activity yet"
            description="Session events from this panel appear here."
          />
        ) : (
          <ol className="space-y-1.5" aria-label="Session activity">
            {activity.map((entry) => (
              <li
                key={entry.id}
                className="flex gap-3 rounded-lg bg-navy-800 px-3 py-2 text-xs ring-1 ring-navy-600 ring-inset"
              >
                <time
                  dateTime={new Date(entry.at).toISOString()}
                  className="shrink-0 font-mono text-slate-400 tabular-nums"
                >
                  {timeFormat.format(entry.at)}
                </time>
                <span className="text-slate-200">{entry.text}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-slate-400">
        Phase 1 foundation. QuizPilot does not read page content and does not send data anywhere.
      </p>
    </main>
  );
}
