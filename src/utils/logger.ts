/**
 * Thin console wrapper with a consistent prefix. Debug output is dropped in
 * production builds. Never pass page content or personal data to the logger.
 */
type Level = 'debug' | 'info' | 'warn' | 'error';

const PREFIX = '[QuizPilot]';

function emit(level: Level, scope: string, args: unknown[]): void {
  if (level === 'debug' && !import.meta.env.DEV) return;
  console[level](`${PREFIX}[${scope}]`, ...args);
}

export function createLogger(scope: string) {
  return {
    debug: (...args: unknown[]) => emit('debug', scope, args),
    info: (...args: unknown[]) => emit('info', scope, args),
    warn: (...args: unknown[]) => emit('warn', scope, args),
    error: (...args: unknown[]) => emit('error', scope, args),
  };
}

export type Logger = ReturnType<typeof createLogger>;
