import type { PhaseContent, Project, RiskLevel } from '../../content/project-schema.ts';
import type { MatrixSpiel } from '../../content/phases/matrix.ts';
import { PROBABILITIES } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { GameError } from '../game.ts';
import type {
  FlowEvent,
  GameScore,
  GameStep,
  PhaseContext,
  PhaseInput,
  PhaseSite,
  PlayStyle,
} from '../project/phase.ts';
import { definePhaseGame } from '../project/phase.ts';
import type { Register } from '../project/register.ts';
import {
  findRisk,
  flagAiUnchecked,
  levelValue,
  rankedEntries,
  rateEntry,
  setTopRisks,
} from '../project/register.ts';
import type { Rng } from '../rng.ts';
import type { SlabCrate } from '../scene.ts';

/**
 * Phase 2, «Risikomatrix» (P-150 ff.): every entry of the register is a card for a matrix of
 * three by three fields. The cards come one at a time. The player rates each with two
 * answers, learns at once whether it was right, and at the end picks the most important.
 * The AI proposes a field for every card and is partly wrong.
 */

const B = BALANCE.project.phases.matrix;

/** One field of the matrix. */
export interface Cell {
  w: RiskLevel;
  a: RiskLevel;
}

export interface MatrixCard {
  riskId: string;
  /** The field the AI proposes for the card (P-151). */
  ai: Cell;
  /** Where the player put the card; the field of the AI until then. */
  cell: Cell;
  /** True once the card is set down. That is final (P-152). */
  decided: boolean;
  /** The team has checked the card; it lies on its true field (P-153). */
  checked: boolean;
  /** The player took the field of the AI without answering (P-152). */
  accepted: boolean;
  /** Set down and found to be no risk at all. Such a card cannot be picked (P-156). */
  noRisk: boolean;
  /** The entry already carried the AI mark when the phase began; this game never removes it. */
  flaggedBefore: boolean;
}

export type MatrixStage = 'sort' | 'top' | 'review' | 'done';

export interface MatrixState {
  stage: MatrixStage;
  /** One card per entry of the register, in its order. */
  cards: readonly MatrixCard[];
  /** The one card in play: the open one, or the one whose answer is being shown (P-151). */
  focus: string | null;
  /** The answers given for the open card so far; they can change until it is set down. */
  aim: { w: RiskLevel | null; a: RiskLevel | null };
  /** The card in play has been set down and its answer is on show (P-154). */
  judged: boolean;
  /** The card before the one in play, while it slides to its true field in the picture. */
  settled: string | null;
  checksLeft: number;
  /** The cards chosen as the most important, in the order they were chosen. */
  picks: readonly string[];
}

export type MatrixContext = PhaseContext<MatrixSpiel>;

export type CardVerdict = 'richtig' | 'knapp' | 'daneben';

export interface CardReview {
  riskId: string;
  verdict: CardVerdict;
  /** Whether the field the AI proposed was the true one. */
  aiRight: boolean;
  picked: boolean;
  /** Whether the card truly belongs to the most important ones. */
  belongsToTop: boolean;
  /** P-158: where the player put the card, and where it truly belongs. */
  yours: Cell;
  truth: Cell;
}

const LOWEST: Cell = { w: 'tief', a: 'tief' };
const NO_AIM: MatrixState['aim'] = { w: null, a: null };

const sameCell = (x: Cell, y: Cell): boolean => x.w === y.w && x.a === y.a;

/** Steps between two fields, along both axes: 0 = same field, 4 = opposite corners. */
export function cellDistance(x: Cell, y: Cell): number {
  return Math.abs(levelValue(x.w) - levelValue(y.w)) + Math.abs(levelValue(x.a) - levelValue(y.a));
}

/**
 * Where a card truly belongs. An apparent risk has no rating of its own; it belongs in the
 * lowest corner, because nothing needs to be done about it (P-153).
 */
export function trueCell(project: Project, riskId: string): Cell {
  const risk = findRisk(project, riskId);
  return risk.art === 'echt' ? { w: risk.wahrscheinlichkeit, a: risk.auswirkung } : LOWEST;
}

/** Probability times impact of the true rating; an apparent risk never ranks. */
function trueScore(project: Project, riskId: string): number {
  const risk = findRisk(project, riskId);
  return risk.art === 'echt'
    ? levelValue(risk.wahrscheinlichkeit) * levelValue(risk.auswirkung)
    : 0;
}

