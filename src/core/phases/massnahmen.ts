import { effectValue } from '../../content/effects.ts';
import type { MassnahmenSpiel, MeasurePlan } from '../../content/phases/massnahmen.ts';
import { measureCostOf, sameCost } from '../../content/phases/massnahmen.ts';
import type { RealRisk } from '../../content/project-schema.ts';
import type { GaugeKey, StrategyId } from '../../content/schema.ts';
import { GAUGE_KEYS, STRATEGY_IDS } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { impactUnder } from '../events.ts';
import { GameError } from '../game.ts';
import type { Gauges } from '../gauges.ts';
import type {
  FlowEvent,
  GameStep,
  PhaseContext,
  PhaseInput,
  PhaseSite,
  PlayStyle,
} from '../project/phase.ts';
import { definePhaseGame } from '../project/phase.ts';
import type { Register } from '../project/register.ts';
import {
  findEntry,
  flagAiUnchecked,
  rankedEntries,
  realRisk,
  setMeasure,
  setStatus,
} from '../project/register.ts';
import type { Rng } from '../rng.ts';
import type { PlotSpot } from '../scene.ts';
import { createRng, shuffle } from '../rng.ts';

/**
 * Phase 3, «Planen und Zeitraffer» (P-200 to P-212). The player gives each of the most
 * important risks of the register one of the four strategies and pays for it; then the
 * project runs through its sections in fast motion and the risks the seed picked happen.
 * What has a measure strikes weakened, everything else in full: also the risks that never
 * made it into the register or were ranked too low.
 */

const B = BALANCE.project.phases.massnahmen;

type Ctx = PhaseContext<MassnahmenSpiel>;

/**
 * Where the game stands (P-201): the AI's plan on the table, one risk being planned, the
 * overview of the whole plan, the time-lapse, its evaluation, and over.
 */
export type MassnahmenStage =
  'vorschlag' | 'risiko' | 'uebersicht' | 'zeitraffer' | 'bilanz' | 'fertig';

export interface PlanChoice {
  strategie: StrategyId;
  /** Taken over with the AI's whole plan and not decided again since (P-208). */
  vonAi: boolean;
}

/** A risk the seed lets happen, and in which section. Fixed when the game starts (M-03). */
export interface Strike {
  section: number;
  riskId: string;
}

/** What one section of the time-lapse brought. */
export interface SectionResult {
  section: number;
  /** Null for a quiet section. */
  riskId: string | null;
  inRegister: boolean;
  /** The measure the risk had; null if it had none. */
  strategie: StrategyId | null;
  /** What the risk would have done without any measure, in points. */
  full: Gauges;
  /** What it did. The flow clamps at the ends of the gauges. */
  delta: Gauges;
}

export interface MassnahmenState {
  stage: MassnahmenStage;
  /** The risks that get a measure, by rank (P-34). At most five, possibly none. */
  top: string[];
  /** Index in `top` of the risk on the table while the stage is «risiko». */
  cursor: number;
  /** True while one risk of a finished plan is decided again; the overview follows. */
  revising: boolean;
  choices: Record<string, PlanChoice>;
  strikes: Strike[];
  /** Sections of the time-lapse played so far. */
  section: number;
  log: SectionResult[];
  /** What the plan cost when it was launched, in points; null before. */
  paid: PlanCost | null;
  /** Budget and time when the planning began. Nothing is charged before the launch (P-203). */
  available: PlanCost;
}

export interface PlanCost {
  budget: number;
  zeit: number;
}

const ZERO: Gauges = { budget: 0, zeit: 0, stabilitaet: 0 };

function isStrategy(value: unknown): value is StrategyId {
  return (STRATEGY_IDS as readonly unknown[]).includes(value);
}

/** The plan the content holds for a risk. Every risk has one (IMPORT.md); a gap is an error. */
export function planOf(ctx: Ctx, riskId: string): MeasurePlan {
  const plan = ctx.phase.spiel.plaene.find((p) => p.risiko === riskId);
  if (!plan) throw new GameError(`Phase 3 has no plan for risk ${riskId}`);
  return plan;
}

function costPoints(cost: { budget: string; zeit: string }): PlanCost {
  // Costs are written as negative steps like effects, and charged in the phase's own points.
  const points = (level: string) =>
    level === '0' ? 0 : B.costPoints[level.slice(1) as keyof typeof B.costPoints];
  return { budget: points(cost.budget), zeit: points(cost.zeit) };
}

