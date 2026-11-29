import type { PhaseGame } from '../project/phase.ts';
import { erkundungGame } from './erkundung.ts';
import { leitstandGame } from './leitstand.ts';
import { massnahmenGame } from './massnahmen.ts';
import { matrixGame } from './matrix.ts';
import { untersuchungGame } from './untersuchung.ts';

/** The games of the five phases in order. Wired once; a phase changes its own module, never this list. */
export const PHASE_GAMES: readonly PhaseGame[] = [
  erkundungGame,
  matrixGame,
  massnahmenGame,
  leitstandGame,
  untersuchungGame,
];
