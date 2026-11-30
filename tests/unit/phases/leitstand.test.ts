import { describe, expect, it } from 'vitest';
import type { LeitstandSpiel } from '../../../src/content/phases/leitstand.ts';
import {
  isSilent,
  LEITSTAND_LIMITS,
  leitstandContent,
} from '../../../src/content/phases/leitstand.ts';
import type { PhaseContent } from '../../../src/content/project-schema.ts';
import { loadProject } from '../../../src/content/project-load.ts';
import { validateProject } from '../../../src/content/project-validate.ts';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import type { Gauges } from '../../../src/core/gauges.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type {
  LeitstandAction,
  LeitstandReport,
  LeitstandState,
} from '../../../src/core/phases/leitstand.ts';
import {
  escalationCost,
  findingLabel,
  isMitigated,
  judgeDecision,
  LEITSTAND_ACTIONS,
  leitstandGame,
  leitstandPoints,
  weeksShowing,
} from '../../../src/core/phases/leitstand.ts';
import type { PhaseContext, PhaseGame, PhaseInput } from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import type { Register } from '../../../src/core/project/register.ts';
import {
  drawRisks,
  emptyRegister,
  findEntry,
  setMeasure,
  setStatus,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { simulateProject } from '../../../src/core/project/simulate.ts';
import { createRng } from '../../../src/core/rng.ts';
import { RULES } from '../fixtures.ts';
import {
  makeContent,
  makeFiles,
  makePhase,
  makeProject,
  PLACEHOLDERS,
} from '../project/fixtures.ts';
import { makeLeitstandSpiel } from './leitstand.fixture.ts';

const B = BALANCE.project.phases.leitstand;
const GAUGES: Gauges = { budget: 80, zeit: 80, stabilitaet: 80 };
type Delta = Partial<Record<keyof Gauges, number>>;

/** The game with its own types; the registry hands it out without them. */
const game = leitstandGame as unknown as PhaseGame<LeitstandState, LeitstandSpiel>;

function makeCtx(
  seed = 7,
  spiel: LeitstandSpiel = makeLeitstandSpiel(),
): PhaseContext<LeitstandSpiel> {
  const project = makeProject();
  const phase = { ...makePhase(4), spiel } as PhaseContent<LeitstandSpiel>;
  return { project, phase, draw: drawRisks(project, 99), seed };
}

interface Table {
  ctx: PhaseContext<LeitstandSpiel>;
  state: LeitstandState;
  register: Register;
  /** The sum of all changes to the gauges so far. */
  total: Required<Delta>;
  events: string[];
}

function begin(seed = 7, register?: Register, spiel?: LeitstandSpiel): Table {
  const ctx = makeCtx(seed, spiel);
  const reg = register ?? standardRegister(ctx.project, ctx.draw, 3);
  return {
    ctx,
    state: game.start(ctx, reg, GAUGES),
    register: reg,
    total: { budget: 0, zeit: 0, stabilitaet: 0 },
    events: [],
  };
}

function send(table: Table, input: PhaseInput): Table {
  const step = game.apply(table.state, input, table.ctx, table.register, GAUGES);
  const total = { ...table.total };
  for (const key of ['budget', 'zeit', 'stabilitaet'] as const) {
    total[key] += step.delta?.[key] ?? 0;
  }
  return {
    ...table,
    state: step.state,
    register: step.register,
    total,
    events: [...table.events, ...(step.events ?? []).map((e) => e.event)],
  };
}

const check = (t: Table, r: LeitstandReport) => send(t, { type: 'check', reportId: r.id });
const decide = (t: Table, r: LeitstandReport, action: LeitstandAction) =>
  send(t, { type: 'decide', reportId: r.id, action });
const endWeek = (t: Table) => send(t, { type: 'endWeek' });

/** Closes weeks without doing anything until the given one is open. */
function toWeek(table: Table, week: number): Table {
  let t = table;
  while (t.state.step === 'woche' && t.state.week < week) t = endWeek(t);
  return t;
}

function reportAt(t: Table, stage: number): LeitstandReport {
  const report = t.state.reports.find((r) => r.stage === stage && !r.revealed);
  if (!report) throw new Error(`no unchecked report of stage ${stage} in week ${t.state.week}`);
  return report;
}

/** The first week in which a report of this stage shows, played idly up to there. */
function toStage(table: Table, stage: number): { t: Table; report: LeitstandReport } {
  let t = table;
  for (;;) {
    const report = t.state.reports.find((r) => r.stage === stage);
    if (report) return { t, report };
    if (t.state.step !== 'woche') throw new Error(`no report of stage ${stage} in this run`);
    t = endWeek(t);
  }
}

function playOut(table: Table, style: (typeof PLAY_STYLES)[number], seed = 1): Table {
  let t = table;
  const rng = createRng(seed);
  for (let i = 0; !game.isDone(t.state); i++) {
    if (i > 500) throw new Error('game does not end');
    t = send(t, game.autoplay(t.state, t.ctx, t.register, style, rng));
  }
  return t;
}

const damageOf = (riskId: string) => {
  const risk = makeProject().risiken.find((r) => r.id === riskId);
  if (risk?.art !== 'echt') throw new Error('not a real risk');
  const p = BALANCE.effectPoints;
  const value = (level: string) => (level === '0' ? 0 : -p[level.slice(1) as keyof typeof p]);
  return {
    budget: value(risk.schaden.budget),
    zeit: value(risk.schaden.zeit),
    stabilitaet: value(risk.schaden.stabilitaet),
  };
};

describe('control room: start (P-251, P-252, P-254)', () => {
  it('draws four deviations on risks of the run, at most two starting per week', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { state, ctx } = begin(seed);
      expect(state.cases).toHaveLength(B.deviations);
      expect(new Set(state.cases.map((c) => c.riskId)).size).toBe(B.deviations);
      for (const item of state.cases) {
        expect(ctx.draw.echt).toContain(item.riskId);
        expect(item.start).toBeGreaterThanOrEqual(1);
        expect(item.start).toBeLessThanOrEqual(B.lastStartWeek);
        expect(state.cases.filter((c) => c.start === item.start).length).toBeLessThanOrEqual(
          B.maxStartsPerWeek,
        );
      }
    }
  });

  it('always holds two deviations the AI does not report, and one it does', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { state } = begin(seed);
      expect(state.cases.filter((c) => c.silent).length).toBeGreaterThanOrEqual(B.silentDeviations);
      expect(state.cases.some((c) => !c.silent)).toBe(true);
    }
  });

  it('shows three to four reports in the first week and two checks', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = begin(seed);
      expect(state.week).toBe(1);
      expect(state.checksLeft).toBe(B.checksPerWeek);
      expect(state.reports.length).toBeGreaterThanOrEqual(B.reportsPerWeek.min);
      expect(state.reports.length).toBeLessThanOrEqual(B.reportsPerWeek.max);
      expect(state.reports.every((r) => !r.revealed && r.decision === null)).toBe(true);
    }
  });

  it('prefers risks that are still open in the register', () => {
    const base = begin(3);
    let register = base.register;
    const closed = base.ctx.draw.echt.slice(0, 4);
    for (const riskId of closed) register = setStatus(register, riskId, 'eingetreten');
    const { state } = begin(3, register);
    const withDeviation = makeLeitstandSpiel().abweichungen.map((d) => d.risiko);
    const openCandidates = base.ctx.draw.echt.filter(
      (id) => !closed.includes(id) && withDeviation.includes(id),
    );
    // Closed risks only fill up what the open ones cannot.
    const fromClosed = state.cases.filter((c) => closed.includes(c.riskId)).length;
    expect(fromClosed).toBe(Math.max(0, B.deviations - openCandidates.length));
  });

  it('plays with fewer deviations if the pool has no more, and with none at all', () => {
    const spiel = makeLeitstandSpiel();
    const thin = begin(5, undefined, { ...spiel, abweichungen: spiel.abweichungen.slice(0, 1) });
    expect(thin.state.cases.length).toBeLessThanOrEqual(1);
    const none = begin(5, undefined, { abweichungen: [], fehlalarme: spiel.fehlalarme });
    expect(none.state.cases).toEqual([]);
    expect(game.score(none.state, none.ctx)).toEqual({ points: 0, max: 0 });
    expect(game.isDone(playOut(none, 'sorgfaeltig').state)).toBe(true);
  });

  it('starts on a phase file without the block', () => {
    const ctx = makeCtx(1);
    const bare = { ...ctx, phase: { ...ctx.phase, spiel: {} as LeitstandSpiel } };
    const state = game.start(bare, emptyRegister(), GAUGES);
    expect(state.cases).toEqual([]);
    expect(state.reports).toEqual([]);
  });

  it('gives the same state for the same seed and another for another (Q-06)', () => {
    expect(begin(11).state).toEqual(begin(11).state);
    expect(begin(11).state).not.toEqual(begin(12).state);
  });
});

