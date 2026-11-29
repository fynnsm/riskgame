import type {
  ApparentRisk,
  Project,
  RealRisk,
  Risk,
  RiskLevel,
} from '../../content/project-schema.ts';
import { PROBABILITIES } from '../../content/schema.ts';
import type { StrategyId } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { GameError } from '../game.ts';
import { createRng, shuffle } from '../rng.ts';

/** Where an entry came from: found in phase 1, reported late by the team, or noticed in phase 4. */
export type EntryOrigin = 'erkundung' | 'nachmeldung' | 'ueberwachung';
export type EntryStatus = 'offen' | 'eingetreten' | 'erledigt';

export interface EntryRating {
  wahrscheinlichkeit: RiskLevel;
  auswirkung: RiskLevel;
  /** True if the team checked the rating; false if it was taken over from the AI as it came. */
  geprueft: boolean;
}

/**
 * One line of the risk register (P-10). It grows with the phases: phase 1 creates it, phase 2
 * rates and ranks it, phase 3 gives it a measure, phase 4 keeps its status, phase 5 marks
 * where an unchecked statement of the AI went in.
 */
export interface RegisterEntry {
  riskId: string;
  origin: EntryOrigin;
  /** The phase in which the entry was made. */
  phase: number;
  /** Whether the entry was worded cleanly as cause, event and consequence. */
  sauberFormuliert: boolean;
  bewertung: EntryRating | null;
  /** Among the risks that get a measure (P-34). */
  top: boolean;
  massnahme: StrategyId | null;
  status: EntryStatus;
  /** An unchecked statement of the AI was taken over for this entry. */
  aiUngeprueft: boolean;
}

export interface Register {
  readonly entries: readonly RegisterEntry[];
}

/** Which risks of the pool exist in this run (P-12). Drawn once from the seed of the project. */
export interface RiskDraw {
  echt: string[];
  schein: string[];
}

export function emptyRegister(): Register {
  return { entries: [] };
}

export function drawRisks(project: Project, seed: number): RiskDraw {
  const rng = createRng(seed);
  const { echt, schein } = BALANCE.project.draw;
  const ids = (art: Risk['art']) => project.risiken.filter((r) => r.art === art).map((r) => r.id);
  const real = ids('echt');
  const apparent = ids('schein');
  if (real.length < echt || apparent.length < schein) {
    throw new GameError(
      `Cannot draw ${echt} real and ${schein} apparent risks from ${real.length} and ${apparent.length}`,
    );
  }
  return {
    echt: shuffle(real, rng).slice(0, echt),
    schein: shuffle(apparent, rng).slice(0, schein),
  };
}

export function findRisk(project: Project, riskId: string): Risk {
  const risk = project.risiken.find((r) => r.id === riskId);
  if (!risk) throw new GameError(`Unknown risk ${riskId} in ${project.id}`);
  return risk;
}

export function realRisk(project: Project, riskId: string): RealRisk | null {
  const risk = project.risiken.find((r) => r.id === riskId);
  return risk?.art === 'echt' ? risk : null;
}

export function apparentRisk(project: Project, riskId: string): ApparentRisk | null {
  const risk = project.risiken.find((r) => r.id === riskId);
  return risk?.art === 'schein' ? risk : null;
}

export function findEntry(register: Register, riskId: string): RegisterEntry | null {
  return register.entries.find((e) => e.riskId === riskId) ?? null;
}

function update(
  register: Register,
  riskId: string,
  change: (entry: RegisterEntry) => RegisterEntry,
): Register {
  if (!findEntry(register, riskId)) {
    throw new GameError(`Risk ${riskId} is not in the register`);
  }
  return { entries: register.entries.map((e) => (e.riskId === riskId ? change(e) : e)) };
}

export interface NewEntry {
  riskId: string;
  origin: EntryOrigin;
  phase: number;
  sauberFormuliert?: boolean;
  aiUngeprueft?: boolean;
}

export function addEntry(register: Register, entry: NewEntry): Register {
  if (findEntry(register, entry.riskId)) {
    throw new GameError(`Risk ${entry.riskId} is already in the register`);
  }
  const created: RegisterEntry = {
    riskId: entry.riskId,
    origin: entry.origin,
    phase: entry.phase,
    sauberFormuliert: entry.sauberFormuliert ?? true,
    bewertung: null,
    top: false,
    massnahme: null,
    status: 'offen',
    aiUngeprueft: entry.aiUngeprueft ?? false,
  };
  return { entries: [...register.entries, created] };
}

export function removeEntry(register: Register, riskId: string): Register {
  if (!findEntry(register, riskId)) {
    throw new GameError(`Risk ${riskId} is not in the register`);
  }
  return { entries: register.entries.filter((e) => e.riskId !== riskId) };
}

export function rateEntry(register: Register, riskId: string, bewertung: EntryRating): Register {
  return update(register, riskId, (e) => ({ ...e, bewertung }));
}

/** Marks exactly the given risks as the ones that get a measure; all others lose the mark. */
export function setTopRisks(register: Register, riskIds: readonly string[]): Register {
  if (riskIds.length > BALANCE.project.topRisks) {
    throw new GameError(`At most ${BALANCE.project.topRisks} risks can get a measure`);
  }
  if (new Set(riskIds).size !== riskIds.length) {
    throw new GameError('A risk can be chosen for a measure only once');
  }
  for (const riskId of riskIds) {
    if (!findEntry(register, riskId)) throw new GameError(`Risk ${riskId} is not in the register`);
  }
  return { entries: register.entries.map((e) => ({ ...e, top: riskIds.includes(e.riskId) })) };
}

export function setMeasure(
  register: Register,
  riskId: string,
  massnahme: StrategyId | null,
): Register {
  return update(register, riskId, (e) => ({ ...e, massnahme }));
}

