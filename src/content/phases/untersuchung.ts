import { z } from 'zod';
import type { PhaseContent } from '../project-schema.ts';
import type { RuleIssue } from '../rules.ts';
import { RATINGS, STATUSES, text } from '../schema.ts';
import type { PhaseContentModule } from './module.ts';

/**
 * Phase 5, «Untersuchung»: what an expert finds in one piece of evidence (P-301). Three kinds
 * of trouble with AI, and «in Ordnung» for the pieces that only look suspicious.
 */
export const VERDICTS = ['halluzination', 'datenschutz', 'verantwortung', 'in_ordnung'] as const;
export type Verdict = (typeof VERDICTS)[number];

/** What kind of record a piece of evidence is; decides its label and how it is set. */
export const EVIDENCE_KINDS = ['prompt', 'antwort', 'protokoll', 'nachricht', 'dokument'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const UNTERSUCHUNG_MAX_LENGTH = {
  fallTitel: 80,
  fallBeschreibung: 400,
  titel: 60,
  kopf: 120,
  inhalt: 500,
  pruefung: 200,
  erklaerung: 300,
  ursacheText: 160,
  quelle: 200,
  autor: 10,
} as const;

export const UNTERSUCHUNG_LIMITS = {
  /**
   * The pool holds at least this many pieces per finding: one more than a run draws
   * (BALANCE.project.phases.untersuchung.mix), so that two runs differ. A test keeps the two in step.
   */
  minPerVerdict: {
    halluzination: 4,
    datenschutz: 3,
    verantwortung: 3,
    in_ordnung: 4,
  } satisfies Record<Verdict, number>,
  causes: { min: 3, max: 4 },
} as const;

const L = UNTERSUCHUNG_MAX_LENGTH;

const evidenceSchema = z.strictObject({
  id: z.string(),
  art: z.enum(EVIDENCE_KINDS),
  titel: text(L.titel),
  /** Who wrote it to whom, with which tool: the line above the record. */
  kopf: text(L.kopf),
  inhalt: text(L.inhalt),
  befund: z.enum(VERDICTS),
  /** What comes out when the player has the piece checked (P-303). */
  pruefung: text(L.pruefung),
  erklaerung: text(L.erklaerung),
  quelle: text(L.quelle).optional(),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

const causeSchema = z.strictObject({
  id: z.string(),
  text: text(L.ursacheText),
  einstufung: z.enum(RATINGS),
  erklaerung: text(L.erklaerung),
});

export const untersuchungSpielSchema = z.strictObject({
  /** The neighbouring project that failed. */
  fall: z.strictObject({
    titel: text(L.fallTitel),
    beschreibung: text(L.fallBeschreibung),
  }),
  beweisstuecke: z.array(evidenceSchema),
  hauptursachen: z.array(causeSchema),
});

export type UntersuchungSpiel = z.infer<typeof untersuchungSpielSchema>;
export type Evidence = UntersuchungSpiel['beweisstuecke'][number];
export type Cause = UntersuchungSpiel['hauptursachen'][number];

function duplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) twice.add(id);
    seen.add(id);
  }
  return [...twice];
}

/** Rules of the block `spiel` of phase 5 that span fields (docs/IMPORT.md). */
export function checkUntersuchungRules(phase: PhaseContent<UntersuchungSpiel>): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const error = (path: string, message: string) =>
    issues.push({ path, message, severity: 'error' });
  const { beweisstuecke: pool, hauptursachen: causes } = phase.spiel;
  const limits = UNTERSUCHUNG_LIMITS;

  pool.forEach((piece, i) => {
    if (!/^B-\d{2}$/.test(piece.id)) {
      error(
        `spiel.beweisstuecke[${i}] (${piece.id}).id`,
        'passt nicht zum Muster B-<zweistellige Nummer>',
      );
    }
  });
  for (const id of duplicates(pool.map((p) => p.id))) {
    error('spiel.beweisstuecke', `die ID «${id}» kommt mehrfach vor`);
  }
  for (const verdict of VERDICTS) {
    const count = pool.filter((p) => p.befund === verdict).length;
    const min = limits.minPerVerdict[verdict];
    if (count < min) {
      error(
        'spiel.beweisstuecke',
        `zu wenige Beweisstücke mit dem Befund «${verdict}»: ${count}, nötig sind mindestens ${min}`,
      );
    }
  }

  if (causes.length < limits.causes.min || causes.length > limits.causes.max) {
    error(
      'spiel.hauptursachen',
      `braucht ${limits.causes.min} bis ${limits.causes.max} Einträge, hat aber ${causes.length}`,
    );
  }
  causes.forEach((cause, i) => {
    if (!/^U-\d$/.test(cause.id)) {
      error(`spiel.hauptursachen[${i}] (${cause.id}).id`, 'passt nicht zum Muster U-<Ziffer>');
    }
  });
  for (const id of duplicates(causes.map((c) => c.id))) {
    error('spiel.hauptursachen', `die ID «${id}» kommt mehrfach vor`);
  }
  const rated = (rating: Cause['einstufung']) =>
    causes.filter((c) => c.einstufung === rating).length;
  if (rated('gut') !== 1) {
    error(
      'spiel.hauptursachen',
      `genau eine Hauptursache muss «gut» sein, es sind ${rated('gut')}`,
    );
  }
  if (rated('vertretbar') < 1) {
    error('spiel.hauptursachen', 'mindestens eine Hauptursache muss «vertretbar» sein');
  }
  if (rated('riskant') < 1) {
    error('spiel.hauptursachen', 'mindestens eine Hauptursache muss «riskant» sein');
  }
  return issues;
}

/**
 * P-64: the published build judges released evidence only. The phase stays on offer while the
 * released pieces alone still fill the pool for every finding; the main causes carry no status.
 */
export function selectReleasedEvidence(spiel: UntersuchungSpiel): {
  spiel: UntersuchungSpiel;
  available: boolean;
} {
  const beweisstuecke = spiel.beweisstuecke.filter((piece) => piece.status === 'freigegeben');
  const available = VERDICTS.every(
    (verdict) =>
      beweisstuecke.filter((piece) => piece.befund === verdict).length >=
      UNTERSUCHUNG_LIMITS.minPerVerdict[verdict],
  );
  return { spiel: { ...spiel, beweisstuecke }, available };
}

/** Phase 5: the content of its game (P-300 ff.). */
export const untersuchungContent: PhaseContentModule<UntersuchungSpiel> = {
  id: 'untersuchung',
  spielSchema: untersuchungSpielSchema,
  checkRules: (phase) => checkUntersuchungRules(phase),
  selectReleased: (spiel) => selectReleasedEvidence(spiel),
};
