import { describe, expect, it } from 'vitest';
import { readProjectFiles } from '../../../scripts/read-project.ts';
import { validateProjectJson } from '../../../src/content/project-validate.ts';
import { CONTENT_RULES } from '../../../src/core/balance.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import { phaseScore } from '../../../src/core/project/flow.ts';
import type { PhaseInput } from '../../../src/core/project/phase.ts';
import type { ProjectSave } from '../../../src/core/project/project.ts';
import {
  beginPhase,
  isFinished,
  phaseEnv,
  play,
  proceed,
  startProject,
} from '../../../src/core/project/project.ts';
import { styleInput } from '../../../src/core/project/simulate.ts';
import { createRng } from '../../../src/core/rng.ts';

/**
 * Guards the promise that changes to how the phases are explained change nothing about how
 * they are scored: the real content, played with the same seed and the same moves, must end
 * with the same points, gauges and inputs as before. The snapshot was taken before the first
 * such change; it may only be renewed when rules, balance or content change on purpose.
 */

const loaded = validateProjectJson(readProjectFiles(), CONTENT_RULES);
if (!loaded.ok) throw new Error('The project content is invalid');
const content = loaded.content;

interface PhaseTrace {
  phaseNr: number;
  attempt: number;
  outcome: string | null;
  points: number;
  max: number;
  gauges: unknown;
  inputs: number;
  /** A cheap fingerprint of the moves, so a change in the order of play is seen too. */
  moves: string;
}

function fingerprint(inputs: readonly PhaseInput[]): string {
  let hash = 0;
  for (const char of JSON.stringify(inputs)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash.toString(16);
}

function trace(style: 'sorgfaeltig' | 'vertretbar', seed: number): PhaseTrace[] {
  const rng = createRng(seed);
  let save: ProjectSave = startProject(content, seed);
  const phases: PhaseTrace[] = [];
  // Middling play may repeat phases; a handful of attempts shows the scoring well enough.
  while (!isFinished(save) && phases.length < 8) {
    const env = phaseEnv(content, PHASE_GAMES, save);
    let run = beginPhase(env, save);
    const { phaseNr, attempt } = save;
    for (let i = 0; run.stage !== 'result'; i++) {
      if (i > 2000) throw new Error(`Phase ${phaseNr} does not end`);
      ({ save, run } = play(save, run, styleInput(run, env, style, rng), env));
    }
    phases.push({
      phaseNr,
      attempt,
      outcome: run.outcome,
      points: phaseScore(run).points,
      max: phaseScore(run).max,
      gauges: run.gauges,
      inputs: save.inputs.length,
      moves: fingerprint(save.inputs),
    });
    save = proceed(save, run).save;
  }
  return phases;
}

describe('scoring of the real project stays as it was', () => {
  for (const style of ['sorgfaeltig', 'vertretbar'] as const) {
    for (const seed of [1, 7, 2026]) {
      it(`${style}, seed ${seed}`, () => {
        expect(trace(style, seed)).toMatchSnapshot();
      });
    }
  }

  it('is the same for the same seed (replay)', () => {
    expect(trace('vertretbar', 7)).toEqual(trace('vertretbar', 7));
  });
});
