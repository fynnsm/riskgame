import { effectValue } from '../../content/effects.ts';
import type { LeitstandSpiel, ReportSource } from '../../content/phases/leitstand.ts';
import { isSilent } from '../../content/phases/leitstand.ts';
import type { GaugeKey, Rating } from '../../content/schema.ts';
import { GAUGE_KEYS } from '../../content/schema.ts';
import { BALANCE } from '../balance.ts';
import { GameError } from '../game.ts';
import type { Rng } from '../rng.ts';
import { createRng, shuffle } from '../rng.ts';
import type { FlowEvent, GameStep, PhaseContext, PhaseInput, PhaseSite } from '../project/phase.ts';
import { definePhaseGame } from '../project/phase.ts';
import type { Register } from '../project/register.ts';
import { addEntry, findEntry, realRisk, setStatus } from '../project/register.ts';
import type { SiteSign } from '../scene.ts';

/**
 * Phase 4, the control room (P-250 to P-264). Six weeks, each with a handful of reports;
 * only two can be checked per week. Behind some reports stands a real deviation that grows
 * from week to week until it is escalated or the risk happens. The rest are false alarms.
 */

const B = BALANCE.project.phases.leitstand;
const UINT32 = 0x1_0000_0000;

export const LEITSTAND_ACTIONS = ['nichts', 'beobachten', 'eskalieren'] as const;
export type LeitstandAction = (typeof LEITSTAND_ACTIONS)[number];

/** How a deviation ended: escalated too early, in time or late, or the risk happened. */
export type CaseOutcome = 'offen' | 'verfrueht' | 'rechtzeitig' | 'spaet' | 'eingetreten';

export interface LeitstandCase {
  /** The id of the deviation in the content. */
  id: string;
  riskId: string;
  /** The week of its first report. */
  start: number;
  outcome: CaseOutcome;
  /** The week it was escalated or happened in; null while it is open. */
  endWeek: number | null;
  /** Put under watch: its next report arrives checked and costs no check (P-255). */
  watched: boolean;
  /** K-10: the week the watch began that `watched` continues; null without a watch. */
  watchedSince: number | null;
  /** None of its reports comes from the AI (P-254). */
  silent: boolean;
}

export interface LeitstandReport {
  id: string;
  kind: 'abweichung' | 'fehlalarm';
  /** The id of the deviation or of the false alarm in the content. */
  sourceId: string;
  /** 1 early sign, 2 threshold crossed, 3 acute; 0 for a false alarm. */
  stage: number;
  quelle: ReportSource;
  /** Checked: the finding is known. */
  revealed: boolean;
  /** Revealed by watching, without spending a check. */
  free: boolean;
  /** K-10: the week since which the deviation behind a free report has been watched. */
  watchedSince: number | null;
  decision: LeitstandAction | null;
}

export interface LeitstandState {
  step: 'woche' | 'bilanz' | 'fertig';
  week: number;
  cases: LeitstandCase[];
  reports: LeitstandReport[];
  checksLeft: number;
  /** Deviations whose risk happened when the last week closed, for the display. */
  occurred: string[];
  falseEscalations: number;
  /** Drawn at the start and kept, so that the same inputs give the same weeks (P-51). */
  targets: number[];
  weekSeeds: number[];
  fillers: string[];
  fillersUsed: number;
}

type Ctx = PhaseContext<LeitstandSpiel>;
type Delta = Partial<Record<GaugeKey, number>>;

function spielOf(ctx: Ctx): LeitstandSpiel {
  // A phase file without the block (older content) plays as a control room with nothing in it.
  const spiel = ctx.phase.spiel as Partial<LeitstandSpiel> | undefined;
  return { abweichungen: spiel?.abweichungen ?? [], fehlalarme: spiel?.fehlalarme ?? [] };
}

