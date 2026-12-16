import type { DetectionDescription, Tone } from '../detectionText';

const DOT: Readonly<Record<Tone, string>> = {
  neutral: 'bg-slate-400',
  busy: 'bg-accent-blue animate-pulse',
  good: 'bg-emerald-400',
  warn: 'bg-amber-400',
  bad: 'bg-rose-400',
};

interface StatusProps extends DetectionDescription {
  /** Accessible name: the panel shows more than one status. */
  name: string;
}

export function StatusLine({ name, label, tone, message }: StatusProps) {
  return (
    <div
      role="status"
      aria-label={name}
      className="rounded-xl bg-navy-800 px-4 py-3 ring-1 ring-navy-600 ring-inset"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-slate-100">
        <span aria-hidden="true" className={`size-2 rounded-full ${DOT[tone]}`} />
        {label}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">{message}</p>
    </div>
  );
}