describe('control room: checking (P-251, P-258)', () => {
  it('reveals a report and spends a check', () => {
    const t0 = begin();
    const [first] = t0.state.reports;
    const t1 = check(t0, first as LeitstandReport);
    expect(t1.state.reports[0]).toMatchObject({ revealed: true, free: false, decision: null });
    expect(t1.state.checksLeft).toBe(B.checksPerWeek - 1);
    expect(t1.total).toEqual({ budget: 0, zeit: 0, stabilitaet: 0 });
    expect(t1.events).toEqual(['phase.leitstand.check']);
  });

  it('allows only two checks per week', () => {
    let t = begin();
    const [a, b, c] = t.state.reports as [LeitstandReport, LeitstandReport, LeitstandReport];
    t = check(t, a);
    t = decide(t, a, 'nichts');
    t = check(t, b);
    expect(() => check(t, c)).toThrow(GameError);
    expect(() => check(t, c)).toThrow(/No checks left/);
  });

  it('rejects a report that is unknown or already checked', () => {
    const t0 = begin();
    expect(() => send(t0, { type: 'check', reportId: 'P4-X99' })).toThrow(/No report/);
    expect(() => send(t0, { type: 'check' })).toThrow(/No report/);
    const [first] = t0.state.reports as [LeitstandReport];
    expect(() => check(check(t0, first), first)).toThrow(/already checked/);
  });

  it('enters a risk that is not in the register as found by monitoring', () => {
    const { t, report } = toStage(begin(7, emptyRegister()), 1);
    const riskId = t.state.cases.find((c) => c.id === report.sourceId)?.riskId ?? '';
    const after = check(t, report);
    expect(findEntry(after.register, riskId)).toMatchObject({
      origin: 'ueberwachung',
      phase: 4,
      status: 'offen',
    });
  });

  it('leaves the register alone for a known risk and for a false alarm', () => {
    const { t, report } = toStage(begin(), 1);
    expect(check(t, report).register).toBe(t.register);
    const empty = begin(7, emptyRegister());
    const alarm = empty.state.reports.find((r) => r.kind === 'fehlalarm') as LeitstandReport;
    expect(check(empty, alarm).register.entries).toEqual([]);
  });
});