/** P-252: which deviations this run plays. Risks that are still open in the register come first. */
function drawCases(ctx: Ctx, register: Register, rng: Rng): LeitstandCase[] {
  const candidates = shuffle(
    spielOf(ctx).abweichungen.filter((d) => ctx.draw.echt.includes(d.risiko)),
    rng,
  );
  const isOpen = (riskId: string) => (findEntry(register, riskId)?.status ?? 'offen') === 'offen';
  const ordered = [
    ...candidates.filter((d) => isOpen(d.risiko)),
    ...candidates.filter((d) => !isOpen(d.risiko)),
  ];
  const picked = new Set<string>();
  // P-254: deviations the AI does not report, and one it does, as far as the pool has them.
  const silent = ordered.filter(isSilent).slice(0, B.silentDeviations);
  const reported = ordered.filter((d) => !isSilent(d)).slice(0, 1);
  for (const must of [...silent, ...reported]) {
    if (picked.size < B.deviations) picked.add(must.id);
  }
  for (const deviation of ordered) {
    if (picked.size >= B.deviations) break;
    picked.add(deviation.id);
  }
  const slots: number[] = [];
  for (let week = 1; week <= Math.min(B.lastStartWeek, B.weeks); week++) {
    for (let i = 0; i < B.maxStartsPerWeek; i++) slots.push(week);
  }
  const starts = shuffle(slots, rng);
  return ordered
    .filter((d) => picked.has(d.id))
    .map((d, i) => ({
      id: d.id,
      riskId: d.risiko,
      start: starts[i] ?? 1,
      outcome: 'offen' as const,
      endWeek: null,
      watched: false,
      watchedSince: null,
      silent: isSilent(d),
    }));
}

function stageOf(item: LeitstandCase, week: number): number {
  return week - item.start + 1;
}

/** The reports of a week: one per open deviation, filled up with false alarms (P-251). */
function openWeek(state: LeitstandState, week: number, ctx: Ctx): LeitstandState {
  const spiel = spielOf(ctx);
  const reports: LeitstandReport[] = [];
  for (const item of state.cases) {
    const stage = stageOf(item, week);
    if (item.outcome !== 'offen' || stage < 1) continue;
    const signal = spiel.abweichungen.find((d) => d.id === item.id)?.signale[stage - 1];
    if (!signal) throw new GameError(`Deviation ${item.id} has no report for stage ${stage}`);
    reports.push({
      id: `${item.id}#${stage}`,
      kind: 'abweichung',
      sourceId: item.id,
      stage,
      quelle: signal.quelle,
      revealed: item.watched,
      free: item.watched,
      watchedSince: item.watched ? item.watchedSince : null,
      decision: null,
    });
  }
  const wanted = Math.max(0, (state.targets[week - 1] ?? B.reportsPerWeek.min) - reports.length);
  const fillers = state.fillers.slice(state.fillersUsed, state.fillersUsed + wanted);
  for (const id of fillers) {
    const alarm = spiel.fehlalarme.find((a) => a.id === id);
    if (!alarm) throw new GameError(`Unknown false alarm ${id}`);
    reports.push({
      id,
      kind: 'fehlalarm',
      sourceId: id,
      stage: 0,
      quelle: alarm.quelle,
      revealed: false,
      free: false,
      watchedSince: null,
      decision: null,
    });
  }
  return {
    ...state,
    step: 'woche',
    week,
    // A watch lasts for one report: it has to be renewed to keep following a deviation.
    cases: state.cases.map((c) => ({ ...c, watched: false, watchedSince: null })),
    reports: shuffle(reports, createRng(state.weekSeeds[week - 1] ?? 0)),
    checksLeft: B.checksPerWeek,
    fillersUsed: state.fillersUsed + fillers.length,
  };
}

/** The damage of a risk in points, scaled; never positive. */
function damage(ctx: Ctx, riskId: string, share: number): Delta {
  const risk = realRisk(ctx.project, riskId);
  if (!risk) throw new GameError(`Risk ${riskId} is not a real risk of ${ctx.project.id}`);
  const delta: Delta = {};
  for (const key of GAUGE_KEYS) {
    const points = Math.round(effectValue(risk.schaden[key], BALANCE.effectPoints) * share);
    if (points !== 0) delta[key] = points;
  }
  return delta;
}

