import type { ProjectContent } from '../../content/project-schema.ts';
import { PHASE_COUNT } from '../../content/project-schema.ts';
import { BALANCE } from '../balance.ts';
import { GameError } from '../game.ts';
import type { Gauges } from '../gauges.ts';
import { startGauges } from '../gauges.ts';
import type { FloorRecord } from '../lean.ts';
import { createRng } from '../rng.ts';
import type { Stars } from '../scoring.ts';
import type { PhaseEnv, PhaseRun, StepResult } from './flow.ts';
import { phaseFloors, phaseScore, phaseStars, startPhase, stepPhase } from './flow.ts';
import type { FlowEvent, PhaseGame, PhaseInput } from './phase.ts';
import type { Register, RiskDraw } from './register.ts';
import { drawRisks, emptyRegister, isRegisterConsistent } from './register.ts';

/** P-50: register and gauges as they were when the current phase began. A collapse returns here. */
export interface Checkpoint {
  gauges: Gauges;
  register: Register;
}

/** What stays of a phase that was accepted. */
export interface PhaseResult {
  phaseNr: number;
  stars: Stars;
  points: number;
  max: number;
  gauges: Gauges;
  /** The section of the tower this phase added: one floor for its game, one per decision (P-70). */
  floors: FloorRecord[];
  /** How many attempts the phase took. */
  attempts: number;
}

/**
 * The project as it is stored (P-50, P-51): where it stands, the checkpoint of the current
 * phase, and the inputs of the current attempt. With the seed these rebuild the exact state.
 */
export interface ProjectSave {
  projectId: string;
  seed: number;
  /** 1 to 5; one more than the number of phases once the project is finished. */
  phaseNr: number;
  /** 0 for the first attempt at the current phase. */
  attempt: number;
  checkpoint: Checkpoint;
  inputs: PhaseInput[];
  results: PhaseResult[];
}

export function startProject(content: ProjectContent, seed: number): ProjectSave {
  return {
    projectId: content.project.id,
    seed,
    phaseNr: 1,
    attempt: 0,
    checkpoint: { gauges: startGauges(), register: emptyRegister() },
    inputs: [],
    results: [],
  };
}

export function isFinished(save: ProjectSave): boolean {
  return save.phaseNr > PHASE_COUNT;
}

/** D-06: where the project stands, one entry per phase in order. */
export type PhaseStep = 'done' | 'now' | 'todo';

export function phaseSteps(save: ProjectSave): PhaseStep[] {
  return Array.from({ length: PHASE_COUNT }, (_, index) => {
    const nummer = index + 1;
    if (nummer < save.phaseNr) return 'done';
    return nummer === save.phaseNr ? 'now' : 'todo';
  });
}

const UINT32 = 0x1_0000_0000;

/**
 * The seed of one attempt at one phase, derived from the seed of the project. With
 * `retryDrawsAnew` a repeated phase draws anew (P-22); the risks of the project stay.
 */
export function phaseSeed(seed: number, phaseNr: number, attempt: number): number {
  const turn = BALANCE.project.retryDrawsAnew ? attempt : 0;
  const mixed = (seed ^ Math.imul(phaseNr, 0x9e3779b1) ^ Math.imul(turn, 0x85ebca6b)) >>> 0;
  return Math.floor(createRng(mixed)() * UINT32);
}

/**
 * P-20, P-21: the gauges a phase starts with. They carry over from the phase before; the
 * client then releases a tranche of budget and time, and no gauge starts below the floor.
 */
export function phaseStartGauges(checkpoint: Gauges, phaseNr: number): Gauges {
  if (phaseNr <= 1) return checkpoint;
  const { tranche, phaseStartFloor } = BALANCE.project;
  const lift = (value: number, add: number) =>
    Math.max(phaseStartFloor, Math.min(BALANCE.gauge.max, value + add));
  return {
    budget: lift(checkpoint.budget, tranche.budget),
    zeit: lift(checkpoint.zeit, tranche.zeit),
    stabilitaet: lift(checkpoint.stabilitaet, 0),
  };
}

export function projectDraw(content: ProjectContent, save: ProjectSave): RiskDraw {
  return drawRisks(content.project, save.seed);
}

export function phaseEnv(
  content: ProjectContent,
  games: readonly PhaseGame[],
  save: ProjectSave,
): PhaseEnv {
  const phase = content.phases[save.phaseNr - 1];
  const game = games[save.phaseNr - 1];
  if (!phase || !game) throw new GameError(`There is no phase ${save.phaseNr} to play`);
  return { project: content.project, phase, draw: projectDraw(content, save), game };
}

