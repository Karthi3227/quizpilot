import type { ReactNode } from 'react';
import { EXTENSION_NAME } from '../shared/constants';

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <img src="/icons/icon32.png" alt="" width={28} height={28} className="rounded-lg" />
        <div>
          <h1 className="text-base leading-tight font-semibold text-white">{EXTENSION_NAME}</h1>
          <p className="text-[11px] text-slate-400">AI/ML MCQ practice assistant</p>
        </div>
      </div>
      {children}
    </header>
  );
}