/** P-203: what a strategy for a risk costs, in points of budget and time. */
export function strategyCost(ctx: Ctx, riskId: string, strategie: StrategyId): PlanCost {
  return costPoints(measureCostOf(planOf(ctx, riskId), strategie));
}

/** P-208: what the AI says its proposal for a risk costs. */
export function aiEstimate(ctx: Ctx, riskId: string): PlanCost {
  return costPoints(planOf(ctx, riskId).aiVorschlag.kostenschaetzung);
}

/** P-203: the cost of everything chosen so far. */
export function planCost(state: MassnahmenState, ctx: Ctx): PlanCost {
  const total = { budget: 0, zeit: 0 };
  for (const riskId of state.top) {
    const choice = state.choices[riskId];
    if (!choice) continue;
    const cost = strategyCost(ctx, riskId, choice.strategie);
    total.budget += cost.budget;
    total.zeit += cost.zeit;
  }
  return total;
}

/**
 * P-204: a plan must leave a reserve. The gauge the plan would use up, or null if it can be
 * launched. Accepting is free, so there is always a plan that can.
 */
export function launchProblem(
  state: MassnahmenState,
  ctx: Ctx,
  gauges: PlanCost = state.available,
): GaugeKey | null {
  const cost = planCost(state, ctx);
  if (gauges.budget - cost.budget <= BALANCE.gauge.min) return 'budget';
  if (gauges.zeit - cost.zeit <= BALANCE.gauge.min) return 'zeit';
  return null;
}

/** Draws `count` items without replacement, each with the chance its weight gives it. */
function drawWeighted<T>(
  items: readonly T[],
  weight: (item: T) => number,
  count: number,
  rng: Rng,
) {
  const pool = [...items];
  const drawn: T[] = [];
  while (drawn.length < count && pool.length > 0) {
    const total = pool.reduce((sum, item) => sum + weight(item), 0);
    let at = rng() * total;
    let index = pool.findIndex((item) => (at -= weight(item)) < 0);
    // Rounding can leave the mark just past the last item.
    if (index < 0) index = pool.length - 1;
    drawn.push(...pool.splice(index, 1));
  }
  return drawn;
}

/** P-205: which risks of the run happen, and when. Apparent risks never do. */
function drawStrikes(ctx: Ctx): Strike[] {
  const rng = createRng(ctx.seed);
  const real = ctx.draw.echt
    .map((riskId) => realRisk(ctx.project, riskId))
    .filter((risk): risk is RealRisk => risk !== null);
  const happening = drawWeighted(real, (r) => B.weight[r.wahrscheinlichkeit], B.occurrences, rng);
  const sections = shuffle(
    Array.from({ length: B.sections }, (_, i) => i + 1),
    rng,
  )
    .slice(0, happening.length)
    .sort((a, b) => a - b);
  return happening.map((risk, i) => ({ section: sections[i] ?? i + 1, riskId: risk.id }));
}

function start(ctx: Ctx, register: Register, gauges: Gauges): MassnahmenState {
  const top = rankedEntries(register)
    .filter((entry) => entry.top)
    .map((entry) => entry.riskId);
  // Fails here, at the start, if the content has a gap, and not in the middle of a plan.
  for (const riskId of top) planOf(ctx, riskId);
  return {
    // Without a single risk to plan for there is nothing to propose: straight to the launch.
    stage: top.length > 0 ? 'vorschlag' : 'uebersicht',
    top,
    cursor: 0,
    revising: false,
    choices: {},
    strikes: drawStrikes(ctx),
    section: 0,
    log: [],
    paid: null,
    available: { budget: gauges.budget, zeit: gauges.zeit },
  };
}

function toPoints(effects: RealRisk['schaden']): Gauges {
  return {
    budget: effectValue(effects.budget, B.damagePoints),
    zeit: effectValue(effects.zeit, B.damagePoints),
    stabilitaet: effectValue(effects.stabilitaet, B.damagePoints),
  };
}

function need(state: MassnahmenState, input: PhaseInput, ...stages: MassnahmenStage[]): void {
  if (!stages.includes(state.stage)) {
    throw new GameError(`Phase 3 cannot «${input.type}» in stage ${state.stage}`);
  }
}

