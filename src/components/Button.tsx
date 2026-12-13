import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger';

const VARIANT: Readonly<Record<Variant, string>> = {
  primary:
    'bg-gradient-to-r from-accent-blue to-accent-violet text-white shadow-sm shadow-accent-violet/20 hover:brightness-110',
  secondary: 'bg-navy-700 text-slate-200 ring-1 ring-inset ring-navy-600 hover:bg-navy-600',
  danger: 'bg-rose-500/10 text-rose-300 ring-1 ring-inset ring-rose-400/40 hover:bg-rose-500/20',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  busy?: boolean;
}

/** One button component; variants replace separate Primary/Secondary components. */
export function Button({
  variant = 'secondary',
  busy = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled === true || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 whitespace-nowrap py-2 text-sm font-medium transition duration-150 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100 ${VARIANT[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
