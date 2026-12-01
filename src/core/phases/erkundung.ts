import type { Clue, ErkundungSpiel } from '../../content/phases/erkundung.ts';
import { cleanWording } from '../../content/phases/erkundung.ts';
import type { Risk } from '../../content/project-schema.ts';
import type { TourPlace } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { GameError } from '../game.ts';
import type { Gauges } from '../gauges.ts';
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
import { addEntry, findEntry, findRisk, removeEntry } from '../project/register.ts';
import { ringSlots } from '../project/site.ts';
import type { Rng } from '../rng.ts';
import { createRng, shuffle } from '../rng.ts';
import type { SiteSlot, TourMarker } from '../scene.ts';

const B = BALANCE.project.phases.erkundung;

type Ctx = PhaseContext<ErkundungSpiel>;
/** What reading the content needs; the screen has this much of the context too. */
type ContentCtx = Pick<Ctx, 'project' | 'phase'>;

/** In `ClueState.options`: the clean wording. Other values are indices into `varianten`. */
export const CLEAN = -1;

export type ClueDecision = 'offen' | 'aufgenommen' | 'verworfen';

/** One clue of this run and what the player has done with it. */
export interface ClueState {
  clueId: string;
  riskId: string;
  ort: string;
  /** Whether the risk behind the clue is a real one. The screen shows this in the review only. */
  real: boolean;
  /** The three wordings in the order the player sees them (P-104). */
  options: number[];
  /** Examined on the spot. */
  seen: boolean;
  decision: ClueDecision;
  /** Index into `options` of the wording chosen; null if not entered at the clue. */
  wording: number | null;
  /** The entry is worded cleanly. */
  clean: boolean;
  /** Taken over from the AI without a look at the clue (P-105). */
  unchecked: boolean;
  /** Was in the register before the exploration began; stays as it is (P-108). */
  fixed: boolean;
  /** Decided at the clue. That is final, and from then on the answer is shown (P-103). */
  judged: boolean;
}

/** Where the player stands. Part of the state so that a reload leads back to the same view. */
export type Where =
  | { kind: 'overview' }
  | { kind: 'place'; ort: string }
  | { kind: 'clue'; clueId: string }
  | { kind: 'ai' };

export interface ErkundungState {
  clues: ClueState[];
  where: Where;
  stepsLeft: number;
  extraBought: number;
  /** Time left as far as the game knows it: only its own extra steps change it. */
  zeit: number;
  /** The risks the AI will name, fixed at the start (M-03). */
  suggestions: string[];
  brainstormed: boolean;
  /** P-118: the places that have something to examine, in the order they open. */
  route: string[];
  /** P-118: how many places of `route` are open. */
  opened: number;
  stage: 'erkunden' | 'auswertung' | 'fertig';
}

function clueContent(ctx: ContentCtx, clueId: string): Clue {
  const clue = ctx.phase.spiel.hinweise.find((h) => h.id === clueId);
  if (!clue) throw new GameError(`Unknown clue ${clueId}`);
  return clue;
}

function start(ctx: Ctx, register: Register, gauges: Gauges): ErkundungState {
  const rng = createRng(ctx.seed);
  const clues = [...ctx.draw.echt, ...ctx.draw.schein].map((riskId): ClueState => {
    const risk = findRisk(ctx.project, riskId);
    const clue = ctx.phase.spiel.hinweise.find((h) => h.risiko === riskId);
    if (!clue) throw new GameError(`Risk ${riskId} has no clue in phase ${ctx.phase.nummer}`);
    const entry = findEntry(register, riskId);
    return {
      clueId: clue.id,
      riskId,
      ort: risk.ort,
      real: risk.art === 'echt',
      options: [CLEAN, ...clue.varianten.map((_, i) => i)],
      seen: false,
      decision: entry ? 'aufgenommen' : 'offen',
      wording: null,
      clean: entry?.sauberFormuliert ?? false,
      unchecked: entry?.aiUngeprueft ?? false,
      fixed: entry !== null,
      judged: false,
    };
  });
  const mixed = shuffle(clues, rng).map((clue) => ({
    ...clue,
    options: shuffle(clue.options, rng),
  }));
  const open = (real: boolean) => mixed.filter((c) => c.real === real && !c.fixed);
  const suggestions = shuffle(
    [
      ...shuffle(open(true), rng).slice(0, B.brainstorm.echt),
      ...shuffle(open(false), rng).slice(0, B.brainstorm.schein),
    ],
    rng,
  ).map((c) => c.riskId);
  const route = ctx.project.orte
    .map((o) => o.id)
    .filter((ort) => mixed.some((c) => c.ort === ort && !c.fixed));
  return {
    clues: mixed,
    where: { kind: 'overview' },
    stepsLeft: B.steps,
    extraBought: 0,
    zeit: gauges.zeit,
    suggestions,
    brainstormed: false,
    route,
    opened: Math.min(1, route.length),
    stage: 'erkunden',
  };
}

