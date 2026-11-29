import { z } from 'zod';
import type { PhaseContent, Project, Risk } from '../project-schema.ts';
import type { RuleIssue } from '../rules.ts';
import { STATUSES, text } from '../schema.ts';
import type { PhaseContentModule } from './module.ts';

/** Where a clue comes from: a talk, a document, something seen, or an analysis by the AI. */
export const CLUE_KINDS = ['gespraech', 'dokument', 'beobachtung', 'ai'] as const;
export type ClueKind = (typeof CLUE_KINDS)[number];

export const ERKUNDUNG_MAX_LENGTH = {
  titel: 60,
  text: 320,
  formulierung: 300,
  mangel: 160,
  autor: 10,
} as const;

export const ERKUNDUNG_LIMITS = {
  /** With the clean wording these make the three the player chooses from (P-104). */
  flawedWordings: 2,
} as const;

const L = ERKUNDUNG_MAX_LENGTH;

/** A wording that is not clean, and what is wrong with it. */
const variantSchema = z.strictObject({
  text: text(L.formulierung),
  mangel: text(L.mangel),
});

const clueSchema = z.strictObject({
  id: z.string(),
  /** The risk of the project this clue leads to, real or apparent. It also gives the place. */
  risiko: z.string(),
  art: z.enum(CLUE_KINDS),
  titel: text(L.titel),
  /** What the player learns on the spot. It must not say whether this is a risk. */
  text: text(L.text),
  /**
   * Apparent risks only: a wording that looks clean, so that the choice gives nothing away.
   * For a real risk the clean wording is its cause, event and consequence.
   */
  formulierung: text(L.formulierung).optional(),
  varianten: z.array(variantSchema),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

export const erkundungSpielSchema = z.strictObject({
  hinweise: z.array(clueSchema),
});

export type ErkundungSpiel = z.infer<typeof erkundungSpielSchema>;
export type Clue = ErkundungSpiel['hinweise'][number];

/** P-104: the wording that counts as clean. */
export function cleanWording(risk: Risk, clue: Pick<Clue, 'formulierung'>): string {
  if (risk.art === 'echt') return `${risk.ursache} ${risk.ereignis} ${risk.folge}`;
  return clue.formulierung ?? risk.beschreibung;
}

function checkRules(phase: PhaseContent<ErkundungSpiel>, project: Project): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const error = (path: string, message: string) =>
    issues.push({ path, message, severity: 'error' });
  const clues = phase.spiel.hinweise;
  const list = 'spiel.hinweise';

  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const clue of clues) {
    if (seen.has(clue.id)) twice.add(clue.id);
    seen.add(clue.id);
  }
  for (const id of twice) error(list, `die ID «${id}» kommt mehrfach vor`);

  clues.forEach((clue, i) => {
    const base = `${list}[${i}] (${clue.id})`;
    if (!/^H-\d{2}$/.test(clue.id)) {
      error(`${base}.id`, 'passt nicht zum Muster H-<zweistellige Nummer>');
    }
    const wanted = ERKUNDUNG_LIMITS.flawedWordings;
    if (clue.varianten.length !== wanted) {
      error(
        `${base}.varianten`,
        `braucht genau ${wanted} mangelhafte Formulierungen, hat aber ${clue.varianten.length}`,
      );
    }
    const risk = project.risiken.find((r) => r.id === clue.risiko);
    if (!risk) {
      error(`${base}.risiko`, `«${clue.risiko}» ist kein Risiko des Projekts`);
      return;
    }
    if (risk.art === 'echt' && clue.formulierung !== undefined) {
      error(
        `${base}.formulierung`,
        'ist nur bei Scheinrisiken erlaubt; bei echten Risiken stammt die saubere Formulierung aus Ursache, Ereignis und Folge',
      );
    }
    if (risk.art === 'schein' && clue.formulierung === undefined) {
      error(
        `${base}.formulierung`,
        'fehlt; ein Scheinrisiko braucht eine Formulierung, die sauber aussieht',
      );
    }
    const wordings = [cleanWording(risk, clue), ...clue.varianten.map((v) => v.text)];
    if (new Set(wordings.map((w) => w.trim())).size !== wordings.length) {
      error(`${base}.varianten`, 'zwei Formulierungen sind gleich');
    }
    // F-906: the published build shows released risks only, so their clue must be released too.
    if (risk.status === 'freigegeben' && clue.status !== 'freigegeben') {
      error(
        `${base}.status`,
        `das Risiko «${risk.id}» ist freigegeben, sein Hinweis aber noch ein Entwurf`,
      );
    }
  });

  for (const risk of project.risiken) {
    const count = clues.filter((c) => c.risiko === risk.id).length;
    if (count === 0) error(list, `für das Risiko «${risk.id}» fehlt ein Hinweis`);
    if (count > 1) {
      error(list, `das Risiko «${risk.id}» hat ${count} Hinweise, erlaubt ist genau einer`);
    }
  }
  return issues;
}

/** Phase 1: the clues of the exploration (P-110, docs/IMPORT.md). */
export const erkundungContent: PhaseContentModule<ErkundungSpiel> = {
  id: 'erkundung',
  spielSchema: erkundungSpielSchema,
  checkRules,
  // A released risk always has a released clue (see the rule above), and draft risks are
  // removed from the project before a run is drawn, so what is left is always enough.
  selectReleased: (spiel) => ({
    spiel: { hinweise: spiel.hinweise.filter((clue) => clue.status === 'freigegeben') },
    available: true,
  }),
};
