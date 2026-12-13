import { AppHeader } from '../components/AppHeader';
import { Button } from '../components/Button';
import { ErrorBanner } from '../components/ErrorBanner';
import { SessionCard } from '../components/SessionCard';
import { SessionControls } from '../components/SessionControls';
import { StatusBadge } from '../components/StatusBadge';
import { useDuration } from '../hooks/useDuration';
import { useOpenSidePanel } from '../hooks/useOpenSidePanel';
import { useSession } from '../hooks/useSession';
import { INITIAL_SNAPSHOT } from '../session/sessionTypes';

const closePopup = () => window.close();

export function Popup() {
  const session = useSession();
  const snapshot = session.snapshot ?? INITIAL_SNAPSHOT;
  const durationMs = useDuration(session.snapshot);
  const sidePanel = useOpenSidePanel(closePopup);

  const errorMessage =
    session.error?.message ??
    sidePanel.error ??
    (snapshot.state === 'ERROR' ? snapshot.error : null);

  return (
    <main className="flex flex-col gap-3 p-4">
      <AppHeader>
        <StatusBadge state={snapshot.state} />
      </AppHeader>

      <SessionCard snapshot={snapshot} durationMs={durationMs} />

      {errorMessage && <ErrorBanner message={errorMessage} />}

      <SessionControls session={session} />

      <Button onClick={sidePanel.open} disabled={!sidePanel.ready} className="w-full">
        Open Side Panel
      </Button>

      <p className="text-[11px] leading-relaxed text-slate-400">
        Phase 1 foundation: session controls only. Question detection and answer suggestions are not
        available yet. QuizPilot only accesses the current tab after you start a session.
      </p>
    </main>
  );
}
