import type { PhaseContentModule } from './module.ts';
import { erkundungContent } from './erkundung.ts';
import { leitstandContent } from './leitstand.ts';
import { massnahmenContent } from './massnahmen.ts';
import { matrixContent } from './matrix.ts';
import { untersuchungContent } from './untersuchung.ts';

/** The five phases in order. Wired once; a phase changes its own module, never this list. */
export const PHASE_CONTENT: readonly PhaseContentModule[] = [
  erkundungContent,
  matrixContent,
  massnahmenContent,
  leitstandContent,
  untersuchungContent,
] as readonly PhaseContentModule[];