const isReal = (project: Project, riskId: string): boolean =>
  findRisk(project, riskId).art === 'echt';

function realCards(state: MatrixState, project: Project): MatrixCard[] {
  return state.cards.filter((card) => isReal(project, card.riskId));
}

/** P-157: how many of the picks can be right at all. Fixed by the register at the start. */
function topSlots(state: MatrixState, project: Project): number {
  return Math.min(BALANCE.project.topRisks, realCards(state, project).length);
}

/**
 * P-157: a card belongs to the most important ones if it truly ranks at least as high as
 * the last of them. Ties at that border all count, so no pick is wrong by chance.
 */
function belongsToTop(state: MatrixState, project: Project, riskId: string): boolean {
  if (!isReal(project, riskId)) return false;
  const scores = realCards(state, project)
    .map((card) => trueScore(project, card.riskId))
    .sort((x, y) => y - x);
  const border = scores[topSlots(state, project) - 1] ?? 0;
  return trueScore(project, riskId) >= border;
}

export function verdictOf(card: MatrixCard, project: Project): CardVerdict {
  const distance = cellDistance(card.cell, trueCell(project, card.riskId));
  if (distance === 0) return 'richtig';
  return distance === 1 ? 'knapp' : 'daneben';
}

export const VERDICT_POINTS: Record<CardVerdict, number> = {
  richtig: B.points.exact,
  knapp: B.points.near,
  daneben: 0,
};

/** P-156: how many cards have to be picked. Cards found to be no risk do not count. */
export function requiredPicks(state: MatrixState): number {
  return Math.min(BALANCE.project.topRisks, state.cards.filter((card) => !card.noRisk).length);
}

export function openCards(state: MatrixState): MatrixCard[] {
  return state.cards.filter((card) => !card.decided);
}

/** P-158: what the closing screen shows per card, with the field it truly belongs on. */
export function reviewCards(state: MatrixState, project: Project): CardReview[] {
  return state.cards.map((card) => ({
    riskId: card.riskId,
    verdict: verdictOf(card, project),
    aiRight: sameCell(card.ai, trueCell(project, card.riskId)),
    picked: state.picks.includes(card.riskId),
    belongsToTop: belongsToTop(state, project, card.riskId),
    yours: { ...card.cell },
    truth: trueCell(project, card.riskId),
  }));
}

/** P-160: what is known about a risk before it is rated; null if the content has nothing. */
export function cardFacts(
  phase: PhaseContent<MatrixSpiel>,
  riskId: string,
): NonNullable<MatrixSpiel['tatsachen']>[number] | null {
  return phase.spiel.tatsachen?.find((f) => f.risiko === riskId) ?? null;
}

/** What the team says about a risk once it is resolved (P-160); null if the content has nothing. */
export function teamStatement(
  phase: PhaseContent<MatrixSpiel>,
  riskId: string,
): NonNullable<MatrixSpiel['teamAussagen']>[number] | null {
  return phase.spiel.teamAussagen?.find((s) => s.risiko === riskId) ?? null;
}

function start(ctx: MatrixContext, register: Register): MatrixState {
  const cards = register.entries.map((entry): MatrixCard => {
    const estimate = findRisk(ctx.project, entry.riskId).aiSchaetzung;
    const ai: Cell = { w: estimate.wahrscheinlichkeit, a: estimate.auswirkung };
    return {
      riskId: entry.riskId,
      ai,
      cell: ai,
      decided: false,
      checked: false,
      accepted: false,
      noRisk: false,
      flaggedBefore: entry.aiUngeprueft,
    };
  });
  return {
    // P-159: with an empty register there is nothing to sort; the game is over at once.
    stage: cards.length === 0 ? 'done' : 'sort',
    cards,
    focus: cards[0]?.riskId ?? null,
    aim: NO_AIM,
    judged: false,
    settled: null,
    checksLeft: B.teamChecks,
    picks: [],
  };
}

function expectStage(state: MatrixState, stage: MatrixStage, input: PhaseInput): void {
  if (state.stage !== stage) {
    throw new GameError(`Matrix: «${input.type}» is not possible in stage «${state.stage}»`);
  }
}

