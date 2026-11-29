import type { LeitstandSpiel } from '../../../src/content/phases/leitstand.ts';

const two = (n: number) => String(n).padStart(2, '0');

/**
 * A valid `spiel` block of phase 4 for the test project: twelve deviations on R-01 to R-12, the
 * first six without a report of the AI, and 22 false alarms, every third from the AI.
 */
export function makeLeitstandSpiel(): LeitstandSpiel {
  const sources = ['kennzahl', 'ai', 'team'] as const;
  return {
    abweichungen: Array.from({ length: 12 }, (_, i) => ({
      id: `P4-A${two(i + 1)}`,
      risiko: `R-${two(i + 1)}`,
      signale: [1, 2, 3].map((stage) => ({
        quelle: i >= 6 && stage === 2 ? ('ai' as const) : stage === 1 ? 'team' : 'kennzahl',
        meldung: `Meldung ${i + 1}, Stufe ${stage}.`,
        befund: `Befund ${i + 1}, Stufe ${stage}.`,
      })),
      autor: 'XX',
      status: 'freigegeben' as const,
    })),
    fehlalarme: Array.from({ length: 22 }, (_, i) => ({
      id: `P4-F${two(i + 1)}`,
      quelle: sources[i % 3] ?? 'team',
      meldung: `Fehlalarm ${i + 1}.`,
      befund: `Entwarnung ${i + 1}.`,
      autor: 'XX',
      status: 'freigegeben' as const,
    })),
  };
}
