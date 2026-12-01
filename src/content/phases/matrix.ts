import { z } from 'zod';
import type { RuleIssue } from '../rules.ts';
import { STATUSES, text } from '../schema.ts';
import { PROJECT_MAX_LENGTH } from '../project-schema.ts';
import type { PhaseContentModule } from './module.ts';

export const MATRIX_MAX_LENGTH = { teamAussage: 240, tatsache: 200 } as const;

/** What the team says about a real risk when the player has it checked (P-160). */
const statementSchema = z.strictObject({
  risiko: z.string(),
  text: text(MATRIX_MAX_LENGTH.teamAussage),
  autor: text(PROJECT_MAX_LENGTH.autor),
  status: z.enum(STATUSES),
});

/**
 * What is known in the project about a risk before it is rated (P-160): one observation the
 * probability can be read from and one for the impact. Without them a card could only be guessed.
 */
const factSchema = z.strictObject({
  risiko: z.string(),
  wahrscheinlichkeit: text(MATRIX_MAX_LENGTH.tatsache),
  auswirkung: text(MATRIX_MAX_LENGTH.tatsache),
  autor: text(PROJECT_MAX_LENGTH.autor),
  status: z.enum(STATUSES),
});

/**
 * Phase 2 needs little of its own: the cards, their true ratings and what the AI says about
 * them are the risks of the project. The block adds the facts on a card and the voice of the
 * team. Both may be missing; the card then shows the wording only, the answer the rating only.
 */
export const matrixSpielSchema = z.strictObject({
  tatsachen: z.array(factSchema).optional(),
  teamAussagen: z.array(statementSchema).optional(),
});
export type MatrixSpiel = z.infer<typeof matrixSpielSchema>;

export const matrixContent: PhaseContentModule<MatrixSpiel> = {
  id: 'matrix',
  spielSchema: matrixSpielSchema,
  checkRules(phase, project) {
    const issues: RuleIssue[] = [];
    const seen = new Set<string>();
    (phase.spiel.teamAussagen ?? []).forEach((statement, i) => {
      const path = `spiel.teamAussagen[${i}].risiko`;
      const risk = project.risiken.find((r) => r.id === statement.risiko);
      if (!risk) {
        issues.push({
          path,
          message: `«${statement.risiko}» ist kein Risiko des Projekts`,
          severity: 'error',
        });
      } else if (risk.art !== 'echt') {
        issues.push({
          path,
          message: `«${statement.risiko}» ist ein Scheinrisiko; dafür gilt seine «erklaerung» in projekt.json`,
          severity: 'error',
        });
      }
      if (seen.has(statement.risiko)) {
        issues.push({
          path,
          message: `für «${statement.risiko}» gibt es schon eine Aussage des Teams`,
          severity: 'error',
        });
      }
      seen.add(statement.risiko);
    });
    const withFacts = new Set<string>();
    (phase.spiel.tatsachen ?? []).forEach((fact, i) => {
      const path = `spiel.tatsachen[${i}].risiko`;
      if (!project.risiken.some((r) => r.id === fact.risiko)) {
        issues.push({
          path,
          message: `«${fact.risiko}» ist kein Risiko des Projekts`,
          severity: 'error',
        });
      }
      if (withFacts.has(fact.risiko)) {
        issues.push({
          path,
          message: `für «${fact.risiko}» gibt es schon Tatsachen`,
          severity: 'error',
        });
      }
      withFacts.add(fact.risiko);
    });
    return issues;
  },
  // P-64: drafts are hidden; a card then shows the wording only and the answer the rating
  // without a reason, so the phase stays playable whatever is left.
  selectReleased(spiel) {
    const released: MatrixSpiel = {};
    if (spiel.tatsachen) {
      released.tatsachen = spiel.tatsachen.filter((f) => f.status === 'freigegeben');
    }
    if (spiel.teamAussagen) {
      released.teamAussagen = spiel.teamAussagen.filter((s) => s.status === 'freigegeben');
    }
    return { spiel: released, available: true };
  },
};
