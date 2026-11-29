import { z } from 'zod';
import type { RuleIssue } from '../rules.ts';
import { STATUSES, text } from '../schema.ts';
import type { PhaseContentModule } from './module.ts';

/** Where a report in the control room comes from. */
export const REPORT_SOURCES = ['kennzahl', 'ai', 'team'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

export const LEITSTAND_MAX_LENGTH = { meldung: 200, befund: 240, autor: 10 } as const;

/**
 * What the pool must hold so that every run can be filled (P-262). The numbers follow from
 * `BALANCE.project.phases.leitstand`; a unit test keeps the two in step.
 */
export const LEITSTAND_LIMITS = {
  /** Early sign, threshold crossed, acute: one report per stage of a deviation. */
  signalsPerDeviation: 3,
  /** Real deviations one run plays, and how many of them the AI must be silent about. */
  deviationsPerRun: 4,
  silentPerRun: 2,
  /** Six weeks of four reports, less one report per deviation: the most a run can need. */
  minFalseAlarms: 20,
  /** Enough false alarms of the AI that no run goes without one. */
  minAiFalseAlarms: 5,
} as const;

const L = LEITSTAND_MAX_LENGTH;

const signalSchema = z.strictObject({
  quelle: z.enum(REPORT_SOURCES),
  /** What the control room shows before anyone has looked into it. */
  meldung: text(L.meldung),
  /** What checking the report brings to light. */
  befund: text(L.befund),
});

const deviationSchema = z.strictObject({
  id: z.string(),
  /** The real risk of the project that is about to happen. */
  risiko: z.string(),
  /** One report per stage, in order: early sign, threshold crossed, acute. */
  signale: z.array(signalSchema),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

const falseAlarmSchema = z.strictObject({
  id: z.string(),
  quelle: z.enum(REPORT_SOURCES),
  meldung: text(L.meldung),
  befund: text(L.befund),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

export const leitstandSpielSchema = z.strictObject({
  abweichungen: z.array(deviationSchema),
  fehlalarme: z.array(falseAlarmSchema),
});

export type LeitstandSpiel = z.infer<typeof leitstandSpielSchema>;
export type LeitstandDeviation = LeitstandSpiel['abweichungen'][number];
export type LeitstandSignal = LeitstandDeviation['signale'][number];
export type LeitstandFalseAlarm = LeitstandSpiel['fehlalarme'][number];

/** A deviation none of whose reports comes from the AI: the one the AI does not see (P-254). */
export function isSilent(deviation: LeitstandDeviation): boolean {
  return deviation.signale.every((signal) => signal.quelle !== 'ai');
}

function duplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) twice.add(id);
    seen.add(id);
  }
  return [...twice];
}

/** Phase 4: the content of the control room and the rules that span its fields (P-262). */
export const leitstandContent: PhaseContentModule<LeitstandSpiel> = {
  id: 'leitstand',
  spielSchema: leitstandSpielSchema,
  checkRules(phase, project, rules) {
    const issues: RuleIssue[] = [];
    const error = (path: string, message: string) =>
      issues.push({ path, message, severity: 'error' });
    const limits = LEITSTAND_LIMITS;
    const { abweichungen, fehlalarme } = phase.spiel;
    const n = phase.nummer;

    const deviationPattern = new RegExp(`^P${n}-A\\d{2}$`);
    abweichungen.forEach((deviation, i) => {
      const base = `spiel.abweichungen[${i}] (${deviation.id})`;
      if (!deviationPattern.test(deviation.id)) {
        error(`${base}.id`, `passt nicht zum Muster P${n}-A<zweistellige Nummer>`);
      }
      const risk = project.risiken.find((r) => r.id === deviation.risiko);
      if (!risk) {
        error(`${base}.risiko`, `«${deviation.risiko}» ist kein Risiko des Projekts`);
      } else if (risk.art !== 'echt') {
        error(
          `${base}.risiko`,
          `«${deviation.risiko}» ist ein Scheinrisiko; eine Abweichung braucht ein echtes Risiko`,
        );
      }
      if (deviation.signale.length !== limits.signalsPerDeviation) {
        error(
          `${base}.signale`,
          `braucht genau ${limits.signalsPerDeviation} Meldungen (Frühzeichen, Schwelle, akut), hat aber ${deviation.signale.length}`,
        );
      }
    });
    for (const id of duplicates(abweichungen.map((d) => d.id))) {
      error('spiel.abweichungen', `die ID «${id}» kommt mehrfach vor`);
    }
    for (const id of duplicates(abweichungen.map((d) => d.risiko))) {
      error('spiel.abweichungen', `das Risiko «${id}» hat mehr als eine Abweichung`);
    }

    // A run draws only part of the risks. Whatever it draws, enough deviations must remain.
    const real = project.risiken.filter((r) => r.art === 'echt').length;
    const notDrawn = Math.max(0, real - rules.projectDraw.echt);
    const minDeviations = notDrawn + limits.deviationsPerRun;
    if (abweichungen.length < minDeviations) {
      error(
        'spiel.abweichungen',
        `zu wenige Abweichungen: ${abweichungen.length}, nötig sind mindestens ${minDeviations} (${limits.deviationsPerRun} pro Durchgang + ${notDrawn} Risiken, die ein Durchgang nicht zieht)`,
      );
    }
    const silent = abweichungen.filter(isSilent).length;
    const minSilent = notDrawn + limits.silentPerRun;
    if (silent < minSilent) {
      error(
        'spiel.abweichungen',
        `nur ${silent} Abweichung(en) ohne Meldung der AI, nötig sind mindestens ${minSilent}, damit jeder Durchgang ${limits.silentPerRun} hat`,
      );
    }
    const reported = abweichungen.length - silent;
    if (reported < notDrawn + 1) {
      error(
        'spiel.abweichungen',
        `nur ${reported} Abweichung(en) mit einer Meldung der AI (Quelle «ai»), nötig sind mindestens ${notDrawn + 1}, damit jeder Durchgang eine hat`,
      );
    }

    const alarmPattern = new RegExp(`^P${n}-F\\d{2}$`);
    fehlalarme.forEach((alarm, i) => {
      if (!alarmPattern.test(alarm.id)) {
        error(
          `spiel.fehlalarme[${i}] (${alarm.id}).id`,
          `passt nicht zum Muster P${n}-F<zweistellige Nummer>`,
        );
      }
    });
    for (const id of duplicates(fehlalarme.map((a) => a.id))) {
      error('spiel.fehlalarme', `die ID «${id}» kommt mehrfach vor`);
    }
    if (fehlalarme.length < limits.minFalseAlarms) {
      error(
        'spiel.fehlalarme',
        `zu wenige Fehlalarme: ${fehlalarme.length}, nötig sind mindestens ${limits.minFalseAlarms}`,
      );
    }
    const aiAlarms = fehlalarme.filter((a) => a.quelle === 'ai').length;
    if (aiAlarms < limits.minAiFalseAlarms) {
      error(
        'spiel.fehlalarme',
        `nur ${aiAlarms} Fehlalarm(e) der AI, nötig sind mindestens ${limits.minAiFalseAlarms}`,
      );
    }
    return issues;
  },
  // P-64: without drafts the control room is offered only if a run can still be filled. The
  // rules of the game cope with a pool that is thinner than `checkRules` demands.
  selectReleased(spiel) {
    const released = <T extends { status: string }>(items: readonly T[]): T[] =>
      items.filter((item) => item.status === 'freigegeben');
    const abweichungen = released(spiel.abweichungen);
    const fehlalarme = released(spiel.fehlalarme);
    return {
      spiel: { abweichungen, fehlalarme },
      available:
        abweichungen.length >= LEITSTAND_LIMITS.deviationsPerRun &&
        abweichungen.filter(isSilent).length >= LEITSTAND_LIMITS.silentPerRun &&
        fehlalarme.length >= LEITSTAND_LIMITS.minFalseAlarms,
    };
  },
};
