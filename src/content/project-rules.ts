import type { ContentRules } from './effects.ts';
import { hasNegativeEffect } from './effects.ts';
import type { PhaseContent, Project, RealRisk } from './project-schema.ts';
import { PHASE_IDS, phaseFileName } from './project-schema.ts';
import type { RuleIssue } from './rules.ts';
import { checkSituationRules, checkVideoUrl } from './rules.ts';
import { GAUGE_KEYS, PROCESS_STEPS, STRATEGY_IDS } from './schema.ts';

export const PROJECT_LIMITS = {
  places: { min: 3, max: 6 },
  /** The pool holds this many more risks than a run draws, so that two runs differ. */
  poolSurplus: { echt: 4, schein: 1 },
  /** At least this many AI estimates are wrong, and this many right: neither trust nor distrust always pays. */
  minWrongEstimates: 3,
  minRightEstimates: 3,
  learningGoals: { min: 1, max: 4 },
  theorySteps: { min: 2, max: 4 },
} as const;

function duplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) twice.add(id);
    seen.add(id);
  }
  return [...twice];
}

export function isEstimateRight(risk: RealRisk): boolean {
  return (
    risk.aiSchaetzung.wahrscheinlichkeit === risk.wahrscheinlichkeit &&
    risk.aiSchaetzung.auswirkung === risk.auswirkung
  );
}

/** Rules of the project file that span several fields. */
export function checkProjectRules(project: Project, rules: ContentRules): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const error = (path: string, message: string) =>
    issues.push({ path, message, severity: 'error' });
  const limits = PROJECT_LIMITS;

  if (!/^projekt-\d+$/.test(project.id)) {
    error('id', `«${project.id}» passt nicht zum Muster projekt-<Nummer>`);
  }

  const places = project.orte;
  if (places.length < limits.places.min || places.length > limits.places.max) {
    error(
      'orte',
      `braucht ${limits.places.min} bis ${limits.places.max} Orte, hat aber ${places.length}`,
    );
  }
  for (const id of duplicates(places.map((p) => p.id))) {
    error('orte', `die ID «${id}» kommt mehrfach vor`);
  }
  const placeIds = new Set(places.map((p) => p.id));

  for (const id of duplicates(project.risiken.map((r) => r.id))) {
    error('risiken', `die ID «${id}» kommt mehrfach vor`);
  }
  project.risiken.forEach((risk, i) => {
    const base = `risiken[${i}] (${risk.id})`;
    const pattern = risk.art === 'echt' ? /^R-\d{2}$/ : /^SR-\d{2}$/;
    if (!pattern.test(risk.id)) {
      error(
        `${base}.id`,
        risk.art === 'echt'
          ? 'passt nicht zum Muster R-<zweistellige Nummer>'
          : 'passt nicht zum Muster SR-<zweistellige Nummer>',
      );
    }
    if (!placeIds.has(risk.ort)) {
      error(`${base}.ort`, `«${risk.ort}» ist kein Ort dieses Projekts`);
    }
    if (risk.art === 'echt') {
      if (!hasNegativeEffect(risk.schaden)) {
        error(`${base}.schaden`, 'ein Risiko braucht mindestens eine negative Wirkung');
      }
      if (GAUGE_KEYS.some((key) => risk.schaden[key].startsWith('+'))) {
        error(`${base}.schaden`, 'der Schaden eines Risikos darf keine Anzeige verbessern');
      }
    }
  });

  const real = project.risiken.filter((r) => r.art === 'echt');
  const apparent = project.risiken.filter((r) => r.art === 'schein');
  const minReal = rules.projectDraw.echt + limits.poolSurplus.echt;
  const minApparent = rules.projectDraw.schein + limits.poolSurplus.schein;
  if (real.length < minReal) {
    error(
      'risiken',
      `zu wenige echte Risiken: ${real.length}, nötig sind mindestens ${minReal} (${rules.projectDraw.echt} pro Durchgang + ${limits.poolSurplus.echt})`,
    );
  }
  if (apparent.length < minApparent) {
    error(
      'risiken',
      `zu wenige Scheinrisiken: ${apparent.length}, nötig sind mindestens ${minApparent} (${rules.projectDraw.schein} pro Durchgang + ${limits.poolSurplus.schein})`,
    );
  }
  for (const strategy of STRATEGY_IDS) {
    if (!real.some((r) => r.empfohleneStrategie === strategy)) {
      error('risiken', `die Strategie «${strategy}» ist bei keinem Risiko die empfohlene`);
    }
  }
  const right = real.filter(isEstimateRight).length;
  const wrong = real.length - right;
  if (wrong < limits.minWrongEstimates) {
    error(
      'risiken',
      `nur ${wrong} AI-Schätzung(en) weichen von der wahren Einstufung ab, nötig sind mindestens ${limits.minWrongEstimates}`,
    );
  }
  if (right < limits.minRightEstimates) {
    error(
      'risiken',
      `nur ${right} AI-Schätzung(en) treffen die wahre Einstufung, nötig sind mindestens ${limits.minRightEstimates}`,
    );
  }
  return issues;
}

