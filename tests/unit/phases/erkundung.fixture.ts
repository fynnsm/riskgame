import type { ErkundungSpiel } from '../../../src/content/phases/erkundung.ts';
import { CLUE_KINDS } from '../../../src/content/phases/erkundung.ts';
import type { Project } from '../../../src/content/project-schema.ts';

const two = (n: number) => String(n).padStart(2, '0');

/** A valid block `spiel` for phase 1: one clue per risk of the project, in the order of its risks. */
export function makeErkundungSpiel(project: Project): ErkundungSpiel {
  return {
    hinweise: project.risiken.map((risk, i) => ({
      id: `H-${two(i + 1)}`,
      risiko: risk.id,
      art: CLUE_KINDS[i % CLUE_KINDS.length] ?? 'gespraech',
      titel: `Hinweis ${i + 1}`,
      text: `Text zu Hinweis ${i + 1}.`,
      ...(risk.art === 'schein' ? { formulierung: `Scheinbar sauber ${i + 1}.` } : {}),
      varianten: [
        { text: `Nur die Folge ${i + 1}.`, mangel: 'Ursache und Ereignis fehlen.' },
        { text: `Eine Massnahme ${i + 1}.`, mangel: 'Das ist eine Massnahme, kein Risiko.' },
      ],
      autor: 'XX',
      status: 'freigegeben' as const,
    })),
  };
}
