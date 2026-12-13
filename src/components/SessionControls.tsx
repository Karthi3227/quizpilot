import type { SessionApi } from '../hooks/useSession';
import { Button } from './Button';

/** Start / Pause-Resume / Stop, enabled strictly by the current state. */
export function SessionControls({ session }: { session: SessionApi }) {
  const { snapshot, pending, start, stop, pause, resume } = session;
  const state = snapshot?.state ?? 'IDLE';
  const loading = snapshot === null;
  const running = state === 'STARTING' || state === 'ACTIVE' || state === 'PAUSED';
  const busy = pending !== null;

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] gap-2" role="group" aria-label="Session controls">
      <Button
        variant="primary"
        onClick={() => void start()}
        disabled={loading || running || busy}
        busy={pending === 'START_SESSION'}
      >
        Start Session
      </Button>
      {state === 'PAUSED' ? (
        <Button onClick={() => void resume()} disabled={busy} busy={pending === 'RESUME_SESSION'}>
          Resume
        </Button>
      ) : (
        <Button
          onClick={() => void pause()}
          disabled={state !== 'ACTIVE' || busy}
          busy={pending === 'PAUSE_SESSION'}
        >
          Pause
        </Button>
      )}
      <Button
        variant="danger"
        onClick={() => void stop()}
        // Stop stays available while a start is still connecting.
        disabled={!running || (busy && pending !== 'START_SESSION')}
        busy={pending === 'STOP_SESSION'}
      >
        Stop Session
      </Button>
    </div>
  );
}
