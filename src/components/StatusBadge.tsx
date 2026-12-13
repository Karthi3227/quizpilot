import type { SessionState } from '../session/sessionTypes';
import { STATE_LABEL } from './sessionText';

const TONE: Readonly<Record<SessionState, string>> = {
  IDLE: 'bg-slate-500/15 text-slate-300 ring-slate-400/30',
  STARTING: 'bg-accent-blue/15 text-blue-200 ring-accent-blue/40',
  ACTIVE: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/40',
  PAUSED: 'bg-amber-500/15 text-amber-300 ring-amber-400/40',
  STOPPED: 'bg-slate-500/15 text-slate-300 ring-slate-400/30',
  ERROR: 'bg-rose-500/15 text-rose-300 ring-rose-400/40',
};

const DOT: Readonly<Record<SessionState, string>> = {
  IDLE: 'bg-slate-400',
  STARTING: 'bg-accent-blue animate-pulse',
  ACTIVE: 'bg-emerald-400',
  PAUSED: 'bg-amber-400',
  STOPPED: 'bg-slate-400',
  ERROR: 'bg-rose-400',
};

export function StatusBadge({ state }: { state: SessionState }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[state]}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${DOT[state]}`} />
      <span>
        <span className="sr-only">Session status: </span>
        {STATE_LABEL[state]}
      </span>
    </span>
  );
}
