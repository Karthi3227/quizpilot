export function ErrorBanner({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs leading-relaxed text-rose-200 ring-1 ring-rose-400/30 ring-inset"
    >
      {message}
    </p>
  );
}
