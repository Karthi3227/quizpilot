import type { QuizAdapter } from './baseAdapter';
import { MentimeterAdapter } from './mentimeterAdapter';
import { SimulatorAdapter } from './simulatorAdapter';

/** Add an adapter only after testing it against the real site. */
const ADAPTERS: readonly QuizAdapter[] = [new SimulatorAdapter(), new MentimeterAdapter()];

export function findAdapter(doc: Document): QuizAdapter | null {
  return ADAPTERS.find((adapter) => adapter.isSupportedPage(doc)) ?? null;
}
