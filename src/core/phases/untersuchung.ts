import type {
  Cause,
  Evidence,
  UntersuchungSpiel,
  Verdict,
} from '../../content/phases/untersuchung.ts';
import { VERDICTS } from '../../content/phases/untersuchung.ts';
import type { Project } from '../../content/project-schema.ts';
import type { Rating } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { GameError } from '../game.ts';
import type { GameScore, GameStep, PhaseContext, PhaseInput, PhaseSite } from '../project/phase.ts';
import { definePhaseGame } from '../project/phase.ts';
import type { Register } from '../project/register.ts';
import { apparentRisk } from '../project/register.ts';
import type { Rng } from '../rng.ts';
import { createRng, shuffle } from '../rng.ts';
import type { AnnexPart } from '../scene.ts';

const B = BALANCE.project.phases.untersuchung;

/**
 * Where the investigation stands (P-300):
 * the case is read, then piece by piece a finding and its resolution, then the main cause
 * and its resolution, then the look at the player's own register.
 */
export type UntersuchungStage =
  'brief' | 'evidence' | 'verdict' | 'cause' | 'causeResult' | 'report' | 'done';

/** How a finding compares with the truth (P-302). */
export type VerdictResult = 'right' | 'wrongKind' | 'wrong';

export interface VerdictRecord {
  evidenceId: string;
  verdict: Verdict;
  result: VerdictResult;
  points: number;
  /** Whether the piece was checked before the finding (P-303). */
  checked: boolean;
}

/** P-305: where the patterns of the failed project show in the player's own register. */
export interface OwnFindings {
  entries: number;
  /** Entries that rest on an unchecked statement of the AI (the mark of P-10). */
  aiUnchecked: string[];
  /** Entries whose rating was taken over from the AI without a check in the team. */
  uncheckedRatings: string[];
  /** Entries that are no risk at all: taken over although invented or generic. */
  apparent: string[];
}

export interface UntersuchungState {
  stage: UntersuchungStage;
  /** The pieces of this run in the order they are shown; fixed by the seed at the start. */
  evidenceIds: string[];
  /** The main causes in the order they are offered; fixed by the seed at the start. */
  causeIds: string[];
  /** The piece on the table; equals the number of findings made, except in stage `verdict`. */
  index: number;
  records: VerdictRecord[];
  /** Pieces that were checked, in order. */
  checked: string[];
  causeId: string | null;
  own: OwnFindings;
}

type Ctx = PhaseContext<UntersuchungSpiel>;

export function ownFindings(register: Register, project: Project): OwnFindings {
  const ids = (keep: (entry: Register['entries'][number]) => boolean) =>
    register.entries.filter(keep).map((e) => e.riskId);
  return {
    entries: register.entries.length,
    aiUnchecked: ids((e) => e.aiUngeprueft),
    uncheckedRatings: ids((e) => e.bewertung !== null && !e.bewertung.geprueft),
    apparent: ids((e) => apparentRisk(project, e.riskId) !== null),
  };
}

/** How many places in the register the report points at; an entry can count under several patterns. */
export function ownFindingsCount(own: OwnFindings): number {
  return own.aiUnchecked.length + own.uncheckedRatings.length + own.apparent.length;
}

/** P-301: the pieces of one run, so many of each finding, in an order the seed decides. */
export function drawEvidence(pool: readonly Evidence[], rng: Rng): string[] {
  const drawn: string[] = [];
  for (const verdict of VERDICTS) {
    const ofKind = pool.filter((piece) => piece.befund === verdict).map((piece) => piece.id);
    const wanted = B.mix[verdict];
    if (ofKind.length < wanted) {
      throw new GameError(
        `Cannot draw ${wanted} pieces of evidence «${verdict}» from ${ofKind.length}`,
      );
    }
    drawn.push(...shuffle(ofKind, rng).slice(0, wanted));
  }
  return shuffle(drawn, rng);
}

export function findEvidence(spiel: UntersuchungSpiel, evidenceId: string): Evidence {
  const piece = spiel.beweisstuecke.find((p) => p.id === evidenceId);
  if (!piece) throw new GameError(`Unknown piece of evidence ${evidenceId}`);
  return piece;
}

export function findCause(spiel: UntersuchungSpiel, causeId: string): Cause {
  const cause = spiel.hauptursachen.find((c) => c.id === causeId);
  if (!cause) throw new GameError(`Unknown main cause ${causeId}`);
  return cause;
}

/** The piece on the table, or null once all are judged. */
export function currentEvidence(state: UntersuchungState, spiel: UntersuchungSpiel) {
  const id = state.evidenceIds[state.index];
  return id === undefined ? null : findEvidence(spiel, id);
}

export function checksLeft(state: UntersuchungState): number {
  return B.checks - state.checked.length;
}

/** P-302: right, a problem named as the wrong kind, or wrong (missed or false alarm). */
export function judge(verdict: Verdict, truth: Verdict): VerdictResult {
  if (verdict === truth) return 'right';
  return verdict !== 'in_ordnung' && truth !== 'in_ordnung' ? 'wrongKind' : 'wrong';
}

