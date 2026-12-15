const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

/** Local clock time, for example 13:20:01. */
export const formatTime = (epochMs: number): string => timeFormat.format(epochMs);
