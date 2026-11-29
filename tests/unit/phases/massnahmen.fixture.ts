import type { MassnahmenSpiel, MeasurePlan } from '../../../src/content/phases/massnahmen.ts';
import { STRATEGY_IDS } from '../../../src/content/schema.ts';

const two = (n: number) => String(n).padStart(2, '0');

function plan(risiko: string, ai: MeasurePlan['aiVorschlag']): MeasurePlan {
  return {
    risiko,
    massnahmen: {
      vermeiden: {
        text: `Vermeiden ${risiko}.`,
        kosten: { budget: '-mittel', zeit: '-mittel' },
      },
      vermindern: { text: `Vermindern ${risiko}.`, kosten: { budget: '-klein', zeit: '-klein' } },
      uebertragen: { text: `Übertragen ${risiko}.`, kosten: { budget: '-mittel', zeit: '0' } },
      akzeptieren: { text: `Akzeptieren ${risiko}.` },
    },
    aiVorschlag: ai,
    erklaerung: `Erklärung ${risiko}.`,
    autor: 'XX',
    status: 'freigegeben',
  };
}

/**
 * The `spiel` block of phase 3 for the project of `makeProject()`: one plan per risk. The AI
 * proposes the recommended strategy for ten of the fourteen real risks (not for R-02, R-06,
 * R-10, R-14, where it accepts), and its cost estimate is off for R-01, R-07 and R-13.
 */
export function makeMassnahmenSpiel(): MassnahmenSpiel {
  const real = Array.from({ length: 14 }, (_, i) => {
    const recommended = STRATEGY_IDS[i % STRATEGY_IDS.length] ?? 'vermindern';
    const strategie = i % 2 === 0 ? recommended : 'akzeptieren';
    const basis = plan(`R-${two(i + 1)}`, {
      strategie,
      kostenschaetzung: { budget: '0', zeit: '0' },
      begruendung: `Begründung ${i + 1}.`,
    });
    if (strategie !== 'akzeptieren' && i % 6 !== 0) {
      basis.aiVorschlag.kostenschaetzung = basis.massnahmen[strategie].kosten;
    }
    return basis;
  });
  const apparent = Array.from({ length: 5 }, (_, i) =>
    plan(`SR-${two(i + 1)}`, {
      strategie: 'vermindern',
      kostenschaetzung: { budget: '-klein', zeit: '-klein' },
      begruendung: 'Klingt ernst.',
    }),
  );
  return { plaene: [...real, ...apparent] };
}
