import { erkundungView } from './erkundung.ts';
import { leitstandView } from './leitstand.ts';
import { massnahmenView } from './massnahmen.ts';
import { matrixView } from './matrix.ts';
import { untersuchungView } from './untersuchung.ts';
import type { PhaseView } from './view.ts';

/** The screens of the five games in order. Wired once; a phase changes its own module, never this list. */
export const PHASE_VIEWS: readonly PhaseView[] = [
  erkundungView,
  matrixView,
  massnahmenView,
  leitstandView,
  untersuchungView,
];
