import type { ReactNode } from 'react';

export function SectionHeader({
  title,
  id,
  action,
}: {
  title: string;
  id?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 id={id} className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
        {title}
      </h2>
      {action}
    </div>
  );
}