describe('control room: deciding (P-255, P-256)', () => {
  it('needs a checked report, a known decision, and takes each report once', () => {
    const t0 = begin();
    const [first] = t0.state.reports as [LeitstandReport];
    expect(() => decide(t0, first, 'nichts')).toThrow(/must be checked first/);
    const t1 = check(t0, first);
    expect(() => send(t1, { type: 'decide', reportId: first.id, action: 'feiern' })).toThrow(
      /Unknown decision/,
    );
    expect(() => send(t1, { type: 'decide', reportId: first.id })).toThrow(/Unknown decision/);
    const t2 = decide(t1, first, 'nichts');
    expect(() => decide(t2, first, 'eskalieren')).toThrow(/already decided/);
  });

  it('costs nothing to do nothing', () => {
    const { t, report } = toStage(begin(), 2);
    const after = decide(check(t, report), report, 'nichts');
    expect(after.total).toEqual(t.total);
    expect(after.state.cases).toEqual(t.state.cases);
  });

  it('charges time for watching and shows the next report of that deviation for free', () => {
    const { t, report } = toStage(begin(), 1);
    const watched = decide(check(t, report), report, 'beobachten');
    expect(watched.total.zeit - t.total.zeit).toBe(B.watchCost.zeit);
    const next = endWeek(
      watched.state.reports.some((r) => r.revealed && !r.decision) ? watched : watched,
    );
    const follow = next.state.reports.find((r) => r.sourceId === report.sourceId);
    expect(follow).toMatchObject({ stage: 2, revealed: true, free: true, decision: null });
    expect(next.state.checksLeft).toBe(B.checksPerWeek);
    // The watch lasts for one report only.
    expect(next.state.cases.every((c) => !c.watched)).toBe(true);
  });

  it('charges time for watching a false alarm, and nothing follows', () => {
    const t0 = begin();
    const alarm = t0.state.reports.find((r) => r.kind === 'fehlalarm') as LeitstandReport;
    const t1 = decide(check(t0, alarm), alarm, 'beobachten');
    expect(t1.total).toEqual({ budget: 0, zeit: B.watchCost.zeit, stabilitaet: 0 });
    expect(endWeek(t1).state.reports.some((r) => r.sourceId === alarm.id)).toBe(false);
  });

  it('makes escalating a false alarm cost time and budget, without points', () => {
    const t0 = begin();
    const alarm = t0.state.reports.find((r) => r.kind === 'fehlalarm') as LeitstandReport;
    const t1 = decide(check(t0, alarm), alarm, 'eskalieren');
    expect(t1.total).toEqual({ ...B.escalation.falseAlarm, stabilitaet: 0 });
    expect(t1.state.falseEscalations).toBe(1);
    expect(leitstandPoints(t1.state)).toBe(0);
    expect(t1.register).toBe(t0.register);
  });

  it.each([
    [1, 'verfrueht', 'erledigt'],
    [2, 'rechtzeitig', 'erledigt'],
    [3, 'spaet', 'eingetreten'],
  ] as const)('ends a deviation escalated at stage %i as «%s»', (stage, outcome, status) => {
    const { t, report } = toStage(begin(), stage);
    const item = t.state.cases.find((c) => c.id === report.sourceId);
    const riskId = item?.riskId ?? '';
    const before = t.total;
    const after = decide(check(t, report), report, 'eskalieren');
    expect(after.state.cases.find((c) => c.id === report.sourceId)).toMatchObject({
      outcome,
      endWeek: t.state.week,
    });
    expect(findEntry(after.register, riskId)?.status).toBe(status);
    const paid = {
      budget: after.total.budget - before.budget,
      zeit: after.total.zeit - before.zeit,
      stabilitaet: after.total.stabilitaet - before.stabilitaet,
    };
    const full = damageOf(riskId);
    const expected: Record<typeof outcome, Delta> = {
      verfrueht: B.escalation.early,
      rechtzeitig: B.escalation.timely,
      spaet: {
        budget: Math.round(full.budget * B.lateDamageShare),
        zeit: Math.round(full.zeit * B.lateDamageShare),
        stabilitaet: Math.round(full.stabilitaet * B.lateDamageShare),
      },
    };
    expect(paid).toEqual({ budget: 0, zeit: 0, stabilitaet: 0, ...expected[outcome] });
    // An escalated deviation sends no more reports.
    if (after.state.week < B.weeks) {
      expect(endWeek(after).state.reports.some((r) => r.sourceId === report.sourceId)).toBe(false);
    }
  });

  it('escalates early for less than the damage, and late for more than in time', () => {
    const cost = (d: Delta) => -((d.budget ?? 0) + (d.zeit ?? 0) + (d.stabilitaet ?? 0));
    for (const risk of makeProject().risiken) {
      if (risk.art !== 'echt') continue;
      const full = damageOf(risk.id);
      const late = cost(full) * B.lateDamageShare;
      expect(cost(B.escalation.timely)).toBeLessThanOrEqual(late);
      expect(late).toBeLessThan(cost(full) * B.mitigatedDamageShare);
    }
  });
});

