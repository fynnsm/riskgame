import type { PhaseContent, Project } from '../../content/project-schema.ts';
import type { GaugeKey, Option, OptionId, Rating, Situation } from '../../content/schema.ts';
import { GAUGE_KEYS, OPTION_IDS } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { drawSituations } from '../draw.ts';
import type { ChoiceRecord } from '../game.ts';
import { GameError } from '../game.ts';
import type { Gauges } from '../gauges.ts';
import type { FloorRecord } from '../lean.ts';
import { applyEffects, isCollapsed, lowestValue } from '../gauges.ts';
import { createRng, shuffle } from '../rng.ts';
import type { Stars } from '../scoring.ts';
import type {
  FlowEvent,
  GameScore,
  PhaseContext,
  PhaseGame,
  PhaseInput,
  PhaseSite,
} from './phase.ts';
import type { Register, RiskDraw } from './register.ts';
import { addEntry, missedRisks } from './register.ts';

/**
 * Where a phase stands (P-05): briefing, risks the team reports late (phases 2 and 3 only),
 * theory, the game of the phase, then situations with their feedback, and the evaluation.
 */
export type Stage =
  'briefing' | 'lateReport' | 'theory' | 'game' | 'situation' | 'feedback' | 'result';

/** 'collapsed': a gauge hit zero (F-204). 'rejected': too few points for the acceptance (P-24). */
export type PhaseOutcome = 'running' | 'completed' | 'collapsed' | 'rejected';

/** The state of one attempt at a phase. Rebuilt from the inputs, never stored (P-51). */
export interface PhaseRun {
  phaseNr: number;
  seed: number;
  canSkipTheory: boolean;
  stage: Stage;
  theoryIndex: number;
  gauges: Gauges;
  register: Register;
  /** Missed risks the team reports at the start of the phase (P-23), and those taken up. */
  lateOffered: string[];
  lateAdded: string[];
  gameSeed: number;
  /** The state of the game; null before it starts. Only the game of the phase reads it. */
  game: unknown;
  /** Set once the game is over. */
  gameScore: GameScore | null;
  /** P-70: the floor the game set on the tower, with the gauges of that moment; null before. */
  gameFloor: FloorRecord | null;
  situationIds: string[];
  optionOrders: OptionId[][];
  step: number;
  history: ChoiceRecord[];
  outcome: PhaseOutcome;
  /** What the last input did to the gauges, for the display; null if nothing. */
  lastDelta: Gauges | null;
}

/** Everything a phase is played with. */
export interface PhaseEnv {
  project: Project;
  phase: PhaseContent;
  draw: RiskDraw;
  game: PhaseGame;
}

export interface PhaseStart {
  seed: number;
  gauges: Gauges;
  register: Register;
  canSkipTheory: boolean;
}

export interface StepResult {
  run: PhaseRun;
  events: FlowEvent[];
}

const NO_CHANGE: Gauges = { budget: 0, zeit: 0, stabilitaet: 0 };
const UINT32 = 0x1_0000_0000;

function contextOf(env: PhaseEnv, run: Pick<PhaseRun, 'gameSeed'>): PhaseContext {
  return { project: env.project, phase: env.phase, draw: env.draw, seed: run.gameSeed };
}

/** P-75: what the game in play puts on the building site; null outside a game or without one. */
export function phaseSite(run: PhaseRun, env: PhaseEnv): PhaseSite | null {
  if (run.stage !== 'game' || !env.game.site) return null;
  return env.game.site(run.game, contextOf(env, run), run.register);
}

