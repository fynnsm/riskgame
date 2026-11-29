import type { ProjectContent } from '../../content/project-schema.ts';
import type { Rating } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { lowestValue } from '../gauges.ts';
import type { Rng } from '../rng.ts';
import { createRng } from '../rng.ts';
import type { PhaseEnv, PhaseRun } from './flow.ts';
import { phaseOptions } from './flow.ts';
import type { PhaseGame, PhaseInput, PlayStyle } from './phase.ts';
import { PLAY_STYLES } from './phase.ts';
import type { ProjectSave } from './project.ts';
import { beginPhase, isFinished, phaseEnv, play, proceed, startProject } from './project.ts';

const WANTED: Record<Exclude<PlayStyle, 'zufall'>, Rating> = {
  sorgfaeltig: 'gut',
  vertretbar: 'vertretbar',
  riskant: 'riskant',
};

/** What a player of the given style does next, in any stage of a phase. */
export function styleInput(run: PhaseRun, env: PhaseEnv, style: PlayStyle, rng: Rng): PhaseInput {
  if (run.stage === 'game') {
    const ctx = { project: env.project, phase: env.phase, draw: env.draw, seed: run.gameSeed };
    return env.game.autoplay(run.game, ctx, run.register, style, rng);
  }
  if (run.stage === 'lateReport') {
    const open = run.lateOffered.filter((id) => !run.lateAdded.includes(id));
    const [next] = open;
    // The careful player takes up everything the team reports, the careless one nothing.
    let wants = style === 'sorgfaeltig';
    if (style === 'vertretbar') wants = run.lateAdded.length === 0;
    if (style === 'zufall') wants = rng() < 0.5;
    return next !== undefined && wants ? { type: 'lateAdd', riskId: next } : { type: 'continue' };
  }
  if (run.stage === 'situation') {
    const options = phaseOptions(run, env.phase);
    if (style === 'zufall') {
      const pick = options[Math.floor(rng() * options.length)] ?? options[0];
      return { type: 'choose', optionId: pick?.id ?? 'A' };
    }
    const wanted = options.find((o) => o.einstufung === WANTED[style]);
    // Not every situation has a middle option; the middling player then takes the good one.
    const fallback = options.find((o) => o.einstufung === 'gut') ?? options[0];
    return { type: 'choose', optionId: (wanted ?? fallback)?.id ?? 'A' };
  }
  return { type: 'continue' };
}

/** What the simulation plays: the four styles of the games and one that mixes two of them (P-71). */
export const SIM_STYLES = [...PLAY_STYLES, 'gemischt'] as const;
export type SimStyle = (typeof SIM_STYLES)[number];

/**
 * The style of one move. «gemischt» stands for a player who mostly plays carefully and
 * sometimes settles for the middling move; the dice decide per move.
 */
function moveStyle(style: SimStyle, rng: Rng): PlayStyle {
  if (style !== 'gemischt') return style;
  return rng() < BALANCE.project.checks.mixedCarefulShare ? 'sorgfaeltig' : 'vertretbar';
}

export interface ProjectRunReport {
  finished: boolean;
  /** Phases that had to be repeated, in total. */
  retries: number;
  collapses: number;
  /** The phase the run gave up in after too many retries; null if it finished. */
  stuckIn: number | null;
  /** The lowest gauge when the run ended. */
  lowest: number;
  /** The lowest gauge at the end of any accepted phase; null if none was accepted. */
  lowestPhaseEnd: number | null;
  stars: number;
}

/** Guards the loop against a game that never ends; no real phase comes close. */
const MAX_INPUTS_PER_PHASE = 2000;