function topRisk(state: MassnahmenState, input: PhaseInput): string {
  const riskId = input.riskId;
  if (typeof riskId !== 'string' || !state.top.includes(riskId)) {
    throw new GameError(`Risk ${String(riskId)} is not among the risks that get a measure`);
  }
  return riskId;
}

function launch(
  state: MassnahmenState,
  ctx: Ctx,
  register: Register,
  gauges: Gauges,
): GameStep<MassnahmenState> {
  const problem = launchProblem(state, ctx, gauges);
  if (problem) throw new GameError(`The plan leaves no reserve of ${problem}`);
  let next = register;
  let unchecked = 0;
  for (const riskId of state.top) {
    const choice = state.choices[riskId];
    if (!choice) throw new GameError(`Risk ${riskId} has no strategy yet`);
    next = setMeasure(next, riskId, choice.strategie);
    if (choice.vonAi) {
      next = flagAiUnchecked(next, riskId);
      unchecked += 1;
    }
  }
  const paid = planCost(state, ctx);
  return {
    state: { ...state, stage: B.sections > 0 ? 'zeitraffer' : 'bilanz', paid },
    register: next,
    delta: { budget: -paid.budget, zeit: -paid.zeit },
    events: [
      {
        event: 'phase.massnahmen.launch',
        data: { measures: state.top.length, unchecked, budget: paid.budget, zeit: paid.zeit },
      },
    ],
  };
}

function advance(state: MassnahmenState, ctx: Ctx, register: Register): GameStep<MassnahmenState> {
  const section = state.section + 1;
  const strike = state.strikes.find((s) => s.section === section);
  const risk = strike ? realRisk(ctx.project, strike.riskId) : null;
  let result: SectionResult = {
    section,
    riskId: null,
    inRegister: false,
    strategie: null,
    full: ZERO,
    delta: ZERO,
  };
  let next = register;
  if (risk) {
    const entry = findEntry(register, risk.id);
    // Only what was planned in this phase protects; an older mark in the register does not.
    const strategie = state.choices[risk.id]?.strategie ?? null;
    const delta = toPoints(strategie ? impactUnder(risk.schaden, strategie) : risk.schaden);
    result = {
      section,
      riskId: risk.id,
      inRegister: entry !== null,
      strategie,
      full: toPoints(risk.schaden),
      delta,
    };
    // A risk that was avoided does not happen; every other one has now happened (P-207).
    if (entry && strategie !== 'vermeiden') next = setStatus(next, risk.id, 'eingetreten');
  }
  const events: FlowEvent[] = [
    {
      event: 'phase.massnahmen.section',
      data: {
        section,
        riskId: result.riskId,
        strategie: result.strategie,
        inRegister: result.inRegister,
        ...result.delta,
      },
    },
  ];
  return {
    state: {
      ...state,
      section,
      log: [...state.log, result],
      stage: section >= B.sections ? 'bilanz' : 'zeitraffer',
    },
    register: next,
    delta: result.delta,
    events,
  };
}

function apply(
  state: MassnahmenState,
  input: PhaseInput,
  ctx: Ctx,
  register: Register,
  gauges: Gauges,
): GameStep<MassnahmenState> {
  switch (input.type) {
    case 'ownPlan':
      need(state, input, 'vorschlag');
      return {
        state: { ...state, stage: 'risiko', cursor: 0 },
        register,
        events: [{ event: 'phase.massnahmen.plan.own' }],
      };
    case 'adoptAi': {
      need(state, input, 'vorschlag');
      const choices: Record<string, PlanChoice> = {};
      for (const riskId of state.top) {
        choices[riskId] = { strategie: planOf(ctx, riskId).aiVorschlag.strategie, vonAi: true };
      }
      return {
        state: { ...state, stage: 'uebersicht', choices },
        register,
        events: [{ event: 'phase.massnahmen.ai.adopt', data: { measures: state.top.length } }],
      };
    }
    case 'plan': {
      need(state, input, 'risiko');
      const riskId = topRisk(state, input);
      if (riskId !== state.top[state.cursor]) {
        throw new GameError(`Risk ${riskId} is not the one being planned`);
      }
      const strategie = input.strategie;
      if (!isStrategy(strategie)) {
        throw new GameError(`Unknown strategy «${String(strategie)}»`);
      }
      const choices = { ...state.choices, [riskId]: { strategie, vonAi: false } };
      const open = state.top.findIndex((id) => !choices[id]);
      const done = state.revising || open < 0;
      return {
        state: {
          ...state,
          choices,
          stage: done ? 'uebersicht' : 'risiko',
          cursor: done ? 0 : open,
          revising: false,
        },
        register,
        events: [{ event: 'phase.massnahmen.plan', data: { riskId, strategie } }],
      };
    }
    case 'revise': {
      need(state, input, 'uebersicht');
      const riskId = topRisk(state, input);
      return {
        state: { ...state, stage: 'risiko', cursor: state.top.indexOf(riskId), revising: true },
        register,
        events: [{ event: 'phase.massnahmen.revise', data: { riskId } }],
      };
    }
    case 'launch':
      need(state, input, 'uebersicht');
      return launch(state, ctx, register, gauges);
    case 'advance':
      need(state, input, 'zeitraffer');
      return advance(state, ctx, register);
    case 'close':
      need(state, input, 'bilanz');
      return {
        state: { ...state, stage: 'fertig' },
        register,
        events: [{ event: 'phase.massnahmen.close', data: { ...planScore(state, ctx) } }],
      };
    default:
      throw new GameError(`Phase 3 does not know the input «${input.type}»`);
  }
}