export function startPhase(env: PhaseEnv, start: PhaseStart): PhaseRun {
  const { phase } = env;
  const rng = createRng(start.seed);
  const drawn = drawSituations(phase.situationen, phase.situationenProDurchgang, rng);
  const optionOrders = drawn.map((s) =>
    shuffle(
      s.optionen.map((o) => o.id),
      rng,
    ),
  );
  const late = BALANCE.project.lateReport;
  const lateOffered = (late.phases as readonly number[]).includes(phase.nummer)
    ? shuffle(missedRisks(start.register, env.draw), rng).slice(0, late.maxRisks)
    : [];
  return {
    phaseNr: phase.nummer,
    seed: start.seed,
    canSkipTheory: start.canSkipTheory,
    stage: 'briefing',
    theoryIndex: 0,
    gauges: start.gauges,
    register: start.register,
    lateOffered,
    lateAdded: [],
    // Drawn last, so that adding a draw later never changes what a seed gave before.
    gameSeed: Math.floor(rng() * UINT32),
    game: null,
    gameScore: null,
    gameFloor: null,
    situationIds: drawn.map((s) => s.id),
    optionOrders,
    step: 0,
    history: [],
    outcome: 'running',
    lastDelta: null,
  };
}

export function phaseSituation(run: PhaseRun, phase: PhaseContent): Situation {
  const id = run.situationIds[run.step];
  const situation = phase.situationen.find((s) => s.id === id);
  if (!situation) throw new GameError(`No situation at step ${run.step} of phase ${run.phaseNr}`);
  return situation;
}

/** Options of the current situation in the shuffled order the player sees (F-207). */
export function phaseOptions(run: PhaseRun, phase: PhaseContent): Option[] {
  const situation = phaseSituation(run, phase);
  const order = run.optionOrders[run.step] ?? [];
  return order.map((id) => {
    const option = situation.optionen.find((o) => o.id === id);
    if (!option) throw new GameError(`Unknown option ${id} in ${situation.id}`);
    return option;
  });
}

export interface PhaseScore {
  points: number;
  max: number;
  /** Points needed for the acceptance of the phase (P-24). */
  required: number;
}

/** P-24: the points of the game plus those of the decisions, and what the acceptance needs. */
export function phaseScore(run: PhaseRun): PhaseScore {
  const ratings = run.history.reduce((sum, c) => sum + BALANCE.ratingPoints[c.rating], 0);
  const max = (run.gameScore?.max ?? 0) + run.situationIds.length * BALANCE.ratingPoints.gut;
  return {
    points: (run.gameScore?.points ?? 0) + ratings,
    max,
    required: Math.round(max * BALANCE.acceptance.minScoreRatio),
  };
}

/** Stars of a phase by the same bars as before (F-603). */
export function phaseStars(run: PhaseRun): Stars {
  if (run.outcome !== 'completed') return 0;
  const score = phaseScore(run);
  // A phase with nothing to score is accepted as it is and earns the plain star.
  const ratio = score.max === 0 ? 0 : score.points / score.max;
  const lowest = lowestValue(run.gauges);
  const { three, two } = BALANCE.stars;
  if (ratio >= three.minScoreRatio && lowest >= three.minGauge) return 3;
  if (ratio >= two.minScoreRatio && lowest >= two.minGauge) return 2;
  return 1;
}

/** P-70: how the floor of a game looks, by the share of its points. A game without points is clean. */
export function gameRating(score: GameScore): Rating {
  const { goodFrom, fairFrom } = BALANCE.project.gameFloor;
  const share = score.max === 0 ? 1 : score.points / score.max;
  if (share >= goodFrom) return 'gut';
  return share >= fairFrom ? 'vertretbar' : 'riskant';
}

/** Records the result of the game: its points and the floor it sets (P-70). */
function withGameResult(run: PhaseRun, gameScore: GameScore): PhaseRun {
  return {
    ...run,
    gameScore,
    gameFloor: { gauges: run.gauges, rating: gameRating(gameScore) },
  };
}

/**
 * P-70: what the phase has added to the tower so far, lowest floor first: one floor for the
 * game, one per decision. The top floor shows the gauges of now, as in a level.
 */
export function phaseFloors(run: PhaseRun): FloorRecord[] {
  const floors: FloorRecord[] = [
    ...(run.gameFloor ? [run.gameFloor] : []),
    ...run.history.map((c) => ({ gauges: c.gaugesAfter, rating: c.rating })),
  ];
  const top = floors[floors.length - 1];
  if (top) floors[floors.length - 1] = { ...top, gauges: run.gauges };
  return floors;
}