function cardOf(state: MatrixState, input: PhaseInput): MatrixCard {
  const riskId = input.riskId;
  const card =
    typeof riskId === 'string' ? state.cards.find((c) => c.riskId === riskId) : undefined;
  if (!card) throw new GameError(`Matrix: «${input.type}» names no card of this register`);
  return card;
}

/** P-151: only the one open card can be rated, and only until it is set down. */
function openCard(state: MatrixState, input: PhaseInput): MatrixCard {
  expectStage(state, 'sort', input);
  const card = cardOf(state, input);
  if (card.riskId !== state.focus || state.judged) {
    throw new GameError(`Matrix: ${card.riskId} is not the open card`);
  }
  return card;
}

function levelOf(input: PhaseInput, field: 'w' | 'a'): RiskLevel {
  const value = input[field];
  const level = PROBABILITIES.find((p) => p === value);
  if (!level) throw new GameError(`Matrix: «${field}» must be one of ${PROBABILITIES.join(', ')}`);
  return level;
}

function withCard(state: MatrixState, card: MatrixCard): MatrixState {
  return { ...state, cards: state.cards.map((c) => (c.riskId === card.riskId ? card : c)) };
}

/** P-152: an answer to one of the two questions, or to both at once from the picture. */
function aim(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  const card = openCard(state, input);
  if (input.w === undefined && input.a === undefined) {
    throw new GameError('Matrix: «aim» needs «w» or «a»');
  }
  const next = {
    w: input.w === undefined ? state.aim.w : levelOf(input, 'w'),
    a: input.a === undefined ? state.aim.a : levelOf(input, 'a'),
  };
  return {
    state: { ...state, aim: next },
    register,
    events: [
      {
        event: 'phase.matrix.aim',
        data: {
          riskId: card.riskId,
          w: next.w ? levelValue(next.w) : 0,
          a: next.a ? levelValue(next.a) : 0,
        },
      },
    ],
  };
}

/**
 * P-154: a card is set down for good. The register takes the true rating, because the answer
 * is shown right away; what the player chose stays on the card and decides the points.
 */
function settle(
  state: MatrixState,
  card: MatrixCard,
  change: Pick<MatrixCard, 'cell' | 'checked' | 'accepted'>,
  ctx: MatrixContext,
  register: Register,
): { state: MatrixState; register: Register } {
  const truth = trueCell(ctx.project, card.riskId);
  const noRisk = !isReal(ctx.project, card.riskId);
  const rated = rateEntry(register, card.riskId, {
    wahrscheinlichkeit: truth.w,
    auswirkung: truth.a,
    geprueft: change.checked,
  });
  return {
    state: {
      ...withCard(state, { ...card, ...change, decided: true, noRisk }),
      aim: NO_AIM,
      judged: true,
      settled: null,
    },
    // P-154: whoever takes the field of the AI has taken over its rating unchecked.
    register: flagAiUnchecked(rated, card.riskId, change.accepted || card.flaggedBefore),
  };
}

/** P-164: how hard a crate on `cell` strains the slab: 0 on its true field, up to 3. */
const strainLevel = (cell: Cell, truth: Cell): number =>
  B.strain.filter((from) => cellDistance(cell, truth) >= from).length;

/** P-164: what setting a card down on `cell` costs in stability. */
export function strainCost(project: Project, riskId: string, cell: Cell): number {
  const level = strainLevel(cell, trueCell(project, riskId));
  return level > 0 ? (B.strainCost[level - 1] ?? 0) : 0;
}

/** The stability a card set down wrongly takes; nothing for one that lies right. */
function strainDelta(
  project: Project,
  riskId: string,
  cell: Cell,
): Pick<GameStep<MatrixState>, 'delta'> {
  const cost = strainCost(project, riskId, cell);
  return cost > 0 ? { delta: { stabilitaet: -cost } } : {};
}

function place(
  state: MatrixState,
  input: PhaseInput,
  ctx: MatrixContext,
  register: Register,
): GameStep<MatrixState> {
  const card = openCard(state, input);
  const cell: Cell = { w: levelOf(input, 'w'), a: levelOf(input, 'a') };
  const change = { cell, checked: false, accepted: false };
  return {
    ...settle(state, card, change, ctx, register),
    ...strainDelta(ctx.project, card.riskId, cell),
    events: [
      {
        event: 'phase.matrix.place',
        data: {
          riskId: card.riskId,
          w: levelValue(cell.w),
          a: levelValue(cell.a),
          distance: cellDistance(cell, trueCell(ctx.project, card.riskId)),
          stabilitaet: -strainCost(ctx.project, card.riskId, cell),
        },
      },
    ],
  };
}

