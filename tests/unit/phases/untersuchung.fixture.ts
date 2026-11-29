import type { Evidence, UntersuchungSpiel } from '../../../src/content/phases/untersuchung.ts';
import { EVIDENCE_KINDS, VERDICTS } from '../../../src/content/phases/untersuchung.ts';

const two = (n: number) => String(n).padStart(2, '0');

/** A valid `spiel` block of phase 5: five pieces per finding (B-01 … B-20) and three main causes. */
export function makeUntersuchungSpiel(): UntersuchungSpiel {
  const beweisstuecke: Evidence[] = Array.from({ length: 20 }, (_, i) => ({
    id: `B-${two(i + 1)}`,
    art: EVIDENCE_KINDS[i % EVIDENCE_KINDS.length] ?? 'dokument',
    titel: `Beweisstück ${i + 1}`,
    kopf: `Kopf ${i + 1}`,
    inhalt: `Inhalt ${i + 1}.`,
    befund: VERDICTS[i % VERDICTS.length] ?? 'in_ordnung',
    pruefung: `Prüfung ${i + 1}.`,
    erklaerung: `Erklärung ${i + 1}.`,
    autor: 'XX',
    status: 'freigegeben',
  }));
  return {
    fall: { titel: 'Nachbarprojekt', beschreibung: 'Ein Projekt, das gescheitert ist.' },
    beweisstuecke,
    hauptursachen: [
      { id: 'U-1', text: 'Niemand hat geprüft.', einstufung: 'gut', erklaerung: 'Richtig.' },
      { id: 'U-2', text: 'Zeitdruck.', einstufung: 'vertretbar', erklaerung: 'Teilweise.' },
      { id: 'U-3', text: 'Die AI war schuld.', einstufung: 'riskant', erklaerung: 'Falsch.' },
    ],
  };
}