function finalOutcome(run: PhaseRun): PhaseOutcome {
  if (isCollapsed(run.gauges)) return 'collapsed';
  const score = phaseScore(run);
  return score.points >= score.required ? 'completed' : 'rejected';
}

function addPoints(
  gauges: Gauges,
  delta: Partial<Record<GaugeKey, number>>,
): { gauges: Gauges; delta: Gauges } {
  const next = { ...gauges };
  const changed = { ...NO_CHANGE };
  for (const key of GAUGE_KEYS) {
    const points = delta[key] ?? 0;
    if (!Number.isFinite(points)) throw new GameError(`The change of ${key} is not a number`);
    next[key] = Math.min(BALANCE.gauge.max, Math.max(BALANCE.gauge.min, gauges[key] + points));
    changed[key] = next[key] - gauges[key];
  }
  return { gauges: next, delta: changed };
}

function collapsed(run: PhaseRun, events: FlowEvent[]): StepResult {
  return {
    run: { ...run, stage: 'result', outcome: 'collapsed' },
    events: [...events, { event: 'phase.collapse', data: { phaseNr: run.phaseNr, ...run.gauges } }],
  };
}

/** After the game: on to the situations, or straight to the end if the phase has none. */
function afterGame(run: PhaseRun, events: FlowEvent[]): StepResult {
  if (run.situationIds.length > 0) return { run: { ...run, stage: 'situation', step: 0 }, events };
  const outcome = finalOutcome(run);
  return {
    run: { ...run, stage: 'result', outcome },
    events: [...events, { event: 'phase.finish', data: { phaseNr: run.phaseNr, outcome } }],
  };
}

function enterGame(run: PhaseRun, env: PhaseEnv, events: FlowEvent[]): StepResult {
  const state = env.game.start(contextOf(env, run), run.register, run.gauges);
  const next: PhaseRun = { ...run, stage: 'game', theoryIndex: 0, game: state, lastDelta: null };
  const all = [...events, { event: 'phase.game.start', data: { phaseNr: run.phaseNr } }];
  if (!env.game.isDone(state)) return { run: next, events: all };
  return afterGame(withGameResult(next, env.game.score(state, contextOf(env, run))), all);
}

function afterLateReport(run: PhaseRun, env: PhaseEnv, events: FlowEvent[]): StepResult {
  if (env.phase.theorie.length > 0) {
    return { run: { ...run, stage: 'theory', theoryIndex: 0, lastDelta: null }, events };
  }
  return enterGame(run, env, events);
}

function gameInput(run: PhaseRun, env: PhaseEnv, input: PhaseInput): StepResult {
  const ctx = contextOf(env, run);
  const result = env.game.apply(run.game, input, ctx, run.register, run.gauges);
  const { gauges, delta } = addPoints(run.gauges, result.delta ?? {});
  const next: PhaseRun = {
    ...run,
    game: result.state,
    register: result.register,
    gauges,
    lastDelta: GAUGE_KEYS.some((key) => delta[key] !== 0) ? delta : null,
  };
  const events = result.events ?? [];
  if (isCollapsed(gauges)) return collapsed(next, events);
  if (!env.game.isDone(result.state)) return { run: next, events };
  const gameScore = env.game.score(result.state, ctx);
  return afterGame(withGameResult(next, gameScore), [
    ...events,
    { event: 'phase.game.finish', data: { phaseNr: run.phaseNr, ...gameScore } },
  ]);
}

function isOptionId(value: unknown): value is OptionId {
  return (OPTION_IDS as readonly unknown[]).includes(value);
}