function accept(
  state: MatrixState,
  input: PhaseInput,
  ctx: MatrixContext,
  register: Register,
): GameStep<MatrixState> {
  const card = openCard(state, input);
  const change = { cell: card.ai, checked: false, accepted: true };
  return {
    ...settle(state, card, change, ctx, register),
    ...strainDelta(ctx.project, card.riskId, card.ai),
    events: [
      {
        event: 'phase.matrix.accept',
        data: {
          riskId: card.riskId,
          distance: cellDistance(card.ai, trueCell(ctx.project, card.riskId)),
          stabilitaet: -strainCost(ctx.project, card.riskId, card.ai),
        },
      },
    ],
  };
}

function check(
  state: MatrixState,
  input: PhaseInput,
  ctx: MatrixContext,
  register: Register,
): GameStep<MatrixState> {
  const card = openCard(state, input);
  if (state.checksLeft <= 0) throw new GameError('Matrix: no team checks left');
  const cell = trueCell(ctx.project, card.riskId);
  const checksLeft = state.checksLeft - 1;
  const settled = settle(state, card, { cell, checked: true, accepted: false }, ctx, register);
  return {
    state: { ...settled.state, checksLeft },
    register: settled.register,
    delta: { zeit: -B.checkCostTime },
    events: [
      {
        event: 'phase.matrix.check',
        data: {
          riskId: card.riskId,
          noRisk: !isReal(ctx.project, card.riskId),
          aiRight: sameCell(card.ai, cell),
          checksLeft,
        },
      },
    ],
  };
}

/** P-154, P-155: from the answer to the next card, or to the picks after the last one. */
function next(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  expectStage(state, 'sort', input);
  if (!state.judged) throw new GameError('Matrix: the open card is not set down yet');
  const following = state.cards.find((card) => !card.decided);
  return {
    state: following
      ? { ...state, focus: following.riskId, judged: false, settled: state.focus }
      : { ...state, stage: 'top', focus: null, judged: false, settled: state.focus },
    register,
    events: [{ event: 'phase.matrix.next', data: { open: openCards(state).length } }],
  };
}

function pick(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  expectStage(state, 'top', input);
  const card = cardOf(state, input);
  if (card.noRisk) throw new GameError(`Matrix: ${card.riskId} is no risk and cannot be picked`);
  const chosen = state.picks.includes(card.riskId);
  if (!chosen && state.picks.length >= requiredPicks(state)) {
    throw new GameError(`Matrix: only ${requiredPicks(state)} cards can be picked`);
  }
  const picks = chosen
    ? state.picks.filter((id) => id !== card.riskId)
    : [...state.picks, card.riskId];
  return {
    state: { ...state, picks },
    register,
    events: [
      {
        event: 'phase.matrix.pick',
        data: { riskId: card.riskId, picked: !chosen, count: picks.length },
      },
    ],
  };
}

/** P-156: the highest ranked cards by the matrix, in the order of P-34. */
function pickRanked(
  state: MatrixState,
  input: PhaseInput,
  register: Register,
): GameStep<MatrixState> {
  expectStage(state, 'top', input);
  const pickable = new Set(state.cards.filter((c) => !c.noRisk).map((c) => c.riskId));
  const picks = rankedEntries(register)
    .map((entry) => entry.riskId)
    .filter((riskId) => pickable.has(riskId))
    .slice(0, requiredPicks(state));
  return {
    state: { ...state, picks },
    register,
    events: [{ event: 'phase.matrix.pickRanked', data: { count: picks.length } }],
  };
}

function finish(
  state: MatrixState,
  input: PhaseInput,
  ctx: MatrixContext,
  register: Register,
): GameStep<MatrixState> {
  expectStage(state, 'top', input);
  const required = requiredPicks(state);
  if (state.picks.length !== required) {
    throw new GameError(`Matrix: ${state.picks.length} cards picked, ${required} are needed`);
  }
  const next: MatrixState = { ...state, stage: 'review' };
  const result = matrixScore(next, ctx.project);
  return {
    state: next,
    register: setTopRisks(register, state.picks),
    events: [
      {
        event: 'phase.matrix.finish',
        data: {
          points: result.points,
          max: result.max,
          picks: state.picks.length,
          checksUsed: B.teamChecks - state.checksLeft,
        },
      },
    ],
  };
}

