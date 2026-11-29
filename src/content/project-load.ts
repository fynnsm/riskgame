import type { ContentRules } from './effects.ts';
import type { PhaseContentModule } from './phases/module.ts';
import { PHASE_CONTENT } from './phases/index.ts';
import type { ProjectContent } from './project-schema.ts';
import { validateProject } from './project-validate.ts';

export interface ProjectLoadResult {
  /** Null if the files are invalid or missing. */
  content: ProjectContent | null;
  /** False if too little released content remains (F-906); the project is then not offered. */
  available: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * F-906: the published build shows released content only, unless drafts are switched on.
 * Risks and situations are filtered; a project that can no longer draw a full run is not offered.
 */
export function selectPlayableProject(
  content: ProjectContent,
  showDrafts: boolean,
  rules: Pick<ContentRules, 'projectDraw'>,
  modules: readonly PhaseContentModule[] = PHASE_CONTENT,
): { content: ProjectContent; available: boolean } {
  const released = <T extends { status: string }>(items: readonly T[]): T[] =>
    showDrafts ? [...items] : items.filter((item) => item.status === 'freigegeben');
  const risiken = released(content.project.risiken);
  // What a game keeps in its `spiel` block only its module can filter (P-64).
  let gamesAvailable = true;
  const phases = content.phases.map((phase) => {
    const select = showDrafts ? undefined : modules[phase.nummer - 1]?.selectReleased;
    const game = select ? select(phase.spiel, phase) : { spiel: phase.spiel, available: true };
    gamesAvailable &&= game.available;
    return { ...phase, situationen: released(phase.situationen), spiel: game.spiel };
  });
  const count = (art: 'echt' | 'schein') => risiken.filter((r) => r.art === art).length;
  const available =
    gamesAvailable &&
    count('echt') >= rules.projectDraw.echt &&
    count('schein') >= rules.projectDraw.schein &&
    phases.every((phase) => phase.situationen.length >= phase.situationenProDurchgang);
  return { content: { project: { ...content.project, risiken }, phases }, available };
}

/** Validates the bundled files and applies the draft filter. Never throws. */
export function loadProject(
  files: Readonly<Record<string, unknown>>,
  rules: ContentRules,
  showDrafts: boolean,
  modules: readonly PhaseContentModule[] = PHASE_CONTENT,
): ProjectLoadResult {
  const result = validateProject(files, rules, modules);
  if (!result.ok) {
    return { content: null, available: false, errors: result.errors, warnings: result.warnings };
  }
  const playable = selectPlayableProject(result.content, showDrafts, rules, modules);
  return { ...playable, errors: [], warnings: result.warnings };
}
