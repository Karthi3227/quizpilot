import type { QuizAdapter } from './baseAdapter';
import { SimulatorAdapter } from './simulatorAdapter';

/** Add an adapter only after testing it against the real site. */
const ADAPTERS: readonly QuizAdapter[] = [new SimulatorAdapter()];

export function findAdapter(doc: Document): QuizAdapter | null {
  return ADAPTERS.find((adapter) => adapter.isSupportedPage(doc)) ?? null;
}