function sum(a: Delta, b: Delta): Delta {
  const result: Delta = { ...a };
  for (const key of GAUGE_KEYS) {
    const points = b[key];
    if (points !== undefined) result[key] = (result[key] ?? 0) + points;
  }
  return result;
}

/** P-258: a risk that shows up here and is not in the register yet is entered as found late. */
function withEntry(register: Register, riskId: string, phaseNr: number): Register {
  if (findEntry(register, riskId)) return register;
  return addEntry(register, { riskId, origin: 'ueberwachung', phase: phaseNr });
}

/** P-257: a measure from phase 3 softens the blow, unless the measure was to accept the risk. */
export function isMitigated(register: Register, riskId: string): boolean {
  const measure = findEntry(register, riskId)?.massnahme ?? null;
  return measure !== null && measure !== 'akzeptieren';
}

/**
 * P-260: how well a decision fits what the check found. Shown as feedback; the points come
 * from how the deviation ends (P-259).
 */
export function judgeDecision(stage: number, action: LeitstandAction): Rating {
  if (stage === 0) {
    if (action === 'nichts') return 'gut';
    return action === 'beobachten' ? 'vertretbar' : 'riskant';
  }
  if (stage === 1) return action === 'beobachten' ? 'gut' : 'vertretbar';
  if (action === 'eskalieren') return 'gut';
  return stage === 2 && action === 'beobachten' ? 'vertretbar' : 'riskant';
}

const ESCALATED: Record<number, CaseOutcome> = { 1: 'verfrueht', 2: 'rechtzeitig', 3: 'spaet' };

/** K-08: what a checked report turned out to be, in the terms of the decision rule. */
export type FindingLabel = 'fehlalarm' | 'unter' | 'ueber' | 'akut';

/**
 * K-08: the label of a report once it is checked; null before. A false alarm, an early sign
 * below the threshold, the threshold crossed, or crossed and acute in the last stage.
 */
export function findingLabel(report: LeitstandReport): FindingLabel | null {
  if (!report.revealed) return null;
  if (report.kind === 'fehlalarm' || report.stage <= 0) return 'fehlalarm';
  if (report.stage === 1) return 'unter';
  return report.stage === 2 ? 'ueber' : 'akut';
}

/**
 * P-256, K-09: what escalating this report costs. A false alarm and an early or timely
 * escalation have fixed costs; a late one costs a share of the damage of the risk.
 */
export function escalationCost(state: LeitstandState, report: LeitstandReport, ctx: Ctx): Delta {
  const item = state.cases.find((c) => c.id === report.sourceId);
  if (!item) return { ...B.escalation.falseAlarm };
  const outcome = ESCALATED[report.stage] ?? 'spaet';
  if (outcome === 'verfrueht') return { ...B.escalation.early };
  if (outcome === 'rechtzeitig') return { ...B.escalation.timely };
  return damage(ctx, item.riskId, B.lateDamageShare);
}

function isAction(value: unknown): value is LeitstandAction {
  return (LEITSTAND_ACTIONS as readonly unknown[]).includes(value);
}

function reportOf(state: LeitstandState, input: PhaseInput): LeitstandReport {
  if (state.step !== 'woche') {
    throw new GameError(`Cannot «${input.type}» once the weeks are over`);
  }
  const report = state.reports.find((r) => r.id === input.reportId);
  if (!report) {
    throw new GameError(`No report ${String(input.reportId)} in week ${state.week}`);
  }
  return report;
}

function replaceReport(state: LeitstandState, report: LeitstandReport): LeitstandReport[] {
  return state.reports.map((r) => (r.id === report.id ? report : r));
}

