/** Small live indicator; the pulse is disabled for reduced-motion users via globals.css. */
export function ActivityIndicator({ active, label }: { active: boolean; label: string }) {
  return (
    <span className="relative inline-flex size-2.5" role="img" aria-label={label}>
      {active && (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/60" />
      )}
      <span
        className={`relative inline-flex size-2.5 rounded-full ${active ? 'bg-emerald-400' : 'bg-slate-500'}`}
      />
    </span>
  );
}