/** Rules every phase file must hold, whatever its game is. */
export function checkPhaseRules(phase: PhaseContent, rules: ContentRules): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const error = (path: string, message: string) =>
    issues.push({ path, message, severity: 'error' });
  const limits = PROJECT_LIMITS;
  const n = phase.nummer;

  if (phase.id !== `phase-${n}`) error('id', `muss «phase-${n}» sein, weil nummer ${n} ist`);
  const expectedStep = PROCESS_STEPS[n - 1];
  if (phase.prozessschritt !== expectedStep) {
    error('prozessschritt', `muss für Phase ${n} «${expectedStep}» sein`);
  }

  const goals = phase.lernziele;
  if (goals.length < limits.learningGoals.min || goals.length > limits.learningGoals.max) {
    error(
      'lernziele',
      `braucht ${limits.learningGoals.min} bis ${limits.learningGoals.max} Einträge, hat aber ${goals.length}`,
    );
  }
  const goalPattern = new RegExp(`^P${n}-Z\\d+$`);
  goals.forEach((goal, i) => {
    if (!goalPattern.test(goal.id)) {
      error(`lernziele[${i}].id`, `«${goal.id}» passt nicht zum Muster P${n}-Z<Nummer>`);
    }
  });
  for (const id of duplicates(goals.map((g) => g.id))) {
    error('lernziele', `die ID «${id}» kommt mehrfach vor`);
  }
  const goalIds = new Set(goals.map((g) => g.id));

  const steps = phase.theorie;
  if (steps.length < limits.theorySteps.min || steps.length > limits.theorySteps.max) {
    error(
      'theorie',
      `braucht ${limits.theorySteps.min} bis ${limits.theorySteps.max} Schritte, hat aber ${steps.length}`,
    );
  }
  const theoryPattern = new RegExp(`^P${n}-T\\d+$`);
  steps.forEach((step, i) => {
    if (!theoryPattern.test(step.id)) {
      error(`theorie[${i}].id`, `«${step.id}» passt nicht zum Muster P${n}-T<Nummer>`);
    }
    if (step.typ === 'video') {
      const problem = checkVideoUrl(step.url);
      if (problem) error(`theorie[${i}].url`, problem);
    }
  });
  for (const id of duplicates(steps.map((s) => s.id))) {
    error('theorie', `die ID «${id}» kommt mehrfach vor`);
  }

  const pool = phase.situationen;
  if (pool.length < phase.situationenProDurchgang) {
    error(
      'situationen',
      `der Pool ist zu klein: ${pool.length} Situationen, nötig sind mindestens ${phase.situationenProDurchgang}`,
    );
  }
  for (const id of duplicates(pool.map((s) => s.id))) {
    error('situationen', `die ID «${id}» kommt mehrfach vor`);
  }
  const situationPattern = new RegExp(`^P${n}-S\\d{2}$`);
  pool.forEach((situation, i) => {
    const base = `situationen[${i}] (${situation.id})`;
    if (!situationPattern.test(situation.id)) {
      error(`${base}.id`, `passt nicht zum Muster P${n}-S<zweistellige Nummer>`);
    }
    if (!goalIds.has(situation.lernziel)) {
      error(`${base}.lernziel`, `«${situation.lernziel}» ist kein Lernziel dieser Phase`);
    }
    issues.push(...checkSituationRules(situation, base, rules.effectPoints));
  });
  return issues;
}

/** The file names a complete project consists of. */
export function expectedProjectFiles(): string[] {
  return ['projekt.json', ...PHASE_IDS.map((_, i) => phaseFileName(i + 1))];
}