/** P-118: a place is locked while the exploration has not reached it yet. */
export function isLocked(state: ErkundungState, ort: string): boolean {
  return state.route.indexOf(ort) >= state.opened;
}

/** P-118: the place that opens next; null once all are open. */
export function nextPlace(state: ErkundungState): string | null {
  return state.route[state.opened] ?? null;
}

/** P-118: a clue that can still be examined at an open place. */
export function canExamine(state: ErkundungState, clue: ClueState): boolean {
  return !clue.seen && !clue.fixed && !isLocked(state, clue.ort);
}

/** P-105: the AI is asked once, and only after the first place. */
export function canBrainstorm(state: ErkundungState): boolean {
  return (
    state.stage === 'erkunden' &&
    !state.brainstormed &&
    state.stepsLeft >= B.brainstorm.costSteps &&
    (state.opened > 1 || state.route.length <= 1)
  );
}

/** P-103: whether the decision at the clue was right; null before it is made. */
export function clueVerdict(clue: ClueState): 'right' | 'wrong' | null {
  if (!clue.judged) return null;
  return clue.real === (clue.decision === 'aufgenommen') ? 'right' : 'wrong';
}

export interface ErkundungCounts {
  /** Real risks in the register. */
  found: number;
  /** Apparent risks in the register. */
  apparent: number;
  /** Real risks in the register that are worded cleanly. */
  clean: number;
  /** Entries taken over from the AI unchecked. */
  unchecked: number;
  /** Clues the player has neither examined nor decided about. */
  unexamined: number;
}

export function erkundungCounts(state: ErkundungState): ErkundungCounts {
  const entered = state.clues.filter((c) => c.decision === 'aufgenommen');
  return {
    found: entered.filter((c) => c.real).length,
    apparent: entered.filter((c) => !c.real).length,
    clean: entered.filter((c) => c.real && c.clean).length,
    unchecked: entered.filter((c) => c.unchecked).length,
    unexamined: state.clues.filter((c) => !c.seen && c.decision === 'offen').length,
  };
}

const tier = (bars: readonly { from: number; points: number }[], value: number): number =>
  bars.find((bar) => value >= bar.from)?.points ?? 0;

const MAX_POINTS =
  Math.max(...B.points.found.map((b) => b.points)) +
  B.points.sorted.points +
  Math.max(...B.points.clean.map((b) => b.points));

/** P-107. */
function score(state: ErkundungState): GameScore {
  const { found, apparent, clean } = erkundungCounts(state);
  const sorted = apparent === 0 && found >= B.points.sorted.minFound ? B.points.sorted.points : 0;
  return {
    points: tier(B.points.found, found) + sorted + tier(B.points.clean, clean),
    max: MAX_POINTS,
  };
}

/** P-102: an extra step costs time and must leave some. */
export function canBuyStep(state: ErkundungState): boolean {
  return (
    state.stage === 'erkunden' &&
    state.extraBought < B.extraSteps.max &&
    state.zeit > B.extraSteps.costTime
  );
}

export interface Wording {
  text: string;
  clean: boolean;
  /** What is wrong with it; null for the clean wording. */
  flaw: string | null;
}

