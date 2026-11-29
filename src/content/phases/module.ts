import { z } from 'zod';
import type { ContentRules } from '../effects.ts';
import type { PhaseContent, PhaseId, Project } from '../project-schema.ts';
import type { RuleIssue } from '../rules.ts';

/**
 * What a phase contributes to the checking of content: the schema of its `spiel` block and
 * the rules that span fields or refer to the risks of the project.
 */
export interface PhaseContentModule<G = unknown> {
  readonly id: PhaseId;
  readonly spielSchema: z.ZodType<G>;
  /** Paths are relative to the phase file, e.g. `spiel.hinweise[2].risiko`. */
  checkRules(phase: PhaseContent<G>, project: Project, rules: ContentRules): RuleIssue[];
  /**
   * P-64, F-906: the `spiel` block without its draft elements, and whether enough is left
   * to play the phase. Needed as soon as anything in `spiel` carries a status; a module
   * without it has nothing to hide. Only called when drafts are switched off.
   */
  selectReleased?(spiel: G, phase: PhaseContent<G>): { spiel: G; available: boolean };
}

/** A phase whose game is not built yet has nothing of its own in the file: `"spiel": {}`. */
export const placeholderSpielSchema = z.strictObject({});
export type PlaceholderSpiel = z.infer<typeof placeholderSpielSchema>;

export function placeholderContent(id: PhaseId): PhaseContentModule<PlaceholderSpiel> {
  return { id, spielSchema: placeholderSpielSchema, checkRules: () => [] };
}