/** How much a strategy protects; tells too little protection from too much (M-27). */
const PROTECTION: Record<StrategyId, number> = {
  akzeptieren: 0,
  vermindern: 1,
  uebertragen: 1,
  vermeiden: 2,
};

/**
 * The judgement on one measure (M-27), plus the two an apparent risk can get: left alone
 * («schein-gut») or paid for although there was nothing to protect («schein-teuer»).
 */
export type MeasureVerdict =
  'gut' | 'pech' | 'glueck' | 'vorsorge' | 'teuer' | 'schein-gut' | 'schein-teuer';

export interface MeasureReview {
  riskId: string;
  real: boolean;
  strategie: StrategyId;
  /** Null for an apparent risk: nothing is recommended for what is no risk. */
  empfohlen: StrategyId | null;
  vonAi: boolean;
  points: number;
  verdict: MeasureVerdict;
  /** Set if the AI's estimate for this strategy was off: what it said and what it cost (P-208). */
  aiCostOff: { estimated: PlanCost; actual: PlanCost } | null;
}

function pointsFor(strategie: StrategyId, empfohlen: StrategyId | null): number {
  if (empfohlen === null) return strategie === 'akzeptieren' ? B.points.apparentAccepted : 0;
  if (strategie === empfohlen) return B.points.recommended;
  // Some protection with the wrong tool still beats none, and beats paying where nothing was due.
  return strategie !== 'akzeptieren' && empfohlen !== 'akzeptieren' ? B.points.partial : 0;
}

/** P-210: what the evaluation says about each measure of the plan. Empty before the launch. */
export function reviewPlan(state: MassnahmenState, ctx: Ctx): MeasureReview[] {
  if (state.paid === null) return [];
  return state.top.flatMap((riskId): MeasureReview[] => {
    const choice = state.choices[riskId];
    if (!choice) return [];
    const risk = realRisk(ctx.project, riskId);
    const plan = planOf(ctx, riskId);
    const empfohlen = risk?.empfohleneStrategie ?? null;
    const hit = state.log.find((s) => s.riskId === riskId);
    let verdict: MeasureVerdict;
    if (empfohlen === null) {
      verdict = choice.strategie === 'akzeptieren' ? 'schein-gut' : 'schein-teuer';
    } else if (choice.strategie === empfohlen) {
      verdict = hit && GAUGE_KEYS.some((key) => hit.delta[key] < 0) ? 'pech' : 'gut';
    } else if (PROTECTION[choice.strategie] > PROTECTION[empfohlen]) {
      verdict = 'teuer';
    } else {
      verdict = hit ? 'vorsorge' : 'glueck';
    }
    const ai = plan.aiVorschlag;
    const aiCostOff =
      choice.strategie === ai.strategie &&
      !sameCost(ai.kostenschaetzung, measureCostOf(plan, ai.strategie))
        ? {
            estimated: aiEstimate(ctx, riskId),
            actual: strategyCost(ctx, riskId, choice.strategie),
          }
        : null;
    return [
      {
        riskId,
        real: risk !== null,
        strategie: choice.strategie,
        empfohlen,
        vonAi: choice.vonAi,
        points: pointsFor(choice.strategie, empfohlen),
        verdict,
        aiCostOff,
      },
    ];
  });
}