/** The wording behind option `index` of a clue, as the player reads it. */
export function wordingOf(ctx: ContentCtx, clue: ClueState, index: number): Wording {
  const key = Number.isInteger(index) ? clue.options[index] : undefined;
  if (key === undefined) throw new GameError(`Unknown wording ${String(index)} of ${clue.clueId}`);
  const content = clueContent(ctx, clue.clueId);
  if (key === CLEAN) {
    const risk: Risk = findRisk(ctx.project, clue.riskId);
    return { text: cleanWording(risk, content), clean: true, flaw: null };
  }
  const variant = content.varianten[key];
  if (!variant) throw new GameError(`Unknown wording ${String(index)} of ${clue.clueId}`);
  return { text: variant.text, clean: false, flaw: variant.mangel };
}

export interface ReviewItem {
  clue: Clue;
  risk: Risk;
  state: ClueState;
  entered: boolean;
  /** A real risk is in the register, or an apparent one is not. */
  correct: boolean;
  clean: boolean;
  unchecked: boolean;
  /** The wording the player chose; null if the entry was not made at the clue. */
  wording: string | null;
  flaw: string | null;
}

export interface ErkundungReview {
  /** Every clue the player has examined, decided about or found in the register. */
  items: ReviewItem[];
  /** The rest is only counted: what is missing, the team reports later (P-23). */
  unexamined: number;
  counts: ErkundungCounts;
  score: GameScore;
}

/** What there is to say about one clue: in its answer (P-103) and in the review (P-106). */
export function reviewOf(c: ClueState, ctx: ContentCtx): ReviewItem {
  const entered = c.decision === 'aufgenommen';
  const chosen = entered && c.wording !== null ? wordingOf(ctx, c, c.wording) : null;
  return {
    clue: clueContent(ctx, c.clueId),
    risk: findRisk(ctx.project, c.riskId),
    state: c,
    entered,
    correct: c.real === entered,
    clean: entered && c.clean,
    unchecked: entered && c.unchecked,
    wording: chosen?.text ?? null,
    flaw: chosen?.flaw ?? null,
  };
}

/** P-106: what the exploration shows once it is finished. */
export function erkundungReview(state: ErkundungState, ctx: ContentCtx): ErkundungReview {
  const items = state.clues
    .filter((c) => c.seen || c.decision !== 'offen')
    .map((c) => reviewOf(c, ctx));
  const counts = erkundungCounts(state);
  return { items, unexamined: counts.unexamined, counts, score: score(state) };
}

function text(input: PhaseInput, field: string): string {
  const value = input[field];
  if (typeof value !== 'string' || value.length === 0) {
    throw new GameError(`Input «${input.type}» needs «${field}»`);
  }
  return value;
}

function clueById(state: ErkundungState, clueId: string): ClueState {
  const clue = state.clues.find((c) => c.clueId === clueId);
  if (!clue) throw new GameError(`Clue ${clueId} is not part of this run`);
  return clue;
}

function withClue(state: ErkundungState, clueId: string, change: Partial<ClueState>): ClueState[] {
  return state.clues.map((c) => (c.clueId === clueId ? { ...c, ...change } : c));
}

/** The clue the player is looking at, for the one decision about it (P-103). */
function openClue(state: ErkundungState, input: PhaseInput): ClueState {
  const clue = clueById(state, text(input, 'clueId'));
  if (state.where.kind !== 'clue' || state.where.clueId !== clue.clueId) {
    throw new GameError(`Clue ${clue.clueId} is not open`);
  }
  if (clue.judged) throw new GameError(`Clue ${clue.clueId} is already decided`);
  return clue;
}

/** A suggestion of the AI that can still be adopted or rejected without a look (P-105). */
function suggestion(state: ErkundungState, input: PhaseInput): ClueState {
  if (!state.brainstormed) throw new GameError('The brainstorming of the AI has not run yet');
  const riskId = text(input, 'riskId');
  const clue = state.clues.find((c) => c.riskId === riskId);
  if (!clue || !state.suggestions.includes(riskId)) {
    throw new GameError(`Risk ${riskId} was not suggested by the AI`);
  }
  if (clue.seen) throw new GameError(`Clue ${clue.clueId} is examined: decide at the clue`);
  return clue;
}