describe('control room: the week closes (P-253, P-257)', () => {
  it('does not close while a checked report is undecided', () => {
    const t0 = begin();
    const [first] = t0.state.reports as [LeitstandReport];
    expect(() => endWeek(check(t0, first))).toThrow(/checked but not decided/);
  });

  it('lets a deviation grow by one stage per week', () => {
    const { t, report } = toStage(begin(), 1);
    const next = endWeek(t);
    expect(next.state.week).toBe(t.state.week + 1);
    expect(next.state.reports.find((r) => r.sourceId === report.sourceId)?.stage).toBe(2);
    expect(reportAt(next, 2)).toBeDefined();
  });

  it('lets the risk happen after its acute week, with the full damage', () => {
    const { t, report } = toStage(begin(), 3);
    const riskId = t.state.cases.find((c) => c.id === report.sourceId)?.riskId ?? '';
    // In the last week everything that has begun happens, not only what is acute.
    const last = t.state.week === B.weeks;
    const acute = t.state.cases.filter((c) => {
      const stage = t.state.week - c.start + 1;
      return stage === 3 || (last && stage >= 1);
    });
    const after = endWeek(t);
    expect(after.state.occurred).toEqual(acute.map((c) => c.id));
    expect(after.state.cases.find((c) => c.id === report.sourceId)).toMatchObject({
      outcome: 'eingetreten',
      endWeek: t.state.week,
    });
    expect(findEntry(after.register, riskId)?.status).toBe('eingetreten');
    const expected = { budget: 0, zeit: 0, stabilitaet: 0 };
    for (const item of acute) {
      const share = isMitigated(t.register, item.riskId) ? B.mitigatedDamageShare : 1;
      const full = damageOf(item.riskId);
      expected.budget += Math.round(full.budget * share);
      expected.zeit += Math.round(full.zeit * share);
      expected.stabilitaet += Math.round(full.stabilitaet * share);
    }
    expect({
      budget: after.total.budget - t.total.budget,
      zeit: after.total.zeit - t.total.zeit,
      stabilitaet: after.total.stabilitaet - t.total.stabilitaet,
    }).toEqual(expected);
  });

  it('softens the damage if the register holds a measure, but not «akzeptieren»', () => {
    const t0 = begin(7, emptyRegister());
    const { t, report } = toStage(t0, 1);
    const riskId = t.state.cases.find((c) => c.id === report.sourceId)?.riskId ?? '';
    const known = check(t, report).register;
    expect(isMitigated(known, riskId)).toBe(false);
    expect(isMitigated(setMeasure(known, riskId, 'akzeptieren'), riskId)).toBe(false);
    expect(isMitigated(setMeasure(known, riskId, 'vermindern'), riskId)).toBe(true);
    expect(isMitigated(emptyRegister(), riskId)).toBe(false);
  });

  it('enters a risk that happens unnoticed as found by monitoring', () => {
    const { t, report } = toStage(begin(7, emptyRegister()), 3);
    const riskId = t.state.cases.find((c) => c.id === report.sourceId)?.riskId ?? '';
    expect(findEntry(endWeek(t).register, riskId)).toMatchObject({
      origin: 'ueberwachung',
      status: 'eingetreten',
    });
  });

  it('lets everything still open happen after the last week and shows the summary', () => {
    const end = toWeek(begin(), B.weeks);
    expect(end.state.week).toBe(B.weeks);
    const done = endWeek(end);
    expect(done.state.step).toBe('bilanz');
    expect(done.state.reports).toEqual([]);
    expect(done.state.cases.every((c) => c.outcome === 'eingetreten')).toBe(true);
    expect(game.isDone(done.state)).toBe(false);
    expect(() => endWeek(done)).toThrow(/no week to close/);
    expect(() => send(done, { type: 'check', reportId: 'x' })).toThrow(/weeks are over/);
    const closed = send(done, { type: 'close' });
    expect(game.isDone(closed.state)).toBe(true);
    expect(closed.events.at(-1)).toBe('phase.leitstand.close');
    expect(game.score(closed.state, closed.ctx)).toEqual({
      points: 0,
      max: B.deviations * B.points.rechtzeitig,
    });
  });

  it('cannot be closed before the last week, and knows no other input', () => {
    const t0 = begin();
    expect(() => send(t0, { type: 'close' })).toThrow(/only be closed after the last week/);
    expect(() => send(t0, { type: 'finish' })).toThrow(/does not know the input «finish»/);
  });

  it('never shows more than four reports, and three to four while enough false alarms remain', () => {
    for (let seed = 1; seed <= 30; seed++) {
      let t = begin(seed);
      while (t.state.step === 'woche') {
        expect(t.state.reports.length).toBeGreaterThanOrEqual(B.reportsPerWeek.min);
        expect(t.state.reports.length).toBeLessThanOrEqual(B.reportsPerWeek.max);
        expect(new Set(t.state.reports.map((r) => r.id)).size).toBe(t.state.reports.length);
        t = endWeek(t);
      }
    }
  });

  it('never shows a false alarm twice in a run', () => {
    const seen = new Set<string>();
    let t = begin(9);
    while (t.state.step === 'woche') {
      for (const r of t.state.reports.filter((x) => x.kind === 'fehlalarm')) {
        expect(seen.has(r.id)).toBe(false);
        seen.add(r.id);
      }
      t = endWeek(t);
    }
  });
});