/** The single place where a phase moves forward. Pure: same input, same output. */
export function stepPhase(run: PhaseRun, input: PhaseInput, env: PhaseEnv): StepResult {
  if (run.phaseNr !== env.phase.nummer) {
    throw new GameError(`Run belongs to phase ${run.phaseNr}, not ${env.phase.nummer}`);
  }
  // Inside the game every input belongs to the game, whatever it is called.
  if (run.stage === 'game') return gameInput(run, env, input);

  switch (input.type) {
    case 'continue': {
      if (run.stage === 'briefing') {
        const events: FlowEvent[] = [
          { event: 'phase.start', data: { phaseNr: run.phaseNr, seed: run.seed } },
        ];
        if (run.lateOffered.length > 0) return { run: { ...run, stage: 'lateReport' }, events };
        return afterLateReport(run, env, events);
      }
      if (run.stage === 'lateReport') return afterLateReport(run, env, []);
      if (run.stage === 'theory') {
        if (run.theoryIndex + 1 < env.phase.theorie.length) {
          return { run: { ...run, theoryIndex: run.theoryIndex + 1 }, events: [] };
        }
        return enterGame(run, env, []);
      }
      if (run.stage === 'feedback') {
        if (run.outcome !== 'running') {
          return {
            run: { ...run, stage: 'result', lastDelta: null },
            events: [
              { event: 'phase.finish', data: { phaseNr: run.phaseNr, outcome: run.outcome } },
            ],
          };
        }
        return {
          run: { ...run, stage: 'situation', step: run.step + 1, lastDelta: null },
          events: [],
        };
      }
      throw new GameError(`Cannot continue in stage ${run.stage}`);
    }
    case 'skipTheory': {
      if (run.stage !== 'theory') throw new GameError(`Cannot skip theory in stage ${run.stage}`);
      if (!run.canSkipTheory) throw new GameError('Theory cannot be skipped on the first attempt');
      return enterGame(run, env, [{ event: 'phase.theory.skip', data: { phaseNr: run.phaseNr } }]);
    }
    case 'lateAdd': {
      if (run.stage !== 'lateReport') {
        throw new GameError(`Cannot take up a late report in stage ${run.stage}`);
      }
      const riskId = input.riskId;
      if (typeof riskId !== 'string' || !run.lateOffered.includes(riskId)) {
        throw new GameError(`Risk ${String(riskId)} was not reported by the team`);
      }
      if (run.lateAdded.includes(riskId)) {
        throw new GameError(`Risk ${riskId} is already taken up`);
      }
      // P-23: taking up a missed risk costs time, so a weak start is felt but can be mended.
      const cost = BALANCE.project.lateReport.costTime;
      const { gauges, delta } = addPoints(run.gauges, { zeit: -cost });
      const next: PhaseRun = {
        ...run,
        gauges,
        lastDelta: delta,
        lateAdded: [...run.lateAdded, riskId],
        register: addEntry(run.register, { riskId, origin: 'nachmeldung', phase: run.phaseNr }),
      };
      const events: FlowEvent[] = [
        { event: 'phase.late.add', data: { phaseNr: run.phaseNr, riskId, ...gauges } },
      ];
      return isCollapsed(gauges) ? collapsed(next, events) : { run: next, events };
    }
    case 'choose': {
      if (run.stage !== 'situation') throw new GameError(`Cannot choose in stage ${run.stage}`);
      const situation = phaseSituation(run, env.phase);
      const option = isOptionId(input.optionId)
        ? situation.optionen.find((o) => o.id === input.optionId)
        : undefined;
      if (!option)
        throw new GameError(`Unknown option ${String(input.optionId)} in ${situation.id}`);
      const { gauges, delta } = applyEffects(run.gauges, option.wirkung);
      const history: ChoiceRecord[] = [
        ...run.history,
        {
          situationId: situation.id,
          optionId: option.id,
          rating: option.einstufung,
          delta,
          gaugesAfter: gauges,
        },
      ];
      const next: PhaseRun = { ...run, stage: 'feedback', gauges, history, lastDelta: delta };
      const isLast = run.step + 1 >= run.situationIds.length;
      let outcome: PhaseOutcome = 'running';
      if (isCollapsed(gauges)) outcome = 'collapsed';
      else if (isLast) outcome = finalOutcome(next);
      return {
        run: { ...next, outcome },
        events: [
          {
            event: 'choice.made',
            data: {
              phaseNr: run.phaseNr,
              situationId: situation.id,
              optionId: option.id,
              rating: option.einstufung,
              ...gauges,
            },
          },
        ],
      };
    }
    default:
      throw new GameError(`Unknown input «${input.type}» in stage ${run.stage}`);
  }
}