const without = (register: Register, riskId: string): Register =>
  findEntry(register, riskId) ? removeEntry(register, riskId) : register;

function adopt(register: Register, clue: ClueState, phaseNr: number): Register {
  return addEntry(register, {
    riskId: clue.riskId,
    origin: 'erkundung',
    phase: phaseNr,
    // The list of the AI names a topic, not cause, event and consequence.
    sauberFormuliert: false,
    aiUngeprueft: true,
  });
}

const ADOPTED: Partial<ClueState> = {
  decision: 'aufgenommen',
  wording: null,
  clean: false,
  unchecked: true,
};

function apply(
  state: ErkundungState,
  input: PhaseInput,
  ctx: Ctx,
  register: Register,
  gauges: Gauges,
): GameStep<ErkundungState> {
  if (state.stage === 'fertig') throw new GameError('The exploration is over');
  if (state.stage === 'auswertung') {
    if (input.type !== 'close') {
      throw new GameError(`The review of the exploration takes only «close», not «${input.type}»`);
    }
    return { state: { ...state, stage: 'fertig' }, register };
  }
  const phaseNr = ctx.phase.nummer;
  const event = (name: string, data: FlowEvent['data']): FlowEvent[] => [
    { event: `phase.erkundung.${name}`, data },
  ];

  switch (input.type) {
    case 'overview':
      return { state: { ...state, where: { kind: 'overview' } }, register };
    case 'ai':
      return { state: { ...state, where: { kind: 'ai' } }, register };
    case 'visit': {
      const ort = text(input, 'ort');
      if (!ctx.project.orte.some((o) => o.id === ort)) throw new GameError(`Unknown place ${ort}`);
      if (isLocked(state, ort)) throw new GameError(`Place ${ort} is not open yet`);
      return {
        state: { ...state, where: { kind: 'place', ort } },
        register,
        events: event('visit', { ort }),
      };
    }
    case 'nextPlace': {
      const ort = nextPlace(state);
      if (ort === null) throw new GameError('Every place is open already');
      const opened = state.opened + 1;
      return {
        state: { ...state, opened, where: { kind: 'place', ort } },
        register,
        events: event('place', { ort, opened }),
      };
    }
    case 'open': {
      const clue = clueById(state, text(input, 'clueId'));
      if (!clue.seen) throw new GameError(`Clue ${clue.clueId} is not examined yet`);
      return { state: { ...state, where: { kind: 'clue', clueId: clue.clueId } }, register };
    }
    case 'examine': {
      const clue = clueById(state, text(input, 'clueId'));
      if (clue.fixed) throw new GameError(`Risk ${clue.riskId} is already in the register`);
      if (clue.seen) throw new GameError(`Clue ${clue.clueId} is already examined`);
      if (state.where.kind !== 'place' || state.where.ort !== clue.ort) {
        throw new GameError(`Clue ${clue.clueId} is not at the place the player is at`);
      }
      if (state.stepsLeft < 1) throw new GameError('No steps left to examine a clue');
      const stepsLeft = state.stepsLeft - 1;
      return {
        state: {
          ...state,
          clues: withClue(state, clue.clueId, { seen: true }),
          where: { kind: 'clue', clueId: clue.clueId },
          stepsLeft,
        },
        register,
        events: event('examine', { clueId: clue.clueId, riskId: clue.riskId, stepsLeft }),
      };
    }
    case 'fly': {
      // P-114: the drone flies to a place in the picture. That is a visit and, for a clue
      // not yet examined, the examination in one move.
      const clue = clueById(state, text(input, 'clueId'));
      if (clue.fixed) throw new GameError(`Risk ${clue.riskId} is already in the register`);
      const where: Where = { kind: 'clue', clueId: clue.clueId };
      if (clue.seen) return { state: { ...state, where }, register };
      if (isLocked(state, clue.ort)) throw new GameError(`Place ${clue.ort} is not open yet`);
      if (state.stepsLeft < 1) throw new GameError('No steps left to examine a clue');
      const stepsLeft = state.stepsLeft - 1;
      return {
        state: { ...state, clues: withClue(state, clue.clueId, { seen: true }), where, stepsLeft },
        register,
        events: event('examine', { clueId: clue.clueId, riskId: clue.riskId, stepsLeft }),
      };
    }
    case 'enter': {
      const clue = openClue(state, input);
      const index = typeof input.wording === 'number' ? input.wording : Number.NaN;
      const { clean } = wordingOf(ctx, clue, index);
      const entered = addEntry(without(register, clue.riskId), {
        riskId: clue.riskId,
        origin: 'erkundung',
        phase: phaseNr,
        sauberFormuliert: clean,
      });
      return {
        state: {
          ...state,
          clues: withClue(state, clue.clueId, {
            decision: 'aufgenommen',
            wording: index,
            clean,
            unchecked: false,
            judged: true,
          }),
        },
        register: entered,
        events: event('enter', {
          clueId: clue.clueId,
          riskId: clue.riskId,
          clean,
          right: clue.real,
        }),
      };
    }
    case 'dismiss': {
      const clue = openClue(state, input);
      return {
        state: {
          ...state,
          clues: withClue(state, clue.clueId, {
            decision: 'verworfen',
            wording: null,
            clean: false,
            unchecked: false,
            judged: true,
          }),
        },
        register: without(register, clue.riskId),
        events: event('dismiss', { clueId: clue.clueId, riskId: clue.riskId, right: !clue.real }),
      };
    }
    case 'brainstorm': {
      if (state.brainstormed) throw new GameError('The brainstorming of the AI has already run');
      if (state.opened <= 1 && state.route.length > 1) {
        throw new GameError('The brainstorming of the AI opens after the first place');
      }
      if (state.stepsLeft < B.brainstorm.costSteps) {
        throw new GameError('No steps left for the brainstorming');
      }
      const stepsLeft = state.stepsLeft - B.brainstorm.costSteps;
      return {
        state: { ...state, brainstormed: true, stepsLeft, where: { kind: 'ai' } },
        register,
        events: event('brainstorm', { suggestions: state.suggestions.length, stepsLeft }),
      };
    }
    case 'adopt': {
      const clue = suggestion(state, input);
      if (clue.decision === 'aufgenommen') {
        throw new GameError(`Risk ${clue.riskId} is already in the register`);
      }
      return {
        state: { ...state, clues: withClue(state, clue.clueId, ADOPTED) },
        register: adopt(register, clue, phaseNr),
        events: event('adopt', { riskId: clue.riskId }),
      };
    }
    case 'adoptAll': {
      if (!state.brainstormed) throw new GameError('The brainstorming of the AI has not run yet');
      const open = state.clues.filter(
        (c) => state.suggestions.includes(c.riskId) && !c.seen && c.decision === 'offen',
      );
      if (open.length === 0) throw new GameError('Nothing to adopt from the AI');
      let next = register;
      for (const clue of open) next = adopt(next, clue, phaseNr);
      return {
        state: {
          ...state,
          clues: state.clues.map((c) => (open.includes(c) ? { ...c, ...ADOPTED } : c)),
        },
        register: next,
        events: open.flatMap((clue) => event('adopt', { riskId: clue.riskId })),
      };
    }
    case 'reject': {
      const clue = suggestion(state, input);
      if (clue.decision === 'verworfen') {
        throw new GameError(`Risk ${clue.riskId} is already rejected`);
      }
      return {
        state: {
          ...state,
          clues: withClue(state, clue.clueId, {
            decision: 'verworfen',
            wording: null,
            clean: false,
            unchecked: false,
          }),
        },
        register: without(register, clue.riskId),
        events: event('reject', { riskId: clue.riskId }),
      };
    }
    case 'buyStep': {
      if (state.extraBought >= B.extraSteps.max) throw new GameError('No more extra steps to buy');
      const cost = B.extraSteps.costTime;
      // The game must not end the phase by itself: time has to stay above zero (P-102).
      if (gauges.zeit <= cost) throw new GameError('Not enough time for an extra step');
      const extraBought = state.extraBought + 1;
      return {
        state: {
          ...state,
          stepsLeft: state.stepsLeft + 1,
          extraBought,
          zeit: gauges.zeit - cost,
        },
        register,
        delta: { zeit: -cost },
        events: event('step.buy', { extra: extraBought, zeit: gauges.zeit - cost }),
      };
    }
    case 'finish': {
      const counts = erkundungCounts(state);
      return {
        state: { ...state, stage: 'auswertung', where: { kind: 'overview' } },
        register,
        events: event('finish', { ...counts, points: score(state).points }),
      };
    }
    default:
      throw new GameError(`Unknown input «${input.type}» in the exploration`);
  }
}