/** The current phase at its beginning, before any input. */
export function beginPhase(env: PhaseEnv, save: ProjectSave): PhaseRun {
  return startPhase(env, {
    seed: phaseSeed(save.seed, save.phaseNr, save.attempt),
    gauges: phaseStartGauges(save.checkpoint.gauges, save.phaseNr),
    register: save.checkpoint.register,
    // F-505: the theory can be skipped once it has been seen, that is from the second attempt.
    canSkipTheory: save.attempt > 0,
  });
}

/** Rebuilds the current phase from the stored inputs (P-51, L-07). */
export function replayPhase(env: PhaseEnv, save: ProjectSave): PhaseRun {
  let run = beginPhase(env, save);
  for (const input of save.inputs) run = stepPhase(run, input, env).run;
  return run;
}

export type Restored = { ok: true; run: PhaseRun } | { ok: false; reason: string };

/**
 * A stored project may refer to content that has changed since, or hold inputs the rules no
 * longer allow (F-704). The caller then gives up the attempt and says so, instead of crashing.
 */
export function restorePhase(
  content: ProjectContent,
  games: readonly PhaseGame[],
  save: ProjectSave,
): Restored {
  if (save.projectId !== content.project.id) return { ok: false, reason: 'project' };
  if (isFinished(save)) return { ok: false, reason: 'finished' };
  if (!isRegisterConsistent(save.checkpoint.register, content.project)) {
    return { ok: false, reason: 'register' };
  }
  try {
    return { ok: true, run: replayPhase(phaseEnv(content, games, save), save) };
  } catch (cause) {
    // The reason goes back to the caller, who logs it: core itself has no logger.
    return { ok: false, reason: cause instanceof Error ? cause.message : String(cause) };
  }
}

/** Whether the frame of a stored project still fits the content, whatever its current attempt. */
export function isSaveUsable(content: ProjectContent, save: ProjectSave): boolean {
  return (
    save.projectId === content.project.id &&
    save.phaseNr >= 1 &&
    save.phaseNr <= PHASE_COUNT + 1 &&
    save.results.length === save.phaseNr - 1 &&
    isRegisterConsistent(save.checkpoint.register, content.project)
  );
}

/** Gives up the inputs of the current attempt; the phase starts again from its checkpoint. */
export function withoutInputs(save: ProjectSave): ProjectSave {
  return { ...save, inputs: [] };
}

export interface Played extends StepResult {
  save: ProjectSave;
}

/** One input of the player: moves the phase and records the input for the next reload. */
export function play(save: ProjectSave, run: PhaseRun, input: PhaseInput, env: PhaseEnv): Played {
  const result = stepPhase(run, input, env);
  return { ...result, save: { ...save, inputs: [...save.inputs, input] } };
}

/**
 * Leaves the evaluation of a phase. An accepted phase becomes a result and the next one
 * begins with a new checkpoint. A collapsed or rejected phase starts again from its
 * checkpoint: a collapse throws back one phase, never the whole project (P-22).
 */
export function proceed(
  save: ProjectSave,
  run: PhaseRun,
): { save: ProjectSave; events: FlowEvent[] } {
  if (run.stage !== 'result' || run.outcome === 'running') {
    throw new GameError(`Cannot leave phase ${run.phaseNr} in stage ${run.stage}`);
  }
  if (run.outcome !== 'completed') {
    const attempt = save.attempt + 1;
    return {
      save: { ...save, attempt, inputs: [] },
      events: [{ event: 'phase.retry', data: { phaseNr: save.phaseNr, attempt } }],
    };
  }
  const score = phaseScore(run);
  const result: PhaseResult = {
    phaseNr: save.phaseNr,
    stars: phaseStars(run),
    points: score.points,
    max: score.max,
    gauges: run.gauges,
    floors: phaseFloors(run),
    attempts: save.attempt + 1,
  };
  const next: ProjectSave = {
    ...save,
    phaseNr: save.phaseNr + 1,
    attempt: 0,
    checkpoint: { gauges: run.gauges, register: run.register },
    inputs: [],
    results: [...save.results, result],
  };
  return {
    save: next,
    events: [
      isFinished(next)
        ? { event: 'project.finish', data: { stars: projectStars(next) } }
        : { event: 'phase.next', data: { phaseNr: next.phaseNr } },
    ],
  };
}

export function projectStars(save: ProjectSave): number {
  return save.results.reduce((sum, r) => sum + r.stars, 0);
}