export function maxPoints(): number {
  return B.evidence * B.points.right + B.causePoints.gut;
}

function isVerdict(value: unknown): value is Verdict {
  return typeof value === 'string' && (VERDICTS as readonly string[]).includes(value);
}

function refuse(input: PhaseInput, state: UntersuchungState): never {
  throw new GameError(`Cannot «${input.type}» in stage ${state.stage} of the investigation`);
}

/** The piece an input names must be the one on the table: an old save may name another. */
function pieceOf(state: UntersuchungState, input: PhaseInput, ctx: Ctx): Evidence {
  const piece = currentEvidence(state, ctx.phase.spiel);
  if (!piece || input.evidenceId !== piece.id) {
    throw new GameError(
      `Piece of evidence ${String(input.evidenceId)} is not on the table (${piece?.id ?? 'none'})`,
    );
  }
  return piece;
}

function step(
  state: UntersuchungState,
  register: Register,
  extra: Omit<GameStep<UntersuchungState>, 'state' | 'register'> = {},
): GameStep<UntersuchungState> {
  return { state, register, ...extra };
}

function start(ctx: Ctx, register: Register): UntersuchungState {
  const rng = createRng(ctx.seed);
  const { beweisstuecke, hauptursachen } = ctx.phase.spiel;
  if (!hauptursachen.some((cause) => cause.einstufung === 'gut')) {
    throw new GameError('The investigation has no main cause rated «gut»');
  }
  return {
    stage: 'brief',
    evidenceIds: drawEvidence(beweisstuecke, rng),
    causeIds: shuffle(
      hauptursachen.map((cause) => cause.id),
      rng,
    ),
    index: 0,
    records: [],
    checked: [],
    causeId: null,
    own: ownFindings(register, ctx.project),
  };
}

function apply(
  state: UntersuchungState,
  input: PhaseInput,
  ctx: Ctx,
  register: Register,
): GameStep<UntersuchungState> {
  switch (input.type) {
    case 'openCase': {
      if (state.stage !== 'brief') refuse(input, state);
      return step({ ...state, stage: 'evidence' }, register, {
        events: [
          { event: 'phase.untersuchung.open', data: { evidence: state.evidenceIds.length } },
        ],
      });
    }
    case 'check': {
      if (state.stage !== 'evidence') refuse(input, state);
      const piece = pieceOf(state, input, ctx);
      if (state.checked.includes(piece.id)) {
        throw new GameError(`Piece of evidence ${piece.id} is already checked`);
      }
      if (checksLeft(state) <= 0) throw new GameError('No checks left in the investigation');
      const checked = [...state.checked, piece.id];
      return step({ ...state, checked }, register, {
        delta: { ...B.checkDelta },
        events: [
          {
            event: 'phase.untersuchung.check',
            data: { evidenceId: piece.id, left: B.checks - checked.length },
          },
        ],
      });
    }
    case 'classify': {
      if (state.stage !== 'evidence') refuse(input, state);
      const piece = pieceOf(state, input, ctx);
      const { verdict } = input;
      if (!isVerdict(verdict)) throw new GameError(`Unknown finding ${String(verdict)}`);
      const result = judge(verdict, piece.befund);
      const record: VerdictRecord = {
        evidenceId: piece.id,
        verdict,
        result,
        points: B.points[result],
        checked: state.checked.includes(piece.id),
      };
      return step({ ...state, stage: 'verdict', records: [...state.records, record] }, register, {
        delta: result === 'wrong' ? { ...B.wrongVerdictDelta } : undefined,
        events: [
          {
            event: 'phase.untersuchung.classify',
            data: { evidenceId: piece.id, verdict, result, points: record.points },
          },
        ],
      });
    }
    case 'advance': {
      if (state.stage === 'verdict') {
        const index = state.index + 1;
        const stage = index < state.evidenceIds.length ? 'evidence' : 'cause';
        return step({ ...state, stage, index }, register);
      }
      if (state.stage === 'causeResult') return step({ ...state, stage: 'report' }, register);
      return refuse(input, state);
    }
    case 'nameCause': {
      if (state.stage !== 'cause') refuse(input, state);
      const { causeId } = input;
      if (typeof causeId !== 'string' || !state.causeIds.includes(causeId)) {
        throw new GameError(`Unknown main cause ${String(causeId)}`);
      }
      const cause = findCause(ctx.phase.spiel, causeId);
      const change = B.causeDelta[cause.einstufung];
      return step({ ...state, stage: 'causeResult', causeId }, register, {
        delta: change === 0 ? undefined : { stabilitaet: change },
        events: [
          {
            event: 'phase.untersuchung.cause',
            data: { causeId, rating: cause.einstufung, points: B.causePoints[cause.einstufung] },
          },
        ],
      });
    }
    case 'closeCase': {
      if (state.stage !== 'report') refuse(input, state);
      return step({ ...state, stage: 'done' }, register, {
        events: [
          {
            event: 'phase.untersuchung.report',
            data: {
              entries: state.own.entries,
              aiUnchecked: state.own.aiUnchecked.length,
              uncheckedRatings: state.own.uncheckedRatings.length,
              apparent: state.own.apparent.length,
            },
          },
        ],
      });
    }
    default:
      throw new GameError(`Unknown input «${input.type}» in the investigation`);
  }
}