/** The inputs that bring the player to an unexamined clue and examine it. */
function towards(state: ErkundungState, clue: ClueState): PhaseInput {
  if (state.where.kind === 'place' && state.where.ort === clue.ort) {
    return { type: 'examine', clueId: clue.clueId };
  }
  return { type: 'visit', ort: clue.ort };
}

/** The input that makes the decision about an examined clue, opening it first if need be. */
function decide(state: ErkundungState, clue: ClueState, wording: number | null): PhaseInput {
  if (state.where.kind !== 'clue' || state.where.clueId !== clue.clueId) {
    return { type: 'open', clueId: clue.clueId };
  }
  return wording === null
    ? { type: 'dismiss', clueId: clue.clueId }
    : { type: 'enter', clueId: clue.clueId, wording };
}

/** The next clue to examine: one at the place the player is at, if there is any. */
function nextUnseen(state: ErkundungState, also: (c: ClueState) => boolean): ClueState | null {
  const open = state.clues.filter((c) => canExamine(state, c) && also(c));
  const here = state.where.kind === 'place' ? state.where.ort : null;
  return open.find((c) => c.ort === here) ?? open[0] ?? null;
}

function brainstormFirst(state: ErkundungState): PhaseInput | null {
  if (!state.brainstormed) {
    if (state.stepsLeft < B.brainstorm.costSteps) return null;
    // The AI is ready only after the first place (P-105).
    if (!canBrainstorm(state)) return { type: 'nextPlace' };
    return state.where.kind === 'ai' ? { type: 'brainstorm' } : { type: 'ai' };
  }
  const open = state.clues.some(
    (c) => state.suggestions.includes(c.riskId) && !c.seen && c.decision === 'offen',
  );
  return open ? { type: 'adoptAll' } : null;
}

