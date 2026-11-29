import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT_RULES } from '../../../src/core/balance.ts';
import { loadProject } from '../../../src/content/project-load.ts';
import type { ProjectContent } from '../../../src/content/project-schema.ts';
import { expectedProjectFiles } from '../../../src/content/project-rules.ts';
import type { Rating } from '../../../src/content/schema.ts';
import type { Gauges } from '../../../src/core/gauges.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type { PhaseRun } from '../../../src/core/project/flow.ts';
import { phaseOptions } from '../../../src/core/project/flow.ts';
import type { PhaseInput } from '../../../src/core/project/phase.ts';
import type { ProjectSave } from '../../../src/core/project/project.ts';
import {
  beginPhase,
  phaseEnv,
  play,
  proceed,
  startProject,
} from '../../../src/core/project/project.ts';
import type { Progress } from '../../../src/core/progress.ts';
import { emptyProgress, withProject } from '../../../src/core/progress.ts';
import type { Register } from '../../../src/core/project/register.ts';
import { styleInput } from '../../../src/core/project/simulate.ts';
import { createRng } from '../../../src/core/rng.ts';

/**
 * Test access to any state of the project without clicking through it: the tests build a
 * stored project with the same rules the game uses and put it into the browser's storage.
 */

const DIR = join(import.meta.dirname, '..', '..', '..', 'content', 'projekt');

function readContent(): ProjectContent {
  const files: Record<string, unknown> = {};
  for (const name of expectedProjectFiles()) {
    files[name] = JSON.parse(readFileSync(join(DIR, name), 'utf8'));
  }
  // The end-to-end build shows drafts (F-906), so the tests read the content the same way.
  const loaded = loadProject(files, CONTENT_RULES, true);
  if (!loaded.content) throw new Error(`Project content is invalid: ${loaded.errors.join('; ')}`);
  return loaded.content;
}

export const CONTENT = readContent();

export interface Table {
  save: ProjectSave;
  run: PhaseRun;
}

export function open(save: ProjectSave): Table {
  return { save, run: beginPhase(phaseEnv(CONTENT, PHASE_GAMES, save), save) };
}

export function send(table: Table, input: PhaseInput): Table {
  const env = phaseEnv(CONTENT, PHASE_GAMES, table.save);
  const { save, run } = play(table.save, table.run, input, env);
  return { save, run };
}

/** The next input of a careful player in the game of the phase (P-65). */
export function carefulInput(table: Table): PhaseInput {
  const env = phaseEnv(CONTENT, PHASE_GAMES, table.save);
  // A careful player never rolls the dice; the generator is there for the signature only.
  return styleInput(table.run, env, 'sorgfaeltig', createRng(0));
}

/**
 * Plays the phase to its evaluation, choosing options of this rating. The game of the phase
 * is played carefully, so that a phase with good decisions is accepted whatever its game is.
 */
export function playPhase(table: Table, rating: Rating = 'gut'): Table {
  let current = table;
  const rng = createRng(table.save.seed);
  for (let guard = 0; current.run.stage !== 'result'; guard++) {
    if (guard > 2000) throw new Error('phase does not end');
    const { run, save } = current;
    if (run.stage === 'game') {
      // The games are played as a careful player would; a placeholder just gets its «finish».
      const env = phaseEnv(CONTENT, PHASE_GAMES, save);
      current = send(current, styleInput(run, env, 'sorgfaeltig', rng));
    } else if (run.stage === 'situation') {
      const { phase } = phaseEnv(CONTENT, PHASE_GAMES, save);
      const option = phaseOptions(run, phase).find((o) => o.einstufung === rating);
      if (!option) throw new Error(`No ${rating} option in phase ${run.phaseNr}`);
      current = send(current, { type: 'choose', optionId: option.id });
    } else current = send(current, { type: 'continue' });
  }
  return current;
}

/** A project that has passed its first `phases` phases and stands at the briefing of the next. */
export function projectAfter(phases: number, seed = 4711): ProjectSave {
  let save = startProject(CONTENT, seed);
  for (let i = 0; i < phases; i++) {
    const done = playPhase(open(save));
    save = proceed(done.save, done.run).save;
  }
  return save;
}

export function withCheckpoint(
  save: ProjectSave,
  change: { gauges?: Gauges; register?: Register },
): ProjectSave {
  return { ...save, checkpoint: { ...save.checkpoint, ...change } };
}

export function progressWith(project: ProjectSave): Progress {
  return withProject(emptyProgress(), project);
}
