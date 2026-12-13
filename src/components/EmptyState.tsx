export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-navy-600 bg-navy-900/60 px-4 py-6 text-center">
      <p className="text-sm font-medium text-slate-300">{title}</p>
      {description && <p className="mt-1 text-xs leading-relaxed text-slate-400">{description}</p>}
    </div>
  );
}