function check(
  state: LeitstandState,
  input: PhaseInput,
  ctx: Ctx,
  register: Register,
): GameStep<LeitstandState> {
  const report = reportOf(state, input);
  if (report.revealed) throw new GameError(`Report ${report.id} is already checked`);
  if (state.checksLeft <= 0) throw new GameError(`No checks left in week ${state.week}`);
  const item = state.cases.find((c) => c.id === report.sourceId);
  const real = report.kind === 'abweichung' && item !== undefined;
  return {
    state: {
      ...state,
      reports: replaceReport(state, { ...report, revealed: true }),
      checksLeft: state.checksLeft - 1,
    },
    register: real ? withEntry(register, item.riskId, ctx.phase.nummer) : register,
    events: [
      {
        event: 'phase.leitstand.check',
        data: { week: state.week, reportId: report.id, stage: report.stage },
      },
    ],
  };
}

function decide(
  state: LeitstandState,
  input: PhaseInput,
  ctx: Ctx,
  register: Register,
): GameStep<LeitstandState> {
  const report = reportOf(state, input);
  if (!report.revealed) throw new GameError(`Report ${report.id} must be checked first`);
  if (report.decision) throw new GameError(`Report ${report.id} is already decided`);
  const action = input.action;
  if (!isAction(action)) throw new GameError(`Unknown decision «${String(action)}»`);

  let next: LeitstandState = {
    ...state,
    reports: replaceReport(state, { ...report, decision: action }),
  };
  let nextRegister = register;
  let delta: Delta = {};
  const item = state.cases.find((c) => c.id === report.sourceId);
  const change = (patch: Partial<LeitstandCase>) =>
    next.cases.map((c) => (c.id === report.sourceId ? { ...c, ...patch } : c));

  if (action === 'beobachten') {
    delta = { ...B.watchCost };
    // K-10: a watch that is renewed keeps the week it began in.
    const watchedSince = report.watchedSince ?? state.week;
    if (item) next = { ...next, cases: change({ watched: true, watchedSince }) };
  } else if (action === 'eskalieren') {
    delta = escalationCost(state, report, ctx);
    if (!item) {
      next = { ...next, falseEscalations: next.falseEscalations + 1 };
    } else {
      const outcome = ESCALATED[report.stage] ?? 'spaet';
      next = {
        ...next,
        cases: change({ outcome, endWeek: state.week, watched: false, watchedSince: null }),
      };
      // Escalated late, part of the damage is done: the risk counts as happened.
      nextRegister = setStatus(
        withEntry(register, item.riskId, ctx.phase.nummer),
        item.riskId,
        outcome === 'spaet' ? 'eingetreten' : 'erledigt',
      );
    }
  }
  return {
    state: next,
    register: nextRegister,
    delta,
    events: [
      {
        event: 'phase.leitstand.decide',
        data: { week: state.week, reportId: report.id, stage: report.stage, action },
      },
    ],
  };
}

function endWeek(state: LeitstandState, ctx: Ctx, register: Register): GameStep<LeitstandState> {
  if (state.step !== 'woche') throw new GameError('There is no week to close');
  const pending = state.reports.find((r) => r.revealed && !r.decision);
  if (pending) throw new GameError(`Report ${pending.id} is checked but not decided`);
  const last = state.week >= B.weeks;
  let nextRegister = register;
  let delta: Delta = {};
  const occurred: string[] = [];
  const cases = state.cases.map((item) => {
    const stage = stageOf(item, state.week);
    // P-257: what was left alone through its acute week happens; at the end, all that is open.
    const happens = item.outcome === 'offen' && stage >= 1 && (stage >= B.stages || last);
    if (!happens) return item;
    const share = isMitigated(nextRegister, item.riskId) ? B.mitigatedDamageShare : 1;
    delta = sum(delta, damage(ctx, item.riskId, share));
    nextRegister = setStatus(
      withEntry(nextRegister, item.riskId, ctx.phase.nummer),
      item.riskId,
      'eingetreten',
    );
    occurred.push(item.id);
    return {
      ...item,
      outcome: 'eingetreten' as const,
      endWeek: state.week,
      watched: false,
      watchedSince: null,
    };
  });
  const events: FlowEvent[] = [
    {
      event: 'phase.leitstand.week',
      data: { week: state.week, occurred: occurred.length, checksLeft: state.checksLeft },
    },
  ];
  const closed: LeitstandState = { ...state, cases, occurred };
  const next = last
    ? { ...closed, step: 'bilanz' as const, reports: [], checksLeft: 0 }
    : openWeek(closed, state.week + 1, ctx);
  return { state: next, register: nextRegister, delta, events };
}