/** Plays one whole project in the given style (P-65). */
export function simulateProject(
  content: ProjectContent,
  games: readonly PhaseGame[],
  style: SimStyle,
  seed: number,
): ProjectRunReport {
  const rng = createRng(seed ^ 0x5bd1e995);
  let save: ProjectSave = startProject(content, seed);
  let retries = 0;
  let collapses = 0;
  let stuckIn: number | null = null;
  let lowestPhaseEnd: number | null = null;
  while (!isFinished(save)) {
    const env = phaseEnv(content, games, save);
    let run = beginPhase(env, save);
    for (let i = 0; run.stage !== 'result'; i++) {
      if (i >= MAX_INPUTS_PER_PHASE) {
        throw new Error(`Phase ${save.phaseNr} does not end when played «${style}»`);
      }
      ({ save, run } = play(save, run, styleInput(run, env, moveStyle(style, rng), rng), env));
    }
    if (run.outcome === 'collapsed') collapses += 1;
    if (run.outcome !== 'completed') {
      retries += 1;
      if (save.attempt >= BALANCE.project.checks.maxRetries) {
        stuckIn = save.phaseNr;
        break;
      }
    } else {
      lowestPhaseEnd = Math.min(lowestPhaseEnd ?? BALANCE.gauge.max, lowestValue(run.gauges));
    }
    save = proceed(save, run).save;
  }
  return {
    finished: isFinished(save),
    retries,
    collapses,
    stuckIn,
    lowest: lowestValue(save.checkpoint.gauges),
    lowestPhaseEnd,
    stars: save.results.reduce((sum, r) => sum + r.stars, 0),
  };
}

export interface StyleReport {
  runs: number;
  /** Share of runs that reached the end of phase 5. */
  finishRate: number;
  /** Share of runs that got through without repeating a phase. */
  cleanRate: number;
  /** Share of runs with at least one collapse. */
  collapseRate: number;
  /** The lowest closing gauge over all finished runs; null if none finished. */
  lowest: number | null;
  /** The lowest gauge at the end of any phase over all finished runs; null if none finished. */
  lowestPhaseEnd: number | null;
  minStars: number | null;
  /** Phases repeated per run, on average over all runs. */
  retriesPerRun: number;
}

export type ProjectBalanceReport = Record<SimStyle, StyleReport>;

export function simulateProjects(
  content: ProjectContent,
  games: readonly PhaseGame[],
): ProjectBalanceReport {
  const { runs, seed } = BALANCE.project.checks;
  const seeds = createRng(seed);
  const all = Array.from({ length: runs }, () => Math.floor(seeds() * 0x1_0000_0000));
  const report = {} as ProjectBalanceReport;
  for (const style of SIM_STYLES) {
    const results = all.map((s) => simulateProject(content, games, style, s));
    const finished = results.filter((r) => r.finished);
    const share = (count: number) => count / runs;
    report[style] = {
      runs,
      finishRate: share(finished.length),
      cleanRate: share(results.filter((r) => r.finished && r.retries === 0).length),
      collapseRate: share(results.filter((r) => r.collapses > 0).length),
      lowest: finished.length > 0 ? Math.min(...finished.map((r) => r.lowest)) : null,
      lowestPhaseEnd:
        finished.length > 0
          ? Math.min(...finished.map((r) => r.lowestPhaseEnd ?? BALANCE.gauge.max))
          : null,
      minStars: finished.length > 0 ? Math.min(...finished.map((r) => r.stars)) : null,
      retriesPerRun: results.reduce((sum, r) => sum + r.retries, 0) / runs,
    };
  }
  return report;
}

export type ProjectBalanceProblem =
  'careful-repeats' | 'risky-clean' | 'careful-low-phase' | 'careful-low-end' | 'mixed-stuck';

/**
 * P-65: careful play gets through every project without repeating a phase; reckless play
 * never does. P-71: careful play also keeps its gauges out of the critical range, and a
 * player who mostly plays carefully reaches the end.
 */
export function projectBalanceProblems(report: ProjectBalanceReport): ProjectBalanceProblem[] {
  const problems: ProjectBalanceProblem[] = [];
  if (report.sorgfaeltig.cleanRate < 1) problems.push('careful-repeats');
  if (report.riskant.cleanRate > 0) problems.push('risky-clean');
  const { carefulMinPhaseGauge, carefulMinEndGauge, mixedFinishMin } = BALANCE.project.checks;
  const careful = report.sorgfaeltig;
  if (careful.lowestPhaseEnd !== null && careful.lowestPhaseEnd < carefulMinPhaseGauge) {
    problems.push('careful-low-phase');
  }
  if (careful.lowest !== null && careful.lowest < carefulMinEndGauge) {
    problems.push('careful-low-end');
  }
  if (report.gemischt.finishRate < mixedFinishMin) problems.push('mixed-stuck');
  return problems;
}
