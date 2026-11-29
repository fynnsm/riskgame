import { z } from 'zod';
import type { RuleIssue } from '../rules.ts';
import { STATUSES, text } from '../schema.ts';
import { PROJECT_MAX_LENGTH } from '../project-schema.ts';
import type { PhaseContentModule } from './module.ts';

export const MATRIX_MAX_LENGTH = { teamAussage: 240 } as const;

/** What the team says about a real risk when the player has it checked (P-160). */
const statementSchema = z.strictObject({
  risiko: z.string(),
  text: text(MATRIX_MAX_LENGTH.teamAussage),
  autor: text(PROJECT_MAX_LENGTH.autor),
  status: z.enum(STATUSES),
});

/**
 * Phase 2 needs little of its own: the cards, their true ratings and what the AI says about
 * them are the risks of the project. The block only adds the voice of the team. It may be
 * missing; a check then shows the rating without a reason.
 */
export const matrixSpielSchema = z.strictObject({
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
    return issues;
  },
  // P-64: a draft statement is hidden; the check then shows the rating without a reason,
  // so the phase stays playable whatever is left.
  selectReleased(spiel) {
    if (!spiel.teamAussagen) return { spiel, available: true };
    const teamAussagen = spiel.teamAussagen.filter((s) => s.status === 'freigegeben');
    return { spiel: { ...spiel, teamAussagen }, available: true };
  },
};