describe('control room: judging and points (P-259, P-260)', () => {
  it('judges every decision by what the check found', () => {
    const table = LEITSTAND_ACTIONS.map((a) => [0, 1, 2, 3].map((s) => judgeDecision(s, a)));
    expect(table).toEqual([
      ['gut', 'vertretbar', 'riskant', 'riskant'],
      ['vertretbar', 'gut', 'vertretbar', 'riskant'],
      ['riskant', 'vertretbar', 'gut', 'gut'],
    ]);
  });

  it('gives full points to careful play, in every run', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const done = playOut(begin(seed), 'sorgfaeltig');
      expect(game.score(done.state, done.ctx)).toEqual({ points: 8, max: 8 });
      expect(done.state.falseEscalations).toBe(0);
      expect(done.state.cases.every((c) => c.outcome === 'rechtzeitig')).toBe(true);
      // Careful play is cheap: four escalations in time and at most four watches.
      expect(done.total.budget).toBe(B.deviations * B.escalation.timely.budget);
      expect(done.total.zeit).toBeGreaterThanOrEqual(
        B.deviations * (B.escalation.timely.zeit + B.watchCost.zeit),
      );
      expect(done.total.stabilitaet).toBe(0);
    }
  });

  it('keeps the maximum fixed however the game is played', () => {
    for (const style of PLAY_STYLES) {
      const done = playOut(begin(21), style, 5);
      expect(game.score(done.state, done.ctx).max).toBe(
        game.score(begin(21).state, begin(21).ctx).max,
      );
    }
  });

  it('leaves blind trust in the AI far below the acceptance', () => {
    let total = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const done = playOut(begin(seed), 'riskant');
      const { points, max } = game.score(done.state, done.ctx);
      expect(points / max).toBeLessThan(BALANCE.acceptance.minScoreRatio);
      // The deviation the AI never reports always happens to those who only read the AI.
      expect(
        done.state.cases.filter((c) => c.silent).every((c) => c.outcome === 'eingetreten'),
      ).toBe(true);
      total += done.state.falseEscalations;
    }
    expect(total).toBeGreaterThan(0);
  });

  it('ends for the hesitant and for the random player too', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const style of ['vertretbar', 'zufall'] as const) {
        const done = playOut(begin(seed), style, seed);
        const { points, max } = game.score(done.state, done.ctx);
        expect(points).toBeGreaterThanOrEqual(0);
        expect(points).toBeLessThanOrEqual(max);
      }
    }
  });

  it('replays to the same state from the same inputs (P-51)', () => {
    const inputs: PhaseInput[] = [];
    let t = begin(33);
    const rng = createRng(4);
    while (!game.isDone(t.state)) {
      const input = game.autoplay(t.state, t.ctx, t.register, 'zufall', rng);
      inputs.push(input);
      t = send(t, input);
    }
    let again = begin(33);
    for (const input of inputs) again = send(again, input);
    expect(again.state).toEqual(t.state);
    expect(again.register).toEqual(t.register);
    expect(again.total).toEqual(t.total);
  });

  it('logs ids and numbers only (L-06)', () => {
    let t = begin();
    const [first] = t.state.reports as [LeitstandReport];
    const step = game.apply(
      t.state,
      { type: 'check', reportId: first.id },
      t.ctx,
      t.register,
      GAUGES,
    );
    for (const event of step.events ?? []) {
      expect(event.event).toMatch(/^phase\.leitstand\./);
      for (const value of Object.values(event.data ?? {})) {
        expect(['string', 'number']).toContain(typeof value);
        if (typeof value === 'string') expect(value).toMatch(/^[\w#-]+$/);
      }
    }
    t = endWeek(decide(check(t, first), first, 'nichts'));
    expect(t.events).toEqual([
      'phase.leitstand.check',
      'phase.leitstand.decide',
      'phase.leitstand.week',
    ]);
  });
});