function close(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  expectStage(state, 'review', input);
  return {
    state: { ...state, stage: 'done' },
    register,
    events: [{ event: 'phase.matrix.close' } satisfies FlowEvent],
  };
}

function apply(
  state: MatrixState,
  input: PhaseInput,
  ctx: MatrixContext,
  register: Register,
): GameStep<MatrixState> {
  switch (input.type) {
    case 'aim':
      return aim(state, input, register);
    case 'place':
      return place(state, input, ctx, register);
    case 'accept':
      return accept(state, input, ctx, register);
    case 'check':
      return check(state, input, ctx, register);
    case 'next':
      return next(state, input, register);
    case 'pick':
      return pick(state, input, register);
    case 'pickRanked':
      return pickRanked(state, input, register);
    case 'finish':
      return finish(state, input, ctx, register);
    case 'close':
      return close(state, input, register);
    default:
      throw new GameError(`Matrix: unknown input «${input.type}»`);
  }
}

export interface MatrixStrain {
  /** 0 = the crate just set down lies right, up to 3. */
  level: number;
  /** -1: rated too low, 1: too high, 0: right. */
  probability: -1 | 0 | 1;
  impact: -1 | 0 | 1;
}

const AT_REST: MatrixStrain = { level: 0, probability: 0, impact: 0 };

/**
 * P-164: how the slab takes the crate that was just set down. The level counts the steps to
 * its true field; the two signs say on which axis it was rated too high or too low. With the
 * next card the slab is at rest again.
 */
export function matrixStrain(state: MatrixState, project: Project): MatrixStrain {
  const card = state.judged ? state.cards.find((c) => c.riskId === state.focus) : undefined;
  if (!card || state.stage !== 'sort') return AT_REST;
  const truth = trueCell(project, card.riskId);
  return {
    level: strainLevel(card.cell, truth),
    probability: Math.sign(levelValue(card.cell.w) - levelValue(truth.w)) as -1 | 0 | 1,
    impact: Math.sign(levelValue(card.cell.a) - levelValue(truth.a)) as -1 | 0 | 1,
  };
}

const fieldOf = (cell: Cell) => ({ col: levelValue(cell.a) - 1, row: levelValue(cell.w) - 1 });

/**
 * P-165: the matrix as a slab on the building. Only crates that are set down stand on it,
 * each on its true field; the one whose answer is on show still stands where the player put
 * it. The open card floats above the field once both questions are answered.
 */
function site(state: MatrixState, ctx: MatrixContext): PhaseSite {
  const strain = matrixStrain(state, ctx.project);
  const verdicts = { richtig: 'right', knapp: 'near', daneben: 'wrong' } as const;
  const reviewed = state.stage === 'review' || state.stage === 'done';
  const crates: SlabCrate[] = [];
  for (const card of state.cards) {
    const inPlay = state.stage === 'sort' && card.riskId === state.focus;
    const own = fieldOf(card.cell);
    if (!card.decided) {
      const { w, a } = state.aim;
      if (!inPlay || !w || !a) continue;
      crates.push({
        id: card.riskId,
        ...fieldOf({ w, a }),
        look: 'open',
        selected: true,
        strapped: false,
        verdict: null,
        from: null,
      });
      continue;
    }
    const truth = fieldOf(trueCell(ctx.project, card.riskId));
    // P-154: while its answer is on show the crate stands where it was put, with its verdict.
    const at = inPlay ? own : truth;
    const moved = at.col !== own.col || at.row !== own.row;
    crates.push({
      id: card.riskId,
      ...at,
      look: card.checked ? 'checked' : 'placed',
      selected: false,
      strapped: state.picks.includes(card.riskId),
      verdict: inPlay || reviewed ? verdicts[verdictOf(card, ctx.project)] : null,
      // Only the crate that was resolved last slides; the others have long arrived.
      from: moved && card.riskId === state.settled ? own : null,
    });
  }
  // The slab sinks where too much weight was put: to the right for the impact, to the back
  // for the probability, as the matrix is drawn.
  const length = Math.hypot(strain.impact, strain.probability) || 1;
  const reach = strain.level / B.strain.length;
  return {
    slab: {
      crates,
      tilt: {
        x: (strain.impact / length) * reach,
        z: (-strain.probability / length) * reach,
      },
      strain: strain.level,
      movable: state.stage === 'sort' && !state.judged,
    },
  };
}

