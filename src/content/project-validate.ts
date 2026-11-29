import type { z } from 'zod';
import type { ContentRules } from './effects.ts';
import { PHASE_CONTENT } from './phases/index.ts';
import type { PhaseContentModule } from './phases/module.ts';
import { checkPhaseRules, checkProjectRules } from './project-rules.ts';
import type { PhaseContent, Project, ProjectContent } from './project-schema.ts';
import { phaseFileName, phaseSchema, PROJECT_FILE, projectSchema } from './project-schema.ts';
import type { RuleIssue } from './rules.ts';
import { describeIssue, formatPath } from './validate.ts';

export type ProjectValidation =
  | { ok: true; content: ProjectContent; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

const line = (fileName: string, path: string, message: string): string =>
  `${fileName}, Feld «${path}»: ${message}`;

function schemaErrors(fileName: string, error: z.ZodError): string[] {
  return error.issues.map((issue) => line(fileName, formatPath(issue.path), describeIssue(issue)));
}

function split(fileName: string, issues: readonly RuleIssue[]) {
  const of = (severity: RuleIssue['severity']) =>
    issues.filter((i) => i.severity === severity).map((i) => line(fileName, i.path, i.message));
  return { errors: of('error'), warnings: of('warning') };
}

/**
 * Checks the project file and its five phase files together (F-903). A project is playable
 * only as a whole, so one broken file makes the result invalid; every problem is still listed.
 */
export function validateProject(
  files: Readonly<Record<string, unknown>>,
  rules: ContentRules,
  modules: readonly PhaseContentModule[] = PHASE_CONTENT,
): ProjectValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  let project: Project | null = null;
  if (!(PROJECT_FILE in files)) {
    errors.push(line(PROJECT_FILE, '(Datei)', 'fehlt'));
  } else {
    const parsed = projectSchema.safeParse(files[PROJECT_FILE]);
    if (parsed.success) {
      const found = split(PROJECT_FILE, checkProjectRules(parsed.data, rules));
      errors.push(...found.errors);
      warnings.push(...found.warnings);
      project = parsed.data;
    } else {
      errors.push(...schemaErrors(PROJECT_FILE, parsed.error));
    }
  }

  const phases: PhaseContent[] = [];
  modules.forEach((module, index) => {
    const nummer = index + 1;
    const fileName = phaseFileName(nummer);
    if (!(fileName in files)) {
      errors.push(line(fileName, '(Datei)', 'fehlt'));
      return;
    }
    const parsed = phaseSchema(module.spielSchema).safeParse(files[fileName]);
    if (!parsed.success) {
      errors.push(...schemaErrors(fileName, parsed.error));
      return;
    }
    const phase: PhaseContent = parsed.data;
    const issues = checkPhaseRules(phase, rules);
    if (phase.nummer !== nummer) {
      issues.push({
        path: 'nummer',
        message: `muss ${nummer} sein, weil die Datei ${fileName} heisst`,
        severity: 'error',
      });
    }
    // The rules of the game refer to the risks, so they need a project that could be read.
    if (project) issues.push(...module.checkRules(phase, project, rules));
    const found = split(fileName, issues);
    errors.push(...found.errors);
    warnings.push(...found.warnings);
    phases.push(phase);
  });

  if (errors.length > 0 || !project) return { ok: false, errors, warnings };
  return { ok: true, content: { project, phases }, warnings };
}

/** The same from raw JSON text, as the scripts read it from disk. */
export function validateProjectJson(
  texts: Readonly<Record<string, string>>,
  rules: ContentRules,
  modules: readonly PhaseContentModule[] = PHASE_CONTENT,
): ProjectValidation {
  const files: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const [name, json] of Object.entries(texts)) {
    try {
      files[name] = JSON.parse(json);
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      errors.push(line(name, '(Datei)', `ist kein gültiges JSON (${detail})`));
    }
  }
  const result = validateProject(files, rules, modules);
  if (errors.length === 0) return result;
  return {
    ok: false,
    errors: [...errors, ...(result.ok ? [] : result.errors)],
    warnings: result.warnings,
  };
}