describe('control room in the whole project (P-65)', () => {
  const games = PLACEHOLDERS.map((g, i) => (i === 3 ? (PHASE_GAMES[3] as PhaseGame) : g));

  it('lets careful play pass phase 4 at the first attempt with all stars', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const report = simulateProject(makeContent(), games, 'sorgfaeltig', seed);
      expect(report).toMatchObject({ finished: true, retries: 0, collapses: 0, stars: 15 });
    }
  });

  it('does not let risky play through without repeating', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const report = simulateProject(makeContent(), games, 'riskant', seed);
      expect(report.finished && report.retries === 0).toBe(false);
    }
  });
});

describe('control room: content (P-262)', () => {
  type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const filesWith = (change: (spiel: Loose) => void): Record<string, unknown> => {
    const files = makeFiles() as Loose;
    change(files['phase-4.json'].spiel);
    return files;
  };
  const errorsOf = (change: (spiel: Loose) => void): string[] => {
    const result = validateProject(filesWith(change), RULES);
    return result.ok ? [] : result.errors;
  };

  it('accepts the valid block', () => {
    expect(validateProject(makeFiles(), RULES)).toMatchObject({ ok: true });
    expect(leitstandContent.id).toBe('leitstand');
  });

  it('matches the numbers of the balance', () => {
    expect(LEITSTAND_LIMITS.signalsPerDeviation).toBe(B.stages);
    expect(LEITSTAND_LIMITS.deviationsPerRun).toBe(B.deviations);
    expect(LEITSTAND_LIMITS.silentPerRun).toBe(B.silentDeviations);
    expect(LEITSTAND_LIMITS.minFalseAlarms).toBe(B.weeks * B.reportsPerWeek.max - B.deviations);
  });

  it.each([
    ['an empty block', (s: Loose) => delete s.abweichungen, 'spiel.abweichungen'],
    ['an unknown field', (s: Loose) => (s.extra = 1), 'spiel'],
    [
      'an unknown source',
      (s: Loose) => (s.fehlalarme[0].quelle = 'presse'),
      'spiel.fehlalarme[0].quelle',
    ],
    [
      'an empty report',
      (s: Loose) => (s.abweichungen[0].signale[0].meldung = ' '),
      'darf nicht leer sein',
    ],
    [
      'a finding that is too long',
      (s: Loose) => (s.fehlalarme[1].befund = 'x'.repeat(241)),
      'ist zu lang',
    ],
    ['a ß', (s: Loose) => (s.fehlalarme[1].meldung = 'Grüße'), 'ß'],
    [
      'a missing status',
      (s: Loose) => delete s.abweichungen[2].status,
      'spiel.abweichungen[2].status',
    ],
  ])('rejects %s', (_name, change, expected) => {
    expect(errorsOf(change).join('\n')).toContain(expected);
  });

  it.each([
    [
      'a deviation id off the pattern',
      (s: Loose) => (s.abweichungen[0].id = 'A1'),
      'phase-4.json, Feld «spiel.abweichungen[0] (A1).id»: passt nicht zum Muster P4-A<zweistellige Nummer>',
    ],
    [
      'a deviation on an unknown risk',
      (s: Loose) => (s.abweichungen[1].risiko = 'R-99'),
      '«R-99» ist kein Risiko des Projekts',
    ],
    [
      'a deviation on an apparent risk',
      (s: Loose) => (s.abweichungen[1].risiko = 'SR-01'),
      '«SR-01» ist ein Scheinrisiko; eine Abweichung braucht ein echtes Risiko',
    ],
    [
      'a deviation with two reports',
      (s: Loose) => s.abweichungen[3].signale.pop(),
      'braucht genau 3 Meldungen (Frühzeichen, Schwelle, akut), hat aber 2',
    ],
    [
      'a deviation id used twice',
      (s: Loose) => (s.abweichungen[1].id = s.abweichungen[0].id),
      'die ID «P4-A01» kommt mehrfach vor',
    ],
    [
      'two deviations on one risk',
      (s: Loose) => (s.abweichungen[1].risiko = 'R-01'),
      'das Risiko «R-01» hat mehr als eine Abweichung',
    ],
    [
      'too few deviations',
      (s: Loose) => (s.abweichungen = s.abweichungen.slice(0, 7)),
      'zu wenige Abweichungen: 7, nötig sind mindestens 8 (4 pro Durchgang + 4 Risiken, die ein Durchgang nicht zieht)',
    ],
    [
      'too few deviations the AI is silent about',
      (s: Loose) => (s.abweichungen[0].signale[0].quelle = 'ai'),
      'nur 5 Abweichung(en) ohne Meldung der AI, nötig sind mindestens 6, damit jeder Durchgang 2 hat',
    ],
    [
      'no deviation the AI reports',
      (s: Loose) =>
        s.abweichungen.forEach((d: Loose) => d.signale.forEach((x: Loose) => (x.quelle = 'team'))),
      'nur 0 Abweichung(en) mit einer Meldung der AI (Quelle «ai»), nötig sind mindestens 5',
    ],
    [
      'a false alarm id off the pattern',
      (s: Loose) => (s.fehlalarme[4].id = 'F-5'),
      'phase-4.json, Feld «spiel.fehlalarme[4] (F-5).id»: passt nicht zum Muster P4-F<zweistellige Nummer>',
    ],
    [
      'a false alarm id used twice',
      (s: Loose) => (s.fehlalarme[1].id = s.fehlalarme[0].id),
      'die ID «P4-F01» kommt mehrfach vor',
    ],
    [
      'too few false alarms',
      (s: Loose) => (s.fehlalarme = s.fehlalarme.slice(0, 19)),
      'zu wenige Fehlalarme: 19, nötig sind mindestens 20',
    ],
    [
      'too few false alarms of the AI',
      (s: Loose) =>
        s.fehlalarme.forEach((a: Loose, i: number) => {
          if (i > 3) a.quelle = 'team';
        }),
      'Fehlalarm(e) der AI, nötig sind mindestens 5',
    ],
  ])('rejects %s with a clear message', (_name, change, expected) => {
    expect(errorsOf(change).join('\n')).toContain(expected);
  });

  it('knows a deviation the AI is silent about', () => {
    const [silent, , , , , , reported] = makeLeitstandSpiel().abweichungen;
    expect(silent && isSilent(silent)).toBe(true);
    expect(reported && isSilent(reported)).toBe(false);
  });

  it('hides drafts in the published build and offers the phase only if a run can be filled (P-64)', () => {
    const select = leitstandContent.selectReleased;
    if (!select) throw new Error('selectReleased is missing');
    const spiel = makeLeitstandSpiel();
    const phase = { ...makePhase(4), spiel } as PhaseContent<LeitstandSpiel>;
    expect(select(spiel, phase)).toEqual({ spiel, available: true });

    const drafts: LeitstandSpiel = {
      abweichungen: spiel.abweichungen.map((d, i) => (i < 9 ? { ...d, status: 'entwurf' } : d)),
      fehlalarme: spiel.fehlalarme.map((a, i) => (i === 0 ? { ...a, status: 'entwurf' } : a)),
    };
    const few = select(drafts, phase);
    expect(few.spiel.abweichungen.map((d) => d.id)).toEqual(['P4-A10', 'P4-A11', 'P4-A12']);
    expect(few.spiel.fehlalarme).toHaveLength(21);
    expect(few.available).toBe(false);

    // Enough deviations, but only one the AI is silent about.
    const loud = { ...spiel, abweichungen: spiel.abweichungen.slice(5) };
    expect(select(loud, phase).available).toBe(false);
    const fewAlarms = { ...spiel, fehlalarme: spiel.fehlalarme.slice(0, 19) };
    expect(select(fewAlarms, phase).available).toBe(false);

    const files = makeFiles() as Loose;
    files['phase-4.json'].spiel.fehlalarme.forEach((a: Loose) => (a.status = 'entwurf'));
    expect(loadProject(files, RULES, false)).toMatchObject({ available: false, errors: [] });
    expect(loadProject(files, RULES, true)).toMatchObject({ available: true });
  });
});

