import { z } from 'zod';
import type { PhaseContent, Project } from '../project-schema.ts';
import type { RuleIssue } from '../rules.ts';
import { STATUSES, STRATEGY_IDS, text } from '../schema.ts';
import type { PhaseContentModule } from './module.ts';

/**
 * Phase 3, «Planen und Zeitraffer» (P-200 ff.): what its game needs beyond the risks of the
 * project. For every risk one plan: what each of the four strategies means here and costs,
 * what the AI proposes, and why the recommended strategy fits.
 */

/** What a measure costs. A measure never gives anything back, so there are no positive steps. */
export const COST_LEVELS = ['0', '-klein', '-mittel', '-gross'] as const;

export const MASSNAHMEN_MAX_LENGTH = {
  massnahme: 160,
  begruendung: 200,
  erklaerung: 300,
  autor: 10,
} as const;

/** What the content must offer so that the AI plan can be neither trusted nor ignored blindly (P-208). */
export const MASSNAHMEN_LIMITS = {
  /** Real risks for which the AI proposes another strategy than the recommended one, at least. */
  minAiOff: 4,
  /** Real risks for which the AI proposes the recommended strategy, at least. */
  minAiRight: 4,
  /** Plans in which the AI's cost estimate differs from what its proposal really costs, at least. */
  minAiCostOff: 3,
} as const;

const L = MASSNAHMEN_MAX_LENGTH;

/** Measures are paid from budget and time (P-203); stability is what they protect. */
const costSchema = z.strictObject({
  budget: z.enum(COST_LEVELS),
  zeit: z.enum(COST_LEVELS),
});

const measureSchema = z.strictObject({
  text: text(L.massnahme),
  kosten: costSchema,
});

const planSchema = z.strictObject({
  risiko: z.string(),
  massnahmen: z.strictObject({
    vermeiden: measureSchema,
    vermindern: measureSchema,
    uebertragen: measureSchema,
    /** Accepting is free by definition (M-21), so it has a text and no cost. */
    akzeptieren: z.strictObject({ text: text(L.massnahme) }),
  }),
  aiVorschlag: z.strictObject({
    strategie: z.enum(STRATEGY_IDS),
    /** What the AI says its proposal costs. The real cost is in `massnahmen`. */
    kostenschaetzung: costSchema,
    begruendung: text(L.begruendung),
  }),
  /** Shown in the evaluation: why the recommended strategy fits this risk. */
  erklaerung: text(L.erklaerung),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

export const massnahmenSpielSchema = z.strictObject({
  plaene: z.array(planSchema),
});

export type MassnahmenSpiel = z.infer<typeof massnahmenSpielSchema>;
export type MeasurePlan = MassnahmenSpiel['plaene'][number];
export type MeasureCost = z.infer<typeof costSchema>;
export type CostLevel = (typeof COST_LEVELS)[number];

const NO_COST: MeasureCost = { budget: '0', zeit: '0' };

/** What a strategy of a plan really costs. */
export function measureCostOf(
  plan: MeasurePlan,
  strategie: (typeof STRATEGY_IDS)[number],
): MeasureCost {
  return strategie === 'akzeptieren' ? NO_COST : plan.massnahmen[strategie].kosten;
}

export function sameCost(a: MeasureCost, b: MeasureCost): boolean {
  return a.budget === b.budget && a.zeit === b.zeit;
}

function checkRules(phase: PhaseContent<MassnahmenSpiel>, project: Project): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const error = (path: string, message: string) =>
    void issues.push({ path, message, severity: 'error' });
  const { plaene } = phase.spiel;
  const seen = new Set<string>();
  let aiOff = 0;
  let aiRight = 0;
  let aiCostOff = 0;

  plaene.forEach((plan, index) => {
    const path = `spiel.plaene[${index}] (${plan.risiko})`;
    const risk = project.risiken.find((r) => r.id === plan.risiko);
    if (!risk) {
      error(`${path}.risiko`, `«${plan.risiko}» ist kein Risiko dieses Projekts`);
      return;
    }
    if (seen.has(plan.risiko)) {
      error(`${path}.risiko`, `für «${plan.risiko}» gibt es mehr als einen Plan`);
    }
    seen.add(plan.risiko);

    const ai = plan.aiVorschlag;
    if (ai.strategie === 'akzeptieren' && !sameCost(ai.kostenschaetzung, NO_COST)) {
      error(
        `${path}.aiVorschlag.kostenschaetzung`,
        'Akzeptieren kostet nichts; die Schätzung muss für Budget und Zeit «0» sein',
      );
    }
    // A released risk with a draft plan would show unchecked texts in the published build (F-906).
    if (risk.status === 'freigegeben' && plan.status !== 'freigegeben') {
      error(
        `${path}.status`,
        `das Risiko «${plan.risiko}» ist freigegeben, sein Plan aber noch ein Entwurf`,
      );
    }
    if (!sameCost(ai.kostenschaetzung, measureCostOf(plan, ai.strategie))) aiCostOff += 1;
    if (risk.art === 'echt') {
      if (ai.strategie === risk.empfohleneStrategie) aiRight += 1;
      else aiOff += 1;
    }
  });

  const missing = project.risiken.filter((r) => !seen.has(r.id)).map((r) => r.id);
  if (missing.length > 0) {
    error(
      'spiel.plaene',
      `jedes Risiko des Projekts braucht einen Plan; es fehlen: ${missing.join(', ')}`,
    );
  }
  // Counted only for a complete set, or a missing plan would be reported three times over.
  if (missing.length === 0) {
    const { minAiOff, minAiRight, minAiCostOff } = MASSNAHMEN_LIMITS;
    if (aiOff < minAiOff) {
      error(
        'spiel.plaene',
        `die AI muss bei mindestens ${minAiOff} echten Risiken eine andere als die empfohlene Strategie vorschlagen, tut es aber nur bei ${aiOff}`,
      );
    }
    if (aiRight < minAiRight) {
      error(
        'spiel.plaene',
        `die AI muss bei mindestens ${minAiRight} echten Risiken die empfohlene Strategie vorschlagen, tut es aber nur bei ${aiRight}`,
      );
    }
    if (aiCostOff < minAiCostOff) {
      error(
        'spiel.plaene',
        `die Kostenschätzung der AI muss bei mindestens ${minAiCostOff} Plänen von den tatsächlichen Kosten abweichen, tut es aber nur bei ${aiCostOff}`,
      );
    }
  }
  return issues;
}

export const massnahmenContent: PhaseContentModule<MassnahmenSpiel> = {
  id: 'massnahmen',
  spielSchema: massnahmenSpielSchema,
  checkRules,
  // A released risk always has a released plan (checkRules), and risks that are drafts are
  // not drawn in the published build. So whatever is left is enough to play (P-64).
  selectReleased: (spiel) => ({
    spiel: { plaene: spiel.plaene.filter((plan) => plan.status === 'freigegeben') },
    available: true,
  }),
};