/** P-259: the points the deviations have earned so far. */
export function leitstandPoints(state: LeitstandState): number {
  return state.cases.reduce((total, item) => total + B.points[item.outcome], 0);
}

/** What a careful player decides once the finding is known. */
function rightAction(stage: number): LeitstandAction {
  if (stage === 0) return 'nichts';
  return stage === 1 ? 'beobachten' : 'eskalieren';
}

/** Hesitant: does not dismiss anything outright and acts one stage late. */
function lateAction(stage: number): LeitstandAction {
  if (stage === 0 || stage === 2) return 'beobachten';
  return stage === 1 ? 'nichts' : 'eskalieren';
}

/**
 * P-265: for how many weeks something has been showing where this report points. A deviation
 * grows week by week; a false alarm is new every time.
 */
export function weeksShowing(report: LeitstandReport): number {
  return report.kind === 'abweichung' ? Math.max(1, report.stage) : 1;
}

const SIGN_LOOKS: Record<ReportSource, SiteSign['look']> = {
  team: 'riss',
  kennzahl: 'lampe',
  ai: 'sirene',
};

/** P-266: what a report looks like once somebody has been there. */
function signState(report: LeitstandReport): SiteSign['state'] {
  if (!report.revealed) return 'open';
  if (report.kind === 'fehlalarm') return 'cleared';
  if (report.decision === 'eskalieren') return 'fixed';
  return report.decision === 'beobachten' ? 'watched' : 'found';
}

/**
 * P-266: the control room on the building. A deviation keeps its place through all its
 * weeks; false alarms take the places left, never the one a false alarm had the week before.
 * The seed shuffles the places, so where a sign shows says nothing about what it is.
 */
function site(state: LeitstandState): PhaseSite {
  const order = shuffle(
    Array.from({ length: B.signSlots }, (_, i) => i),
    createRng(state.weekSeeds[0] ?? 0),
  );
  const slotOf = (index: number) => order[index % order.length] ?? 0;
  const free = Math.max(1, B.signSlots - state.cases.length);
  const caseSlot = (id: string) => slotOf(state.cases.findIndex((c) => c.id === id));
  const signs: SiteSign[] = [];
  // What gave way stays in view: after the last week all of it, before that the latest.
  for (const item of state.cases) {
    const closing = state.step !== 'woche';
    const broken = closing ? item.outcome === 'eingetreten' : state.occurred.includes(item.id);
    const fixed = closing && ['verfrueht', 'rechtzeitig', 'spaet'].includes(item.outcome);
    if (!broken && !fixed) continue;
    signs.push({
      id: `case:${item.id}`,
      slot: caseSlot(item.id),
      look: 'riss',
      size: B.stages,
      state: broken ? 'broken' : 'fixed',
      selected: false,
      pickable: false,
    });
  }
  const pending = state.reports.find((r) => r.revealed && !r.decision);
  for (const report of state.reports) {
    const filler = state.fillers.indexOf(report.sourceId);
    signs.push({
      id: `sign:${report.id}`,
      slot:
        report.kind === 'abweichung'
          ? caseSlot(report.sourceId)
          : slotOf(state.cases.length + (Math.max(0, filler) % free)),
      look: SIGN_LOOKS[report.quelle],
      size: weeksShowing(report),
      state: signState(report),
      selected: report.id === pending?.id,
      pickable: true,
    });
  }
  return { signs };
}