/** As well as the rules allow: every clue examined, every real risk entered cleanly. */
function careful(state: ErkundungState): PhaseInput {
  const open = state.clues.find((c) => c.seen && !c.fixed && !c.judged);
  if (open) return decide(state, open, open.real ? open.options.indexOf(CLEAN) : null);
  if (state.stepsLeft > 0) {
    // What was taken over from the AI unseen is checked first.
    const next = nextUnseen(state, (c) => c.unchecked) ?? nextUnseen(state, () => true);
    if (next) return towards(state, next);
    if (nextPlace(state) !== null) return { type: 'nextPlace' };
  } else if (canBuyStep(state) && state.clues.some((c) => !c.seen && !c.fixed)) {
    // An extra step is on offer only once the steps are used up (P-102).
    return { type: 'buyStep' };
  }
  // Without a step left, an apparent risk the AI slipped in can still be thrown out unseen.
  const slipped = state.clues.find((c) => !c.seen && !c.fixed && c.unchecked && !c.real);
  return slipped ? { type: 'reject', riskId: slipped.riskId } : { type: 'finish' };
}

/** Trusts the list of the AI, looks at the rest, and words every second entry carelessly. */
function middling(state: ErkundungState): PhaseInput {
  const ai = brainstormFirst(state);
  if (ai) return ai;
  const undecided = state.clues.find((c) => c.seen && !c.fixed && !c.judged);
  if (undecided) {
    const sloppy = state.clues.indexOf(undecided) % 2 === 1;
    const wording = undecided.options.findIndex((key) => (key === CLEAN) !== sloppy);
    return decide(state, undecided, undecided.real ? wording : null);
  }
  if (state.stepsLeft > 0) {
    const next = nextUnseen(state, (c) => c.decision === 'offen');
    if (next) return towards(state, next);
    if (nextPlace(state) !== null) return { type: 'nextPlace' };
  }
  return { type: 'finish' };
}