/** P-157: two points for a card on its true field, one for the field next to it, one per right pick. */
export function matrixScore(state: MatrixState, project: Project): GameScore {
  const forCards = state.cards
    .filter((card) => card.decided)
    .reduce((sum, card) => sum + VERDICT_POINTS[verdictOf(card, project)], 0);
  // Picks count once they are final; before that they can still change.
  const final = state.stage === 'review' || state.stage === 'done';
  const rightPicks = final
    ? state.picks.filter((riskId) => belongsToTop(state, project, riskId)).length
    : 0;
  return {
    points: forCards + rightPicks * B.points.top,
    max: state.cards.length * B.points.exact + topSlots(state, project) * B.points.top,
  };
}

const placeAt = (card: MatrixCard, cell: Cell): PhaseInput => ({
  type: 'place',
  riskId: card.riskId,
  w: cell.w,
  a: cell.a,
});

/** How far the AI is off for this card; what a check would uncover. */
const aiError = (card: MatrixCard, project: Project): number =>
  cellDistance(card.ai, trueCell(project, card.riskId));

function sortMove(state: MatrixState, ctx: MatrixContext, style: PlayStyle, rng: Rng): PhaseInput {
  if (state.judged) return { type: 'next' };
  const open = openCards(state);
  const card = open.find((c) => c.riskId === state.focus);
  if (!card) return { type: 'next' };
  if (style === 'zufall') {
    if (state.checksLeft > 0 && rng() < 0.25) return { type: 'check', riskId: card.riskId };
    const level = () => PROBABILITIES[Math.floor(rng() * PROBABILITIES.length)] ?? 'tief';
    return placeAt(card, { w: level(), a: level() });
  }
  if (style === 'riskant') return { type: 'accept', riskId: card.riskId };
  const error = aiError(card, ctx.project);
  if (style === 'sorgfaeltig') {
    // The careful player spends the checks where the AI is furthest off among the cards
    // still to come, and rates the rest rightly.
    const worst = open
      .map((c) => aiError(c, ctx.project))
      .sort((x, y) => y - x)
      .slice(0, state.checksLeft);
    const worth = error >= 1 && worst.length > 0 && error >= (worst[worst.length - 1] ?? 0);
    return worth
      ? { type: 'check', riskId: card.riskId }
      : placeAt(card, trueCell(ctx.project, card.riskId));
  }
  // The middling player checks half of the possible times, and only gross errors.
  const used = B.teamChecks - state.checksLeft;
  return used < Math.floor(B.teamChecks / 2) && error >= 2
    ? { type: 'check', riskId: card.riskId }
    : { type: 'accept', riskId: card.riskId };
}

function topMove(state: MatrixState, ctx: MatrixContext, style: PlayStyle, rng: Rng): PhaseInput {
  const required = requiredPicks(state);
  if (state.picks.length === required) return { type: 'finish' };
  const free = state.cards.filter((c) => !c.noRisk && !state.picks.includes(c.riskId));
  if (style === 'zufall') {
    const card = free[Math.floor(rng() * free.length)];
    return { type: 'pick', riskId: card?.riskId ?? '' };
  }
  if (style === 'sorgfaeltig') {
    const best = [...free].sort(
      (x, y) => trueScore(ctx.project, y.riskId) - trueScore(ctx.project, x.riskId),
    )[0];
    return { type: 'pick', riskId: best?.riskId ?? '' };
  }
  if (style === 'riskant') {
    // P-161: the risky player does not look at the matrix and takes the first cards.
    return { type: 'pick', riskId: free[0]?.riskId ?? '' };
  }
  return { type: 'pickRanked' };
}

function autoplay(
  state: MatrixState,
  ctx: MatrixContext,
  _register: Register,
  style: PlayStyle,
  rng: Rng,
): PhaseInput {
  if (state.stage === 'sort') return sortMove(state, ctx, style, rng);
  if (state.stage === 'top') return topMove(state, ctx, style, rng);
  return { type: 'close' };
}

export const matrixGame = definePhaseGame<MatrixState, MatrixSpiel>({
  id: 'matrix',
  start,
  apply,
  isDone: (state) => state.stage === 'done',
  score: (state, ctx) => matrixScore(state, ctx.project),
  autoplay,
  site,
});