export function setStatus(register: Register, riskId: string, status: EntryStatus): Register {
  return update(register, riskId, (e) => ({ ...e, status }));
}

export function flagAiUnchecked(register: Register, riskId: string, flag = true): Register {
  return update(register, riskId, (e) => ({ ...e, aiUngeprueft: flag }));
}

/** tief = 1, mittel = 2, hoch = 3. */
export function levelValue(level: RiskLevel): number {
  return PROBABILITIES.indexOf(level) + 1;
}

/** Probability times impact, 1 to 9; an entry without rating ranks last. */
export function entryScore(entry: RegisterEntry): number {
  if (!entry.bewertung) return 0;
  return levelValue(entry.bewertung.wahrscheinlichkeit) * levelValue(entry.bewertung.auswirkung);
}

/** The entries by rank, highest first. Ties keep the order of the register, so the result is stable. */
export function rankedEntries(register: Register): RegisterEntry[] {
  return register.entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => entryScore(b.entry) - entryScore(a.entry) || a.index - b.index)
    .map((item) => item.entry);
}

/** The real risks of this run that are not in the register: what was missed so far. */
export function missedRisks(register: Register, draw: RiskDraw): string[] {
  return draw.echt.filter((riskId) => !findEntry(register, riskId));
}

/**
 * A stored register may refer to content that has changed since (F-704). It is usable if
 * every entry names a risk of the project, once, and the marks stay within the rules.
 */
export function isRegisterConsistent(register: Register, project: Project): boolean {
  const ids = register.entries.map((e) => e.riskId);
  if (new Set(ids).size !== ids.length) return false;
  if (!ids.every((id) => project.risiken.some((r) => r.id === id))) return false;
  return register.entries.filter((e) => e.top).length <= BALANCE.project.topRisks;
}

/**
 * The register a careful player has after the given phase (0 = before phase 1). It stands in
 * for the game of a phase that is not built yet, and it is the register a single phase is
 * repeated with (P-25): every real risk of the run found, rated as it truly is, the highest
 * ranked with the recommended measure.
 */
export function standardRegister(project: Project, draw: RiskDraw, afterPhase: number): Register {
  let register = emptyRegister();
  if (afterPhase < 1) return register;
  for (const riskId of draw.echt) {
    register = addEntry(register, { riskId, origin: 'erkundung', phase: 1 });
  }
  if (afterPhase < 2) return register;
  for (const riskId of draw.echt) {
    const risk = realRisk(project, riskId);
    if (!risk)
      throw new GameError(`Risk ${riskId} of the draw is not a real risk of ${project.id}`);
    register = rateEntry(register, riskId, {
      wahrscheinlichkeit: risk.wahrscheinlichkeit,
      auswirkung: risk.auswirkung,
      geprueft: true,
    });
  }
  const top = rankedEntries(register)
    .slice(0, BALANCE.project.topRisks)
    .map((e) => e.riskId);
  register = setTopRisks(register, top);
  if (afterPhase < 3) return register;
  for (const riskId of top) {
    const risk = realRisk(project, riskId) as RealRisk;
    register = setMeasure(register, riskId, risk.empfohleneStrategie);
  }
  return register;
}

export type Finding = 'gefunden' | 'nachgemeldet' | 'spaet-erkannt' | 'uebersehen';
export type RatingVerdict = 'richtig' | 'falsch' | 'keine';
export type MeasureVerdict = 'empfohlen' | 'andere' | 'keine';

/** What became of one real risk over the whole project (P-40). */
export interface RiskLife {
  riskId: string;
  finding: Finding;
  rating: RatingVerdict;
  top: boolean;
  measure: MeasureVerdict;
  status: EntryStatus;
  aiUngeprueft: boolean;
}

const FINDING: Record<EntryOrigin, Finding> = {
  erkundung: 'gefunden',
  nachmeldung: 'nachgemeldet',
  ueberwachung: 'spaet-erkannt',
};

export interface Lifecycle {
  /** One line per real risk of the run, in the order of the draw. */
  risks: RiskLife[];
  /** Apparent risks that were put into the register although they are none. */
  falseEntries: string[];
  /** Apparent risks of the run that were rightly left out. */
  dismissed: string[];
}

/** P-40: the life of every risk, from found or missed to happened or not. The closing evaluation. */
export function lifecycle(project: Project, draw: RiskDraw, register: Register): Lifecycle {
  const risks = draw.echt.map((riskId): RiskLife => {
    const entry = findEntry(register, riskId);
    const risk = realRisk(project, riskId);
    if (!entry || !risk) {
      return {
        riskId,
        finding: 'uebersehen',
        rating: 'keine',
        top: false,
        measure: 'keine',
        status: 'offen',
        aiUngeprueft: false,
      };
    }
    let rating: RatingVerdict = 'keine';
    if (entry.bewertung) {
      const right =
        entry.bewertung.wahrscheinlichkeit === risk.wahrscheinlichkeit &&
        entry.bewertung.auswirkung === risk.auswirkung;
      rating = right ? 'richtig' : 'falsch';
    }
    let measure: MeasureVerdict = 'keine';
    if (entry.massnahme) {
      measure = entry.massnahme === risk.empfohleneStrategie ? 'empfohlen' : 'andere';
    }
    return {
      riskId,
      finding: FINDING[entry.origin],
      rating,
      top: entry.top,
      measure,
      status: entry.status,
      aiUngeprueft: entry.aiUngeprueft,
    };
  });
  const entered = (riskId: string) => findEntry(register, riskId) !== null;
  return {
    risks,
    falseEntries: draw.schein.filter(entered),
    dismissed: draw.schein.filter((riskId) => !entered(riskId)),
  };
}
