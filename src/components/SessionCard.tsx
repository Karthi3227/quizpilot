import type { SessionSnapshot } from '../session/sessionTypes';
import { formatDuration } from '../utils/formatDuration';
import { ActivityIndicator } from './ActivityIndicator';
import { StatusBadge } from './StatusBadge';
import { websiteStatusText } from './sessionText';

interface SessionCardProps {
  snapshot: SessionSnapshot;
  durationMs: number;
}

export function SessionCard({ snapshot, durationMs }: SessionCardProps) {
  const live = snapshot.state === 'ACTIVE' && snapshot.pageStatus === 'CONNECTED';
  return (
    <section
      aria-label="Session"
      className="rounded-xl bg-navy-800 p-4 ring-1 ring-navy-600 ring-inset"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Session
        </span>
        <StatusBadge state={snapshot.state} />
      </div>

      <p className="mt-3 text-xs text-slate-400">Duration</p>
      <p
        className="font-mono text-2xl font-semibold text-slate-100 tabular-nums"
        aria-label={`Session duration ${formatDuration(durationMs)}`}
        data-testid="session-duration"
      >
        {formatDuration(durationMs)}
      </p>

      <div className="mt-3 flex items-start gap-2 border-t border-navy-600 pt-3">
        <span className="mt-1">
          <ActivityIndicator active={live} label={live ? 'Tab connected' : 'Tab not connected'} />
        </span>
        <div>
          <p className="text-xs text-slate-400">Website</p>
          <p className="text-sm text-slate-200" data-testid="website-status">
            {websiteStatusText(snapshot)}
          </p>
        </div>
      </div>
    </section>
  );
}
