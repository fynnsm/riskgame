import type { PhaseId } from '../../content/project-schema.ts';
import { PHASE_IDS } from '../../content/project-schema.ts';
import { GameError } from '../game.ts';
import type { PhaseGame } from './phase.ts';
import { definePhaseGame } from './phase.ts';
import { standardRegister } from './register.ts';

interface PlaceholderState {
  done: boolean;
}

/**
 * Stands in for the game of a phase that is not built yet (P-16): one step, no points, and
 * the register a careful player would have afterwards, so that the phases behind it have
 * something to work with.
 */
export function placeholderGame(id: PhaseId): PhaseGame {
  const phaseNr = PHASE_IDS.indexOf(id) + 1;
  return definePhaseGame<PlaceholderState, unknown>({
    id,
    start: () => ({ done: false }),
    apply(state, input, ctx) {
      if (state.done || input.type !== 'finish') {
        throw new GameError(`The placeholder of phase ${phaseNr} only takes «finish», once`);
      }
      return {
        state: { done: true },
        register: standardRegister(ctx.project, ctx.draw, phaseNr),
        events: [{ event: 'phase.placeholder.finish', data: { phaseNr } }],
      };
    },
    isDone: (state) => state.done,
    score: () => ({ points: 0, max: 0 }),
    autoplay: () => ({ type: 'finish' }),
  });
}
