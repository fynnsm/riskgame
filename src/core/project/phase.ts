import type { PhaseContent, PhaseId, Project } from '../../content/project-schema.ts';
import type { GaugeKey } from '../../content/schema.ts';
import type { Gauges } from '../gauges.ts';
import type { Rng } from '../rng.ts';
import type { ThreatMark } from '../events.ts';
import type { AnnexModel, PlotSpot, SiteSign, SlabModel, TourMarker } from '../scene.ts';
import type { Register, RiskDraw } from './register.ts';

/**
 * One thing the player did, as plain data. The inputs of a phase are stored in order and
 * played again to rebuild its state (P-51), so an input must say everything the rules need
 * and nothing else: ids and choices, no free text.
 */
export type PhaseInput = { readonly type: string } & Readonly<
  Record<string, string | number | boolean>
>;

/** Something worth a log entry (L-02). Core stays pure; the interface hands these to the logger. */
export interface FlowEvent {
  event: string;
  data?: Record<string, string | number | boolean | null>;
}

/** What the game of a phase is given and may not change. `G` is the type of its `spiel` block. */
export interface PhaseContext<G = unknown> {
  readonly project: Project;
  readonly phase: PhaseContent<G>;
  /** Which risks of the pool exist in this run. */
  readonly draw: RiskDraw;
  /** The seed of this game in this attempt. All randomness of the game comes from it (Q-06). */
  readonly seed: number;
}

/** What one input did. */
export interface GameStep<S> {
  state: S;
  /** The register after the input; unchanged, or built with the functions of register.ts. */
  register: Register;
  /** Points to add to the gauges, e.g. `{ zeit: -4 }`. The flow clamps and checks for collapse. */
  delta?: Partial<Record<GaugeKey, number>>;
  events?: FlowEvent[];
}

export interface GameScore {
  points: number;
  max: number;
}

/** The ways of playing the balance simulation knows (F-910). */
export const PLAY_STYLES = ['sorgfaeltig', 'vertretbar', 'riskant', 'zufall'] as const;
export type PlayStyle = (typeof PLAY_STYLES)[number];

/**
 * The game of one phase: the part between the theory and the situations (P-30). The flow
 * around it (briefing, late reports, theory, situations, evaluation, saving) is shared.
 *
 * Rules for every implementation:
 * - Pure functions. Same input, same output; randomness only from `createRng(ctx.seed)`.
 * - `apply` throws a `GameError` for an input that is not allowed in the state it is given.
 * - The state is never stored; it is rebuilt from the inputs. It needs no schema.
 */
export interface PhaseGame<S = unknown, G = unknown> {
  readonly id: PhaseId;
  /** Called when the theory is through. The register is the one the earlier phases left. */
  start(ctx: PhaseContext<G>, register: Register, gauges: Gauges): S;
  apply(
    state: S,
    input: PhaseInput,
    ctx: PhaseContext<G>,
    register: Register,
    gauges: Gauges,
  ): GameStep<S>;
  /** True once the game is over; the flow then moves on to the situations. */
  isDone(state: S): boolean;
  /** Points for the evaluation of the phase (P-24). `max` must not depend on how it was played. */
  score(state: S, ctx: PhaseContext<G>): GameScore;
  /** The next input of a player of the given style; the simulation plays whole projects with it. */
  autoplay(
    state: S,
    ctx: PhaseContext<G>,
    register: Register,
    style: PlayStyle,
    rng: Rng,
  ): PhaseInput;
  /** P-75: the game on the building site; absent for a game that has no picture of its own. */
  site?(state: S, ctx: PhaseContext<G>, register: Register): PhaseSite;
}

/**
 * P-75: what the game of a phase puts on the building site, in the terms the picture already
 * knows. The game is then played in the picture; the same state stays playable as text.
 */
export interface PhaseSite {
  /** Places round the building, each with a pin the player can pick. */
  tour?: TourMarker[];
  /** See `LotModel.droneRound`. */
  droneRound?: number;
  /** P-78: a slab with crates on top of the building. */
  slab?: SlabModel;
  /** P-79: building plots on the building. */
  plots?: PlotSpot[];
  /** P-79: an event that hangs over the site, as in M-28. */
  threat?: ThreatMark;
  /** P-80: signs on the building. */
  signs?: SiteSign[];
  /** P-81: an annex in front of the building. */
  annex?: AnnexModel;
}

/**
 * Lets a phase be written with its own types and used by the flow without them. The cast is
 * safe because the flow only ever hands a game the state that game returned, and the content
 * its schema has checked.
 */
export function definePhaseGame<S, G>(game: PhaseGame<S, G>): PhaseGame {
  return game as unknown as PhaseGame;
}