describe('control room: the rule made visible (K-08 to K-10)', () => {
  it('labels a report only once it is checked, by what the check found (K-08)', () => {
    const t0 = begin();
    const alarm = t0.state.reports.find((r) => r.kind === 'fehlalarm') as LeitstandReport;
    expect(findingLabel(alarm)).toBeNull();
    const checked = check(t0, alarm).state.reports.find((r) => r.id === alarm.id);
    expect(findingLabel(checked as LeitstandReport)).toBe('fehlalarm');

    const labels = { 1: 'unter', 2: 'ueber', 3: 'akut' } as const;
    for (const stage of [1, 2, 3] as const) {
      const { t, report } = toStage(begin(), stage);
      expect(findingLabel(report)).toBeNull();
      const found = check(t, report).state.reports.find((r) => r.id === report.id);
      expect(findingLabel(found as LeitstandReport)).toBe(labels[stage]);
    }
  });

  it('names beforehand what an escalation will cost, for every finding (K-09)', () => {
    const t0 = begin();
    const alarm = t0.state.reports.find((r) => r.kind === 'fehlalarm') as LeitstandReport;
    const reports = [
      { t: t0, report: alarm },
      ...[1, 2, 3].map((stage) => toStage(begin(), stage)),
    ];
    for (const { t, report } of reports) {
      const checked = check(t, report);
      const cost = escalationCost(checked.state, report, checked.ctx);
      const after = decide(checked, report, 'eskalieren');
      for (const key of ['budget', 'zeit', 'stabilitaet'] as const) {
        expect(after.total[key] - checked.total[key]).toBe(cost[key] ?? 0);
      }
    }
    expect(escalationCost(t0.state, alarm, t0.ctx)).toEqual(B.escalation.falseAlarm);
  });

  it('remembers the week a watch began for as long as it is renewed (K-10)', () => {
    const { t, report } = toStage(begin(), 1);
    const week = t.state.week;
    expect(report.watchedSince).toBeNull();
    const second = endWeek(decide(check(t, report), report, 'beobachten'));
    const follow = second.state.reports.find((r) => r.sourceId === report.sourceId);
    expect(follow).toMatchObject({ free: true, stage: 2, watchedSince: week });

    // Renewed: the next report still names the week the watch began.
    const third = endWeek(decide(second, follow as LeitstandReport, 'beobachten'));
    const last = third.state.reports.find((r) => r.sourceId === report.sourceId);
    expect(last).toMatchObject({ free: true, stage: 3, watchedSince: week });
  });

  it('forgets the watch once it is not renewed, and never marks a false alarm (K-10)', () => {
    const { t, report } = toStage(begin(), 1);
    const second = endWeek(decide(check(t, report), report, 'beobachten'));
    const follow = second.state.reports.find((r) => r.sourceId === report.sourceId);
    const third = endWeek(decide(second, follow as LeitstandReport, 'nichts'));
    const last = third.state.reports.find((r) => r.sourceId === report.sourceId);
    expect(last).toMatchObject({ free: false, revealed: false, watchedSince: null });
    // A watch that starts anew counts from its own week.
    const again = endWeek(
      decide(check(third, last as LeitstandReport), last as LeitstandReport, 'beobachten'),
    );
    expect(again.state.cases.every((c) => c.watchedSince === null)).toBe(true);

    const t0 = begin();
    const alarm = t0.state.reports.find((r) => r.kind === 'fehlalarm') as LeitstandReport;
    const next = endWeek(decide(check(t0, alarm), alarm, 'beobachten'));
    expect(next.state.reports.every((r) => r.kind !== 'fehlalarm' || r.watchedSince === null)).toBe(
      true,
    );
  });
});

