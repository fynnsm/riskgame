import { isEstimateRight } from './project-rules.ts';
import type { ProjectContent } from './project-schema.ts';
import { STRATEGY_IDS } from './schema.ts';

interface Countable {
  status: string;
  autor: string;
}

/** Content written by Claude Code carries this author mark (chapter 13). */
const CLAUDE_AUTHOR = 'CC';

function row(label: string, items: readonly Countable[]): string {
  const drafts = items.filter((i) => i.status === 'entwurf').length;
  const claude = items.filter((i) => i.autor === CLAUDE_AUTHOR).length;
  return `| ${label} | ${items.length} | ${drafts} | ${items.length - drafts} | ${claude} |`;
}

/** The part of docs/CONTENT-REPORT.md about the project in five phases (F-912, P-62). */
export function projectReport(content: ProjectContent): string {
  const { project, phases } = content;
  const real = project.risiken.filter((r) => r.art === 'echt');
  const apparent = project.risiken.filter((r) => r.art === 'schein');
  const right = real.filter(isEstimateRight).length;
  const strategies = STRATEGY_IDS.map(
    (id) => `${id} ${real.filter((r) => r.empfohleneStrategie === id).length}`,
  ).join(', ');
  return [
    `## Projekt «${project.titel}» (ein Projekt, fünf Phasen)`,
    '',
    '| Teil | Anzahl | Entwurf | Freigegeben | Von Claude (Autor CC) |',
    '|---|---|---|---|---|',
    row('Echte Risiken', real),
    row('Scheinrisiken', apparent),
    ...phases.map((p) => row(`Phase ${p.nummer}: Situationen`, p.situationen)),
    '',
    `Orte: ${project.orte.map((o) => o.name).join(', ')}.`,
    '',
    `AI-Schätzungen der echten Risiken: ${right} treffen die wahre Einstufung, ${real.length - right} weichen ab.`,
    '',
    `Empfohlene Strategien: ${strategies}.`,
    '',
    `Theorie-Karten pro Phase: ${phases.map((p) => p.theorie.length).join(', ')}. Situationen pro Durchgang: ${phases.map((p) => p.situationenProDurchgang).join(', ')}.`,
    '',
  ].join('\n');
}