export const leitstandGame = definePhaseGame<LeitstandState, LeitstandSpiel>({
  id: 'leitstand',

  start(ctx, register) {
    const rng = createRng(ctx.seed);
    const cases = drawCases(ctx, register, rng);
    const { min, max } = B.reportsPerWeek;
    const targets = Array.from(
      { length: B.weeks },
      () => min + Math.floor(rng() * (max - min + 1)),
    );
    const fillers = shuffle(
      spielOf(ctx).fehlalarme.map((a) => a.id),
      rng,
    );
    const weekSeeds = Array.from({ length: B.weeks }, () => Math.floor(rng() * UINT32));
    const blank: LeitstandState = {
      step: 'woche',
      week: 1,
      cases,
      reports: [],
      checksLeft: B.checksPerWeek,
      occurred: [],
      falseEscalations: 0,
      targets,
      weekSeeds,
      fillers,
      fillersUsed: 0,
    };
    return openWeek(blank, 1, ctx);
  },

  apply(state, input, ctx, register) {
    switch (input.type) {
      case 'check':
        return check(state, input, ctx, register);
      case 'decide':
        return decide(state, input, ctx, register);
      case 'endWeek':
        return endWeek(state, ctx, register);
      case 'close': {
        if (state.step !== 'bilanz') {
          throw new GameError('The control room can only be closed after the last week');
        }
        return {
          state: { ...state, step: 'fertig' },
          register,
          events: [
            {
              event: 'phase.leitstand.close',
              data: { points: leitstandPoints(state), falseEscalations: state.falseEscalations },
            },
          ],
        };
      }
      default:
        throw new GameError(`The control room does not know the input «${input.type}»`);
    }
  },

  isDone: (state) => state.step === 'fertig',

  site,

  // P-259: the maximum is fixed by the deviations drawn at the start, not by how it is played.
  score: (state) => ({
    points: leitstandPoints(state),
    max: state.cases.length * B.points.rechtzeitig,
  }),

  autoplay(state, _ctx, _register, style, rng) {
    if (state.step !== 'woche') return { type: 'close' };
    const undecided = state.reports.find((r) => r.revealed && !r.decision);
    const unchecked = state.reports.filter((r) => !r.revealed);
    const canCheck = state.checksLeft > 0 && unchecked.length > 0;
    const decideWith = (report: LeitstandReport, action: LeitstandAction): PhaseInput => ({
      type: 'decide',
      reportId: report.id,
      action,
    });
    const checkOf = (report: LeitstandReport): PhaseInput => ({
      type: 'check',
      reportId: report.id,
    });

    if (style === 'zufall') {
      if (undecided) {
        const action = LEITSTAND_ACTIONS[Math.floor(rng() * LEITSTAND_ACTIONS.length)];
        return decideWith(undecided, action ?? 'nichts');
      }
      if (canCheck && rng() < 0.8) {
        const pick = unchecked[Math.floor(rng() * unchecked.length)];
        if (pick) return checkOf(pick);
      }
      return { type: 'endWeek' };
    }
    if (style === 'riskant') {
      // Trusts the AI blindly: escalates what it warns of and looks at nothing else.
      if (undecided) return decideWith(undecided, 'eskalieren');
      const warning = unchecked.find((r) => r.quelle === 'ai');
      return canCheck && warning ? checkOf(warning) : { type: 'endWeek' };
    }
    if (style === 'vertretbar') {
      if (undecided) return decideWith(undecided, lateAction(undecided.stage));
      const [first] = unchecked;
      return canCheck && first ? checkOf(first) : { type: 'endWeek' };
    }
    // Careful: looks where it burns most and reacts to what the check shows.
    if (undecided) return decideWith(undecided, rightAction(undecided.stage));
    const [urgent] = [...unchecked].sort((a, b) => b.stage - a.stage);
    return canCheck && urgent && urgent.stage > 0 ? checkOf(urgent) : { type: 'endWeek' };
  },
});
