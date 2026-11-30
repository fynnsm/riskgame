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
 * Phase 2, «Sortierpuzzle» (P-150 ff.): every entry of the register is a card in a matrix of
 * three by three fields. The AI has sorted them already and is partly wrong. The player
 * decides each card, may have a few checked by the team, and then picks the most important.
 */

const B = BALANCE.project.phases.matrix;

/** One field of the matrix. */
export interface Cell {
  w: RiskLevel;
  a: RiskLevel;
}

export interface MatrixCard {
  riskId: string;
  /** Where the AI put the card (P-151). */
  ai: Cell;
  /** Where the card lies now. */
  cell: Cell;
  /** False while the card still lies where the AI put it and nobody has decided on it. */
  decided: boolean;
  /** The team has checked the card; it lies on its true field and stays there (P-153). */
  checked: boolean;
  /** The check showed that this is no risk at all. Such a card cannot be picked (P-156). */
  noRisk: boolean;
  /** The entry already carried the AI mark when the phase began; this game never removes it. */
  flaggedBefore: boolean;
}

export type MatrixStage = 'sort' | 'top' | 'review' | 'done';

export interface MatrixState {
  stage: MatrixStage;
  /** One card per entry of the register, in its order. */
  cards: readonly MatrixCard[];
  /** The card the player is looking at. Held here so that a reload returns to it (P-51). */
  focus: string | null;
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

function verdictOf(card: MatrixCard, project: Project): CardVerdict {
  const distance = cellDistance(card.cell, trueCell(project, card.riskId));
  if (distance === 0) return 'richtig';
  return distance === 1 ? 'knapp' : 'daneben';
}

const VERDICT_POINTS: Record<CardVerdict, number> = {
  richtig: B.points.exact,
  knapp: B.points.near,
  daneben: 0,
};

/** P-156: how many cards have to be picked. Cards the team found to be no risk do not count. */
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

/** What the team says about a risk it has checked (P-160); null if the content has nothing. */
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
      noRisk: false,
      flaggedBefore: entry.aiUngeprueft,
    };
  });
  return {
    // P-159: with an empty register there is nothing to sort; the game is over at once.
    stage: cards.length === 0 ? 'done' : 'sort',
    cards,
    focus: cards[0]?.riskId ?? null,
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

function levelOf(input: PhaseInput, field: 'w' | 'a'): RiskLevel {
  const value = input[field];
  const level = PROBABILITIES.find((p) => p === value);
  if (!level) throw new GameError(`Matrix: «${field}» must be one of ${PROBABILITIES.join(', ')}`);
  return level;
}

function withCard(state: MatrixState, card: MatrixCard): MatrixState {
  return { ...state, cards: state.cards.map((c) => (c.riskId === card.riskId ? card : c)) };
}

function place(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  expectStage(state, 'sort', input);
  const card = cardOf(state, input);
  if (card.checked) {
    throw new GameError(`Matrix: ${card.riskId} was checked by the team and stays where it is`);
  }
  const cell: Cell = { w: levelOf(input, 'w'), a: levelOf(input, 'a') };
  const fromAi = sameCell(cell, card.ai);
  const rated = rateEntry(register, card.riskId, {
    wahrscheinlichkeit: cell.w,
    auswirkung: cell.a,
    geprueft: false,
  });
  return {
    state: withCard(state, { ...card, cell, decided: true }),
    // P-154: whoever leaves a card on the field of the AI has taken over its rating unchecked.
    register: flagAiUnchecked(rated, card.riskId, fromAi || card.flaggedBefore),
    events: [
      {
        event: 'phase.matrix.place',
        data: {
          riskId: card.riskId,
          w: levelValue(cell.w),
          a: levelValue(cell.a),
          fromAi,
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
  expectStage(state, 'sort', input);
  const card = cardOf(state, input);
  if (card.checked) throw new GameError(`Matrix: ${card.riskId} is already checked`);
  if (state.checksLeft <= 0) throw new GameError('Matrix: no team checks left');
  const cell = trueCell(ctx.project, card.riskId);
  const noRisk = !isReal(ctx.project, card.riskId);
  const rated = rateEntry(register, card.riskId, {
    wahrscheinlichkeit: cell.w,
    auswirkung: cell.a,
    geprueft: true,
  });
  const checksLeft = state.checksLeft - 1;
  return {
    state: {
      ...withCard(state, { ...card, cell, decided: true, checked: true, noRisk }),
      checksLeft,
    },
    register: flagAiUnchecked(rated, card.riskId, card.flaggedBefore),
    delta: { zeit: -B.checkCostTime },
    events: [
      {
        event: 'phase.matrix.check',
        data: { riskId: card.riskId, noRisk, aiRight: sameCell(card.ai, cell), checksLeft },
      },
    ],
  };
}

function show(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  expectStage(state, 'sort', input);
  const card = cardOf(state, input);
  return {
    state: { ...state, focus: card.riskId },
    register,
    events: [{ event: 'phase.matrix.show', data: { riskId: card.riskId } }],
  };
}

function rank(state: MatrixState, input: PhaseInput, register: Register): GameStep<MatrixState> {
  expectStage(state, 'sort', input);
  const open = openCards(state).length;
  if (open > 0) throw new GameError(`Matrix: ${open} cards are not decided yet`);
  return {
    state: { ...state, stage: 'top', focus: null },
    register,
    events: [{ event: 'phase.matrix.rank', data: { cards: state.cards.length } }],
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

/** P-156: the highest ranked cards by the player's own matrix, in the order of P-34. */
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
    case 'place':
      return place(state, input, register);
    case 'check':
      return check(state, input, ctx, register);
    case 'show':
      return show(state, input, register);
    case 'rank':
      return rank(state, input, register);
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
  /** 0 = every crate lies right, up to 3. */
  level: number;
  /** -1: rated too low on the whole, 1: too high, 0: balanced. */
  probability: -1 | 0 | 1;
  impact: -1 | 0 | 1;
}

/**
 * P-164: how wrongly the weight lies. The level counts the steps between every card and its
 * true field; the two signs say whether the player rates too high or too low on the whole.
 * That is all the slab gives away: which card is wrong, it does not say.
 */
export function matrixStrain(state: MatrixState, project: Project): MatrixStrain {
  let steps = 0;
  let w = 0;
  let a = 0;
  for (const card of state.cards) {
    const truth = trueCell(project, card.riskId);
    steps += cellDistance(card.cell, truth);
    w += levelValue(card.cell.w) - levelValue(truth.w);
    a += levelValue(card.cell.a) - levelValue(truth.a);
  }
  return {
    level: B.strain.filter((from) => steps >= from).length,
    probability: Math.sign(w) as -1 | 0 | 1,
    impact: Math.sign(a) as -1 | 0 | 1,
  };
}

/** P-165: the matrix as a slab on the building: one crate per card, on the field it lies on. */
function site(state: MatrixState, ctx: MatrixContext): PhaseSite {
  const strain = matrixStrain(state, ctx.project);
  const reviewed = state.stage === 'review' || state.stage === 'done';
  const verdicts = { richtig: 'right', knapp: 'near', daneben: 'wrong' } as const;
  const crates = state.cards.map((card): SlabCrate => {
    let look: SlabCrate['look'] = card.decided ? 'placed' : 'open';
    if (card.checked) look = 'checked';
    const own = { col: levelValue(card.cell.a) - 1, row: levelValue(card.cell.w) - 1 };
    // P-158: the inspection puts every crate where it belongs. The points were counted before.
    const truth = trueCell(ctx.project, card.riskId);
    const at = reviewed ? { col: levelValue(truth.a) - 1, row: levelValue(truth.w) - 1 } : own;
    return {
      id: card.riskId,
      ...at,
      look,
      selected: state.stage === 'sort' && card.riskId === state.focus,
      strapped: state.picks.includes(card.riskId),
      verdict: reviewed ? verdicts[verdictOf(card, ctx.project)] : null,
      from: at.col === own.col && at.row === own.row ? null : own,
    };
  });
  // With every crate where it belongs the slab comes to rest.
  if (reviewed) {
    return { slab: { crates, tilt: { x: 0, z: 0 }, strain: 0, movable: false } };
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
      movable: state.stage === 'sort',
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
  const open = openCards(state);
  const [first] = open;
  if (!first) return { type: 'rank' };
  if (style === 'zufall') {
    const card = open[Math.floor(rng() * open.length)] ?? first;
    if (state.checksLeft > 0 && rng() < 0.25) return { type: 'check', riskId: card.riskId };
    const level = () => PROBABILITIES[Math.floor(rng() * PROBABILITIES.length)] ?? 'tief';
    return placeAt(card, { w: level(), a: level() });
  }
  if (style === 'riskant') return placeAt(first, first.ai);
  // The careful player spends every check where the AI is furthest off; the middling one
  // only half of them, and only on gross errors.
  const used = B.teamChecks - state.checksLeft;
  const mayCheck =
    style === 'sorgfaeltig' ? state.checksLeft > 0 : used < Math.floor(B.teamChecks / 2);
  const worst = [...open].sort((x, y) => aiError(y, ctx.project) - aiError(x, ctx.project))[0];
  const threshold = style === 'sorgfaeltig' ? 1 : 2;
  if (mayCheck && worst && aiError(worst, ctx.project) >= threshold) {
    return { type: 'check', riskId: worst.riskId };
  }
  return style === 'sorgfaeltig'
    ? placeAt(first, trueCell(ctx.project, first.riskId))
    : placeAt(first, first.ai);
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
  // Both others trust their own matrix. Should it have left picks over, they start again from it.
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