/** P-302, P-304: the points of the findings plus those of the main cause named. */
export function investigationScore(state: UntersuchungState, spiel: UntersuchungSpiel): GameScore {
  const verdicts = state.records.reduce((sum, record) => sum + record.points, 0);
  const cause =
    state.causeId === null ? 0 : B.causePoints[findCause(spiel, state.causeId).einstufung];
  return { points: verdicts + cause, max: maxPoints() };
}

const PROBLEMS = VERDICTS.filter((verdict) => verdict !== 'in_ordnung');

/** What a player of the given style finds in a piece (P-307). */
function styleVerdict(
  piece: Evidence,
  index: number,
  style: 'sorgfaeltig' | 'vertretbar' | 'riskant' | 'zufall',
  rng: Rng,
): Verdict {
  switch (style) {
    case 'sorgfaeltig':
      return piece.befund;
    case 'vertretbar': {
      // Sees every problem, but names every second one as another kind.
      if (piece.befund === 'in_ordnung' || index % 2 === 0) return piece.befund;
      const next = PROBLEMS[(PROBLEMS.indexOf(piece.befund) + 1) % PROBLEMS.length];
      return next ?? piece.befund;
    }
    case 'riskant':
      // Trusts whatever is on the table.
      return 'in_ordnung';
    case 'zufall':
      return VERDICTS[Math.floor(rng() * VERDICTS.length)] ?? 'in_ordnung';
  }
}

const WANTED: Record<'sorgfaeltig' | 'vertretbar' | 'riskant', Rating> = {
  sorgfaeltig: 'gut',
  vertretbar: 'vertretbar',
  riskant: 'riskant',
};

// By position alone, so that what a part looks like says nothing about its piece (P-311).
const PART_LOOKS: readonly AnnexPart['look'][] = ['tuer', 'fenster', 'rohr', 'wand', 'tafel'];

function partState(record: VerdictRecord | undefined, knocked: boolean): AnnexPart['state'] {
  if (!record) return knocked ? 'knocked' : 'open';
  if (record.result === 'wrong') return record.verdict === 'in_ordnung' ? 'missed' : 'damaged';
  return record.verdict === 'in_ordnung' ? 'solid' : 'crumbled';
}

/**
 * P-311: the investigation as an inspection. Every piece of evidence is a part of the
 * building the AI put up; the one on the table can be knocked on, a finding shows on it.
 */
function site(state: UntersuchungState): PhaseSite {
  const onTable = state.stage === 'evidence' ? state.evidenceIds[state.index] : undefined;
  return {
    annex: {
      parts: state.evidenceIds.map((id, i): AnnexPart => {
        const knocked = state.checked.includes(id);
        return {
          id: `part:${id}`,
          look: PART_LOOKS[i % PART_LOOKS.length] ?? 'wand',
          state: partState(
            state.records.find((record) => record.evidenceId === id),
            knocked,
          ),
          selected: id === onTable,
          pickable: id === onTable && !knocked && checksLeft(state) > 0,
        };
      }),
    },
  };
}

/** Phase 5: the rules of its game (P-300 ff.). It reads the register and leaves it as it is. */
export const untersuchungGame = definePhaseGame<UntersuchungState, UntersuchungSpiel>({
  id: 'untersuchung',
  start: (ctx, register) => start(ctx, register),
  apply: (state, input, ctx, register) => apply(state, input, ctx, register),
  isDone: (state) => state.stage === 'done',
  site,
  score: (state, ctx) => investigationScore(state, ctx.phase.spiel),
  autoplay(state, ctx, _register, style, rng): PhaseInput {
    const { spiel } = ctx.phase;
    switch (state.stage) {
      case 'brief':
        return { type: 'openCase' };
      case 'evidence': {
        const piece = currentEvidence(state, spiel);
        if (!piece) throw new GameError('No piece of evidence on the table');
        const unchecked = !state.checked.includes(piece.id) && checksLeft(state) > 0;
        if (style === 'zufall' && unchecked && rng() < 0.2) {
          return { type: 'check', evidenceId: piece.id };
        }
        return {
          type: 'classify',
          evidenceId: piece.id,
          verdict: styleVerdict(piece, state.index, style, rng),
        };
      }
      case 'cause': {
        const causes = state.causeIds.map((id) => findCause(spiel, id));
        const pick =
          style === 'zufall'
            ? causes[Math.floor(rng() * causes.length)]
            : (causes.find((c) => c.einstufung === WANTED[style]) ??
              causes.find((c) => c.einstufung === 'gut'));
        if (!pick) throw new GameError('The investigation offers no main cause');
        return { type: 'nameCause', causeId: pick.id };
      }
      case 'report':
        return { type: 'closeCase' };
      case 'verdict':
      case 'causeResult':
        return { type: 'advance' };
      case 'done':
        throw new GameError('The investigation is over');
    }
  },
});