describe('control room on the building (P-80, P-265, P-266)', () => {
  const signsOf = (t: Table) => {
    const signs = game.site?.(t.state, t.ctx, t.register)?.signs;
    if (!signs) throw new Error('phase 4 has no signs');
    return signs;
  };
  const signOf = (t: Table, report: LeitstandReport) => {
    const sign = signsOf(t).find((s) => s.id === `sign:${report.id}`);
    if (!sign) throw new Error(`no sign for ${report.id}`);
    return sign;
  };

  it('shows every report of the week as an open sign with the look of its source', () => {
    const t = begin();
    const signs = signsOf(t);
    expect(signs).toHaveLength(t.state.reports.length);
    const looks = { team: 'riss', kennzahl: 'lampe', ai: 'sirene' };
    for (const report of t.state.reports) {
      expect(signOf(t, report)).toMatchObject({
        look: looks[report.quelle],
        state: 'open',
        size: 1,
        selected: false,
        pickable: true,
      });
    }
  });

  it('never puts two signs on one slot, in any week of several runs', () => {
    for (const seed of [1, 2, 3, 7, 11]) {
      let t = begin(seed);
      while (t.state.step === 'woche') {
        const slots = signsOf(t).map((s) => s.slot);
        expect(new Set(slots).size).toBe(slots.length);
        expect(slots.every((slot) => slot >= 0 && slot < B.signSlots)).toBe(true);
        t = endWeek(t);
      }
    }
  });

  it('keeps a deviation at its place and lets it grow, while a false alarm moves on', () => {
    const first = toStage(begin(), 1);
    const slot = signOf(first.t, first.report).slot;
    const alarms = first.t.state.reports.filter((r) => r.kind === 'fehlalarm');
    const alarmSlots = alarms.map((r) => signOf(first.t, r).slot);
    const next = endWeek(first.t);
    const again = next.state.reports.find((r) => r.sourceId === first.report.sourceId);
    if (!again) throw new Error('the deviation did not report again');
    expect(weeksShowing(again)).toBe(2);
    expect(signOf(next, again)).toMatchObject({ slot, size: 2, state: 'open' });
    for (const report of next.state.reports.filter((r) => r.kind === 'fehlalarm')) {
      expect(weeksShowing(report)).toBe(1);
      expect(alarmSlots).not.toContain(signOf(next, report).slot);
    }
  });

  it('shows what a check found and what was decided', () => {
    const { t, report } = toStage(begin(), 1);
    const checked = check(t, report);
    expect(signOf(checked, report)).toMatchObject({ state: 'found', selected: true });
    expect(signOf(decide(checked, report, 'beobachten'), report)).toMatchObject({
      state: 'watched',
      selected: false,
    });
    expect(signOf(decide(checked, report, 'eskalieren'), report).state).toBe('fixed');
    expect(signOf(decide(checked, report, 'nichts'), report).state).toBe('found');
    const alarm = t.state.reports.find((r) => r.kind === 'fehlalarm');
    if (alarm) expect(signOf(check(t, alarm), alarm).state).toBe('cleared');
  });

  it('leaves a hole where a risk happened, and closes with every deviation patched or broken', () => {
    let t = begin();
    while (t.state.step === 'woche' && t.state.occurred.length === 0) t = endWeek(t);
    const [gone] = t.state.occurred;
    expect(gone).toBeDefined();
    if (t.state.step === 'woche') {
      expect(signsOf(t).find((s) => s.id === `case:${gone}`)).toMatchObject({
        state: 'broken',
        pickable: false,
      });
    }
    const done = playOut(begin(), 'sorgfaeltig');
    const end = signsOf({ ...done, state: { ...done.state, step: 'bilanz' } });
    expect(end).toHaveLength(done.state.cases.length);
    for (const item of done.state.cases) {
      expect(end.find((s) => s.id === `case:${item.id}`)?.state).toBe(
        item.outcome === 'eingetreten' ? 'broken' : 'fixed',
      );
    }
  });
});