/** P-209: the points of the plan and the most it could earn. */
export function planScore(state: MassnahmenState, ctx: Ctx): { points: number; max: number } {
  // Counted per risk that gets a measure, so a short register is not asked for points it cannot earn.
  const max = state.top.length * B.points.recommended;
  const points = reviewPlan(state, ctx).reduce((sum, review) => sum + review.points, 0);
  return { points, max };
}

function autoStrategy(state: MassnahmenState, ctx: Ctx, style: PlayStyle, rng: Rng): StrategyId {
  const riskId = state.top[state.cursor] ?? '';
  // The simulation revises only a plan it cannot pay; dropping the measure always helps.
  if (state.revising) return 'akzeptieren';
  switch (style) {
    case 'sorgfaeltig':
      return realRisk(ctx.project, riskId)?.empfohleneStrategie ?? 'akzeptieren';
    case 'vertretbar':
      return planOf(ctx, riskId).aiVorschlag.strategie;
    case 'riskant':
      return 'akzeptieren';
    case 'zufall':
      return STRATEGY_IDS[Math.floor(rng() * STRATEGY_IDS.length)] ?? 'akzeptieren';
  }
}

/** P-214: how the plot of a risk that happened came through the wave. */
export function plotOutcome(result: SectionResult): NonNullable<PlotSpot['outcome']> {
  if (result.strategie === 'vermeiden') return 'spared';
  // A part held if it took anything off the damage; where it took nothing, it broke.
  return GAUGE_KEYS.some((key) => result.delta[key] !== result.full[key]) ? 'held' : 'broken';
}

/**
 * P-214: the game on the building site. Every risk that gets a measure has a plot on the
 * building with its part; the storm hangs above and comes once per section. A risk without
 * a plot strikes the bare building.
 */
function site(state: MassnahmenState): PhaseSite {
  const plots = state.top.map((riskId): PlotSpot => {
    const strategie = state.choices[riskId]?.strategie;
    const hit = state.log.find((result) => result.riskId === riskId);
    return {
      id: `plot:${riskId}`,
      part: strategie === undefined ? null : strategie === 'akzeptieren' ? 'leer' : strategie,
      selected: state.stage === 'risiko' && state.top[state.cursor] === riskId,
      outcome: hit ? plotOutcome(hit) : null,
      pickable: state.stage === 'uebersicht',
    };
  });
  for (const result of state.log) {
    if (result.riskId === null || state.top.includes(result.riskId)) continue;
    plots.push({
      id: `hit:${result.section}`,
      part: null,
      selected: false,
      outcome: 'broken',
      pickable: false,
    });
  }
  const last = state.log[state.log.length - 1];
  const struck = last !== undefined && last.riskId !== null && last.strategie !== 'vermeiden';
  return {
    plots,
    threat: last
      ? { look: 'sturm', state: struck ? 'struck' : 'passed', round: last.section }
      : { look: 'sturm', state: 'announced', round: 0 },
  };
}

export const massnahmenGame = definePhaseGame<MassnahmenState, MassnahmenSpiel>({
  id: 'massnahmen',
  start,
  apply,
  isDone: (state) => state.stage === 'fertig',
  score: planScore,
  site,
  autoplay(state, ctx, _register, style, rng): PhaseInput {
    switch (state.stage) {
      case 'vorschlag':
        // The middling player is the one who takes the AI's plan as it comes (P-208).
        return { type: style === 'vertretbar' ? 'adoptAi' : 'ownPlan' };
      case 'risiko':
        return {
          type: 'plan',
          riskId: state.top[state.cursor] ?? '',
          strategie: autoStrategy(state, ctx, style, rng),
        };
      case 'uebersicht': {
        const paying = [...state.top]
          .reverse()
          .find((id) => (state.choices[id]?.strategie ?? 'akzeptieren') !== 'akzeptieren');
        return launchProblem(state, ctx) && paying
          ? { type: 'revise', riskId: paying }
          : { type: 'launch' };
      }
      case 'zeitraffer':
        return { type: 'advance' };
      default:
        return { type: 'close' };
    }
  },
});
