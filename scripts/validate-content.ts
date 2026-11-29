/**
 * Checks every level file against schema and content rules (F-903, F-905).
 * Exit code 1 if any file is invalid, so the CI stops before a broken file ships.
 */
import { validateLevelJson } from '../src/content/validate.ts';
import { CONTENT_RULES } from '../src/core/balance.ts';
import { validateProjectJson } from '../src/content/project-validate.ts';
import { readLevelFiles } from './read-levels.ts';
import { readProjectFiles } from './read-project.ts';

const files = readLevelFiles();
const names = Object.keys(files);
let errorCount = 0;
let warningCount = 0;

if (names.length === 0) {
  console.error('Keine Inhaltsdateien in content/levels gefunden.');
  process.exit(1);
}

for (const name of names) {
  const result = validateLevelJson(files[name] ?? '', name, CONTENT_RULES);
  for (const warning of result.warnings) console.warn(`Hinweis: ${warning}`);
  warningCount += result.warnings.length;
  if (result.ok) {
    const drafts = result.level.situationen.filter((s) => s.status === 'entwurf').length;
    console.log(
      `OK      ${name}: ${result.level.situationen.length} Situationen (${drafts} im Entwurf), ${result.level.theorie.length} Theorie-Schritte`,
    );
  } else {
    for (const error of result.errors) console.error(`FEHLER  ${error}`);
    errorCount += result.errors.length;
  }
}

// P-61: the project in five phases is checked as a whole, its phase files with their games' rules.
const projectFiles = readProjectFiles();
const project = validateProjectJson(projectFiles, CONTENT_RULES);
for (const warning of project.warnings) console.warn(`Hinweis: ${warning}`);
warningCount += project.warnings.length;
if (project.ok) {
  const { risiken } = project.content.project;
  const situations = project.content.phases.reduce((sum, p) => sum + p.situationen.length, 0);
  console.log(
    `OK      Projekt «${project.content.project.titel}»: ${risiken.filter((r) => r.art === 'echt').length} Risiken, ${risiken.filter((r) => r.art === 'schein').length} Scheinrisiken, ${situations} Situationen in ${project.content.phases.length} Phasen`,
  );
} else {
  for (const error of project.errors) console.error(`FEHLER  ${error}`);
  errorCount += project.errors.length;
}
names.push(...Object.keys(projectFiles));

console.log(
  `\n${names.length} Datei(en) geprüft: ${errorCount} Fehler, ${warningCount} Hinweis(e).`,
);
process.exit(errorCount > 0 ? 1 : 0);