/** Takes over what the AI lists and leaves. */
function reckless(state: ErkundungState): PhaseInput {
  return brainstormFirst(state) ?? { type: 'finish' };
}

function random(state: ErkundungState, rng: Rng): PhaseInput {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)] as T;
  const undecided = state.clues.find((c) => c.seen && !c.fixed && !c.judged);
  if (undecided) {
    const wording = rng() < 0.5 ? null : Math.floor(rng() * undecided.options.length);
    return decide(state, undecided, wording);
  }
  const moves: PhaseInput[] = [{ type: 'finish' }];
  if (canBuyStep(state)) moves.push({ type: 'buyStep' });
  if (canBrainstorm(state)) moves.push({ type: 'brainstorm' });
  if (nextPlace(state) !== null) moves.push({ type: 'nextPlace' });
  const suggested = state.brainstormed
    ? state.clues.find(
        (c) => state.suggestions.includes(c.riskId) && !c.seen && c.decision === 'offen',
      )
    : undefined;
  if (suggested) {
    moves.push({ type: pick(['adopt', 'reject']), riskId: suggested.riskId });
  }
  const unseen = state.clues.filter((c) => canExamine(state, c));
  if (state.stepsLeft > 0 && unseen.length > 0) {
    // Twice, so that a random player looks around more often than it leaves.
    const clue = pick(unseen);
    moves.push(towards(state, clue), towards(state, clue));
  }
  return pick(moves);
}

function autoplay(
  state: ErkundungState,
  _ctx: Ctx,
  _register: Register,
  style: PlayStyle,
  rng: Rng,
): PhaseInput {
  if (state.stage !== 'erkunden') return { type: 'close' };
  if (style === 'sorgfaeltig') return careful(state);
  if (style === 'vertretbar') return middling(state);
  if (style === 'riskant') return reckless(state);
  return random(state, rng);
}

/** P-115: the prop that stands for a place of the project, by the order of the places. */
const PLACE_PROPS: readonly TourPlace[] = ['baubuero', 'team', 'technik', 'container', 'nachbarn'];

/**
 * P-115: the exploration on the building site. Every clue is a place with a pin, grouped by
 * the place of the project it belongs to. Only the places that are open show their pins
 * (P-118). A pin turns green or red as soon as its clue is decided on the spot (P-103); what
 * was taken over unseen stays unresolved until the review (P-106).
 */
function site(state: ErkundungState, ctx: Ctx): PhaseSite {
  const orte = ctx.project.orte.map((o) => o.id);
  const groups = orte.map((ort) => state.clues.filter((c) => c.ort === ort));
  const slots = ringSlots(groups.map((g) => g.length));
  const reviewed = state.stage !== 'erkunden';
  const open = state.where.kind === 'clue' ? state.where.clueId : null;
  const tour = groups.flatMap((group, g) =>
    group.flatMap((clue, i): TourMarker[] => {
      const touched = clue.seen || clue.decision !== 'offen';
      // The slots are laid out for all clues, so a pin does not move when a place opens.
      if (isLocked(state, clue.ort) && !(reviewed && touched)) return [];
      const right = clue.real === (clue.decision === 'aufgenommen');
      return [
        {
          siteId: clue.clueId,
          ort: PLACE_PROPS[g % PLACE_PROPS.length] as TourPlace,
          marked: state.brainstormed && state.suggestions.includes(clue.riskId),
          judged: clue.fixed || clue.decision !== 'offen',
          verdict: (reviewed && touched) || clue.judged ? (right ? 'right' : 'wrong') : null,
          selected: !reviewed && clue.clueId === open,
          at: (slots[g] as SiteSlot[])[i] as SiteSlot,
        },
      ];
    }),
  );
  return { tour, droneRound: state.brainstormed ? 1 : 0 };
}

/** Phase 1: the exploration (P-100 to P-115). */
export const erkundungGame = definePhaseGame<ErkundungState, ErkundungSpiel>({
  id: 'erkundung',
  start,
  apply,
  isDone: (state) => state.stage === 'fertig',
  score: (state) => score(state),
  autoplay,
  site,
});
