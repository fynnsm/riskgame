import { describe, expect, it } from 'vitest';
import type { MassnahmenSpiel } from '../../../src/content/phases/massnahmen.ts';
import {
  massnahmenContent,
  MASSNAHMEN_LIMITS,
  measureCostOf,
} from '../../../src/content/phases/massnahmen.ts';
import type { PhaseContent } from '../../../src/content/project-schema.ts';
import { loadProject } from '../../../src/content/project-load.ts';
import { validateProject } from '../../../src/content/project-validate.ts';
import { STRATEGY_IDS } from '../../../src/content/schema.ts';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import type { Gauges } from '../../../src/core/gauges.ts';
import type { MassnahmenState } from '../../../src/core/phases/massnahmen.ts';
import {
  aiEstimate,
  launchProblem,
  massnahmenGame,
  planCost,
  planOf,
  planScore,
  plotOutcome,
  reviewPlan,
  strategyCost,
} from '../../../src/core/phases/massnahmen.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type { PhaseContext, PhaseGame, PhaseInput } from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import {
  beginPhase,
  phaseEnv,
  play,
  replayPhase,
  startProject,
} from '../../../src/core/project/project.ts';
import type { Register } from '../../../src/core/project/register.ts';
import {
  addEntry,
  drawRisks,
  emptyRegister,
  findEntry,
  rateEntry,
  setTopRisks,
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
import { makeMassnahmenSpiel } from './massnahmen.fixture.ts';

// Content files are untyped by nature; these tests break them in ways the types would forbid.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

const B = BALANCE.project.phases.massnahmen;
const SEED = 77;
const project = makeProject();
const phase = makePhase(3) as PhaseContent<MassnahmenSpiel>;
const draw = drawRisks(project, SEED);
const ctx: PhaseContext<MassnahmenSpiel> = { project, phase, draw, seed: SEED };
const FULL: Gauges = { budget: 90, zeit: 90, stabilitaet: 90 };

// The module is used through the untyped interface, as the flow uses it.
const game = massnahmenGame as PhaseGame<MassnahmenState, MassnahmenSpiel>;

interface Table {
  state: MassnahmenState;
  register: Register;
  gauges: Gauges;
}

function begin(register: Register, gauges: Gauges = FULL): Table {
  return { state: game.start(ctx, register, gauges), register, gauges };
}

function send(table: Table, input: PhaseInput): Table {
  const step = game.apply(table.state, input, ctx, table.register, table.gauges);
  const delta = step.delta ?? {};
  return {
    state: step.state,
    register: step.register,
    gauges: {
      budget: table.gauges.budget + (delta.budget ?? 0),
      zeit: table.gauges.zeit + (delta.zeit ?? 0),
      stabilitaet: table.gauges.stabilitaet + (delta.stabilitaet ?? 0),
    },
  };
}

/** A register with exactly these risks as the most important ones, in this order. */
function registerWith(top: readonly string[], others: readonly string[] = []): Register {
  let register = emptyRegister();
  for (const riskId of [...top, ...others]) {
    register = addEntry(register, { riskId, origin: 'erkundung', phase: 1 });
    register = rateEntry(register, riskId, {
      wahrscheinlichkeit: 'hoch',
      auswirkung: 'hoch',
      geprueft: true,
    });
  }
  return setTopRisks(register, top);
}

/** Plans every risk with the strategy the function names and stops at the overview. */
function planAll(table: Table, pick: (riskId: string) => string): Table {
  let current = table;
  while (current.state.stage === 'risiko') {
    const riskId = current.state.top[current.state.cursor] ?? '';
    current = send(current, { type: 'plan', riskId, strategie: pick(riskId) });
  }
  return current;
}

/** Runs the time-lapse with the strikes the test wants instead of the ones the seed drew. */
function lapse(table: Table, strikes: MassnahmenState['strikes']): Table {
  let current: Table = { ...table, state: { ...table.state, strikes } };
  while (current.state.stage === 'zeitraffer') current = send(current, { type: 'advance' });
  return current;
}

const recommended = (riskId: string) => {
  const risk = project.risiken.find((r) => r.id === riskId);
  return risk?.art === 'echt' ? risk.empfohleneStrategie : 'akzeptieren';
};

describe('the content of phase 3 (P-211)', () => {
  /** Validates the valid project after one change to the `spiel` block of phase 3. */
  function broken(mutate: (spiel: Loose, files: Loose) => void): string[] {
    const files = makeFiles() as Loose;
    mutate(files['phase-3.json'].spiel as Loose, files);
    const result = validateProject(files, RULES);
    return result.ok ? [] : result.errors;
  }

  it('accepts a block with one plan per risk', () => {
    const result = validateProject(makeFiles(), RULES);
    expect(result.ok ? [] : result.errors).toEqual([]);
    expect(massnahmenContent.id).toBe('massnahmen');
  });

  it.each<[string, (spiel: Loose, files: Loose) => void, string]>([
    ['a missing block', (s) => void delete s.plaene, 'phase-3.json, Feld «spiel.plaene»'],
    ['an unknown field', (s) => void (s.extra = 1), 'phase-3.json, Feld «spiel»'],
    [
      'a measure without text',
      (s) => void (s.plaene[0].massnahmen.vermeiden.text = ' '),
      'Feld «spiel.plaene[0].massnahmen.vermeiden.text»: darf nicht leer sein',
    ],
    [
      'a cost that is a gain',
      (s) => void (s.plaene[0].massnahmen.vermindern.kosten.budget = '+klein'),
      'Feld «spiel.plaene[0].massnahmen.vermindern.kosten.budget»',
    ],
    [
      'a cost on stability',
      (s) => void (s.plaene[0].massnahmen.vermindern.kosten.stabilitaet = '-klein'),
      'Feld «spiel.plaene[0].massnahmen.vermindern.kosten»',
    ],
    [
      'a cost for accepting',
      (s) => void (s.plaene[0].massnahmen.akzeptieren.kosten = { budget: '0', zeit: '0' }),
      'Feld «spiel.plaene[0].massnahmen.akzeptieren»',
    ],
    [
      'an unknown strategy of the AI',
      (s) => void (s.plaene[0].aiVorschlag.strategie = 'ignorieren'),
      'Feld «spiel.plaene[0].aiVorschlag.strategie»',
    ],
    [
      'an explanation that is too long',
      (s) => void (s.plaene[0].erklaerung = 'x'.repeat(301)),
      'Feld «spiel.plaene[0].erklaerung»: ist zu lang (301 Zeichen, erlaubt sind 300)',
    ],
    [
      'a plan without status',
      (s) => void delete s.plaene[0].status,
      'Feld «spiel.plaene[0].status»',
    ],
    [
      'a plan for an unknown risk',
      (s) => void (s.plaene[0].risiko = 'R-99'),
      'Feld «spiel.plaene[0] (R-99).risiko»: «R-99» ist kein Risiko dieses Projekts',
    ],
    [
      'two plans for one risk',
      (s) => void (s.plaene[1].risiko = 'R-01'),
      'Feld «spiel.plaene[1] (R-01).risiko»: für «R-01» gibt es mehr als einen Plan',
    ],
    [
      'a risk without a plan',
      (s) => void s.plaene.splice(14, 2),
      'Feld «spiel.plaene»: jedes Risiko des Projekts braucht einen Plan; es fehlen: SR-01, SR-02',
    ],
    [
      'an AI estimate for accepting that is not zero',
      (s) => void (s.plaene[1].aiVorschlag.kostenschaetzung.zeit = '-klein'),
      'Feld «spiel.plaene[1] (R-02).aiVorschlag.kostenschaetzung»: Akzeptieren kostet nichts',
    ],
    [
      'a draft plan for a released risk',
      (s) => void (s.plaene[3].status = 'entwurf'),
      'Feld «spiel.plaene[3] (R-04).status»: das Risiko «R-04» ist freigegeben, sein Plan aber noch ein Entwurf',
    ],
    [
      'an AI that is always right',
      (s, files) =>
        void s.plaene.slice(0, 14).forEach((plan: Loose, i: number) => {
          plan.aiVorschlag.strategie = files['projekt.json'].risiken[i].empfohleneStrategie;
          if (plan.aiVorschlag.strategie === 'akzeptieren') {
            plan.aiVorschlag.kostenschaetzung = { budget: '0', zeit: '0' };
          }
        }),
      `die AI muss bei mindestens ${MASSNAHMEN_LIMITS.minAiOff} echten Risiken eine andere als die empfohlene Strategie vorschlagen, tut es aber nur bei 0`,
    ],
    [
      'an AI that is never right',
      (s, files) =>
        void s.plaene.slice(0, 14).forEach((plan: Loose, i: number) => {
          const right = files['projekt.json'].risiken[i].empfohleneStrategie;
          plan.aiVorschlag.strategie = right === 'vermindern' ? 'vermeiden' : 'vermindern';
        }),
      `die AI muss bei mindestens ${MASSNAHMEN_LIMITS.minAiRight} echten Risiken die empfohlene Strategie vorschlagen, tut es aber nur bei 0`,
    ],
    [
      'an AI whose estimates are all exact',
      (s) =>
        void s.plaene.forEach((plan: Loose) => {
          const strategie = plan.aiVorschlag.strategie;
          plan.aiVorschlag.kostenschaetzung =
            strategie === 'akzeptieren'
              ? { budget: '0', zeit: '0' }
              : { ...plan.massnahmen[strategie].kosten };
        }),
      `die Kostenschätzung der AI muss bei mindestens ${MASSNAHMEN_LIMITS.minAiCostOff} Plänen von den tatsächlichen Kosten abweichen, tut es aber nur bei 0`,
    ],
  ])('rejects %s', (_name, mutate, message) => {
    const errors = broken(mutate);
    expect(errors.join('\n')).toContain(message);
  });

  it('does not count the AI rules while plans are missing', () => {
    const errors = broken((s) => void (s.plaene = []));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('es fehlen: R-01');
  });

  it('knows what a strategy of a plan costs; accepting is free', () => {
    const plan = makeMassnahmenSpiel().plaene[0];
    if (!plan) throw new Error('fixture without plans');
    expect(measureCostOf(plan, 'vermindern')).toEqual({ budget: '-klein', zeit: '-klein' });
    expect(measureCostOf(plan, 'akzeptieren')).toEqual({ budget: '0', zeit: '0' });
  });

  it('hides draft plans in the published build and keeps the project playable (P-64)', () => {
    const files = makeFiles() as Loose;
    // A risk and its plan are drafts; five more real risks than a run draws are left.
    files['projekt.json'].risiken[0].status = 'entwurf';
    files['phase-3.json'].spiel.plaene[0].status = 'entwurf';
    const published = loadProject(files, RULES, false);
    expect(published.errors).toEqual([]);
    expect(published.available).toBe(true);
    const spiel = published.content?.phases[2]?.spiel as MassnahmenSpiel;
    expect(spiel.plaene.map((p) => p.risiko)).not.toContain('R-01');
    expect(spiel.plaene).toHaveLength(18);
    const withDrafts = loadProject(files, RULES, true);
    expect((withDrafts.content?.phases[2]?.spiel as MassnahmenSpiel).plaene).toHaveLength(19);
  });
});

describe('the start of the game (P-201, P-202)', () => {
  it('plans for the risks marked as most important, by rank', () => {
    const register = standardRegister(project, draw, 2);
    const { state } = begin(register);
    // P-201: planning starts with the first risk; there is no step before it.
    expect(state).toMatchObject({ stage: 'risiko', cursor: 0, revising: false });
    expect(state.top).toHaveLength(BALANCE.project.topRisks);
    expect(state.top.every((id) => findEntry(register, id)?.top)).toBe(true);
    expect(state.available).toEqual({ budget: 90, zeit: 90 });
    expect(game.isDone(state)).toBe(false);
    expect(game.score(state, ctx)).toEqual({ points: 0, max: 10 });
  });

  it('has nothing to plan with an empty register and goes straight to the launch', () => {
    const table = begin(emptyRegister());
    expect(table.state.stage).toBe('uebersicht');
    expect(table.state.top).toEqual([]);
    expect(launchProblem(table.state, ctx)).toBeNull();
    const launched = send(table, { type: 'launch' });
    expect(launched.state.stage).toBe('zeitraffer');
    expect(launched.gauges).toEqual(FULL);
    expect(game.score(launched.state, ctx)).toEqual({ points: 0, max: 0 });
  });

  it('ignores entries that are in the register but not among the most important', () => {
    const { state } = begin(registerWith(['R-03', 'R-01'], ['R-02', 'SR-01']));
    expect(state.top).toEqual(['R-03', 'R-01']);
    expect(game.score(state, ctx).max).toBe(4);
  });

  it('fails at the start if the content has no plan for a risk', () => {
    const gap: PhaseContext<MassnahmenSpiel> = {
      ...ctx,
      phase: { ...phase, spiel: { plaene: phase.spiel.plaene.slice(1) } },
    };
    expect(() => game.start(gap, registerWith(['R-01']), FULL)).toThrow(GameError);
    expect(() => planOf(gap, 'R-01')).toThrow(/no plan for risk R-01/);
  });

  it('lets exactly four risks of the run happen, each in a section of its own (P-205)', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const run = { ...ctx, seed, draw: drawRisks(project, seed) };
      const { strikes } = game.start(run, emptyRegister(), FULL);
      expect(strikes).toHaveLength(B.occurrences);
      expect(new Set(strikes.map((s) => s.riskId)).size).toBe(B.occurrences);
      expect(new Set(strikes.map((s) => s.section)).size).toBe(B.occurrences);
      expect(strikes.every((s) => run.draw.echt.includes(s.riskId))).toBe(true);
      expect(strikes.every((s) => s.section >= 1 && s.section <= B.sections)).toBe(true);
      expect(strikes.map((s) => s.section)).toEqual(
        [...strikes.map((s) => s.section)].sort((a, b) => a - b),
      );
    }
  });

  it('draws the same strikes from the same seed and others from another (M-03)', () => {
    const a = game.start(ctx, emptyRegister(), FULL).strikes;
    expect(game.start(ctx, emptyRegister(), FULL).strikes).toEqual(a);
    const others = Array.from(
      { length: 10 },
      (_, i) => game.start({ ...ctx, seed: SEED + i + 1 }, emptyRegister(), FULL).strikes,
    );
    expect(others.some((strikes) => JSON.stringify(strikes) !== JSON.stringify(a))).toBe(true);
  });

  it('lets likely risks happen more often than unlikely ones (P-205)', () => {
    const count = { tief: 0, mittel: 0, hoch: 0 };
    for (let seed = 1; seed <= 400; seed++) {
      const run = { ...ctx, seed, draw: drawRisks(project, seed) };
      for (const strike of game.start(run, emptyRegister(), FULL).strikes) {
        const risk = project.risiken.find((r) => r.id === strike.riskId);
        if (risk?.art === 'echt') count[risk.wahrscheinlichkeit] += 1;
      }
    }
    expect(count.hoch).toBeGreaterThan(count.mittel);
    expect(count.mittel).toBeGreaterThan(count.tief);
  });

  it('happens with fewer risks if the run has fewer than four real ones', () => {
    const small = { ...ctx, draw: { echt: ['R-01', 'R-02', 'SR-01'], schein: [] } };
    const { strikes } = game.start(small, emptyRegister(), FULL);
    expect(strikes.map((s) => s.riskId).sort()).toEqual(['R-01', 'R-02']);
  });
});

describe('planning (P-202 to P-204, P-208)', () => {
  const top = ['R-01', 'R-02', 'R-03'];

  it('goes through the risks one by one and ends at the overview', () => {
    let table = begin(registerWith(top));
    expect(table.state).toMatchObject({ stage: 'risiko', cursor: 0 });
    table = send(table, { type: 'plan', riskId: 'R-01', strategie: 'vermeiden' });
    expect(table.state).toMatchObject({ stage: 'risiko', cursor: 1 });
    table = send(table, { type: 'plan', riskId: 'R-02', strategie: 'vermindern' });
    table = send(table, { type: 'plan', riskId: 'R-03', strategie: 'akzeptieren' });
    expect(table.state.stage).toBe('uebersicht');
    expect(table.state.choices).toEqual({
      'R-01': { strategie: 'vermeiden', vonAi: false },
      'R-02': { strategie: 'vermindern', vonAi: false },
      'R-03': { strategie: 'akzeptieren', vonAi: false },
    });
    // Nothing is charged and nothing is written before the launch.
    expect(table.gauges).toEqual(FULL);
    expect(findEntry(table.register, 'R-01')?.massnahme).toBeNull();
  });

  it('adds up what the plan costs, in the points of the phase (P-203)', () => {
    const table = planAll(begin(registerWith(top)), (id) =>
      id === 'R-01' ? 'vermeiden' : id === 'R-02' ? 'uebertragen' : 'akzeptieren',
    );
    const { mittel } = B.costPoints;
    expect(strategyCost(ctx, 'R-01', 'vermeiden')).toEqual({ budget: mittel, zeit: mittel });
    expect(strategyCost(ctx, 'R-03', 'akzeptieren')).toEqual({ budget: 0, zeit: 0 });
    expect(planCost(table.state, ctx)).toEqual({ budget: 2 * mittel, zeit: mittel });
  });

  it('takes over the plan of the AI in one step and marks every measure as unchecked', () => {
    const table = send(begin(registerWith(top)), { type: 'adoptAi' });
    expect(table.state.stage).toBe('uebersicht');
    expect(table.state.choices).toEqual({
      'R-01': { strategie: 'vermeiden', vonAi: true },
      'R-02': { strategie: 'akzeptieren', vonAi: true },
      'R-03': { strategie: 'uebertragen', vonAi: true },
    });
    // What the AI says a measure costs is not what it costs.
    expect(aiEstimate(ctx, 'R-01')).toEqual({ budget: 0, zeit: 0 });
    expect(aiEstimate(ctx, 'R-03')).toEqual(strategyCost(ctx, 'R-03', 'uebertragen'));
  });

  it('takes the proposal of the AI only for what is not planned yet (P-208)', () => {
    let table = begin(registerWith(top));
    table = send(table, { type: 'plan', riskId: 'R-01', strategie: 'vermindern' });
    const step = game.apply(table.state, { type: 'adoptAi' }, ctx, table.register, table.gauges);
    expect(step.events).toEqual([{ event: 'phase.massnahmen.ai.adopt', data: { measures: 2 } }]);
    table = send(table, { type: 'adoptAi' });
    expect(table.state).toMatchObject({ stage: 'uebersicht', cursor: 0 });
    expect(table.state.choices).toEqual({
      'R-01': { strategie: 'vermindern', vonAi: false },
      'R-02': { strategie: 'akzeptieren', vonAi: true },
      'R-03': { strategie: 'uebertragen', vonAi: true },
    });
    // With the plan complete there is nothing left to adopt: not in the overview, not while revising.
    expect(() => send(table, { type: 'adoptAi' })).toThrow(/cannot «adoptAi» in stage uebersicht/);
    const revising = send(table, { type: 'revise', riskId: 'R-02' });
    expect(() => send(revising, { type: 'adoptAi' })).toThrow(/nothing left to adopt/);
  });

  it('lets one measure be decided again and returns to the overview', () => {
    let table = send(begin(registerWith(top)), { type: 'adoptAi' });
    table = send(table, { type: 'revise', riskId: 'R-02' });
    expect(table.state).toMatchObject({ stage: 'risiko', cursor: 1, revising: true });
    table = send(table, { type: 'plan', riskId: 'R-02', strategie: 'akzeptieren' });
    expect(table.state).toMatchObject({ stage: 'uebersicht', revising: false });
    // Decided by the player now, even though it is what the AI proposed.
    expect(table.state.choices['R-02']).toEqual({ strategie: 'akzeptieren', vonAi: false });
    expect(table.state.choices['R-01']?.vonAi).toBe(true);
  });

  it('writes the measures into the register at the launch and charges the plan', () => {
    let table = send(begin(registerWith(top, ['R-04'])), { type: 'adoptAi' });
    table = send(table, { type: 'revise', riskId: 'R-03' });
    table = send(table, { type: 'plan', riskId: 'R-03', strategie: 'vermindern' });
    const cost = planCost(table.state, ctx);
    const step = game.apply(table.state, { type: 'launch' }, ctx, table.register, table.gauges);
    expect(step.delta).toEqual({ budget: -cost.budget, zeit: -cost.zeit });
    expect(step.state).toMatchObject({ stage: 'zeitraffer', paid: cost });
    expect(findEntry(step.register, 'R-01')).toMatchObject({
      massnahme: 'vermeiden',
      aiUngeprueft: true,
    });
    expect(findEntry(step.register, 'R-03')).toMatchObject({
      massnahme: 'vermindern',
      aiUngeprueft: false,
    });
    expect(findEntry(step.register, 'R-04')?.massnahme).toBeNull();
    expect(step.events).toEqual([
      {
        event: 'phase.massnahmen.launch',
        data: { measures: 3, unchecked: 2, budget: cost.budget, zeit: cost.zeit },
      },
    ]);
  });

  it('refuses a plan that leaves no reserve, exactly at zero (P-204)', () => {
    const { mittel } = B.costPoints;
    const all = (gauges: Gauges) => planAll(begin(registerWith(top), gauges), () => 'vermeiden');
    const short = all({ budget: 3 * mittel, zeit: 90, stabilitaet: 90 });
    expect(launchProblem(short.state, ctx)).toBe('budget');
    expect(() => send(short, { type: 'launch' })).toThrow(/no reserve of budget/);
    const noTime = all({ budget: 90, zeit: 3 * mittel, stabilitaet: 90 });
    expect(launchProblem(noTime.state, ctx)).toBe('zeit');
    const enough = all({ budget: 3 * mittel + 1, zeit: 3 * mittel + 1, stabilitaet: 90 });
    expect(launchProblem(enough.state, ctx)).toBeNull();
    expect(send(enough, { type: 'launch' }).gauges).toMatchObject({ budget: 1, zeit: 1 });
    // The gauges of the launch decide, even if the state remembers more.
    expect(() =>
      game.apply(enough.state, { type: 'launch' }, ctx, enough.register, {
        ...enough.gauges,
        budget: 1,
      }),
    ).toThrow(GameError);
  });

  it.each<[string, (table: Table) => PhaseInput, RegExp]>([
    ['an unknown input', () => ({ type: 'finish' }), /does not know the input «finish»/],
    ['launching before the plan is made', () => ({ type: 'launch' }), /cannot «launch» in stage/],
    ['advancing before the launch', () => ({ type: 'advance' }), /cannot «advance» in stage/],
    ['closing before the end', () => ({ type: 'close' }), /cannot «close» in stage/],
    ['revising before the overview', () => ({ type: 'revise', riskId: 'R-01' }), /cannot «revise»/],
    ['the step before planning, which is gone', () => ({ type: 'ownPlan' }), /«ownPlan»/],
  ])('rejects %s', (_name, input, message) => {
    const table = begin(registerWith(top));
    expect(() => send(table, input(table))).toThrow(GameError);
    expect(() => send(table, input(table))).toThrow(message);
  });

  it('rejects a plan for the wrong risk or with an unknown strategy', () => {
    const table = begin(registerWith(top));
    const bad: [PhaseInput, RegExp][] = [
      [{ type: 'plan', riskId: 'R-09', strategie: 'vermeiden' }, /R-09 is not among/],
      [{ type: 'plan', strategie: 'vermeiden' }, /undefined is not among/],
      [
        { type: 'plan', riskId: 'R-02', strategie: 'vermeiden' },
        /R-02 is not the one being planned/,
      ],
      [{ type: 'plan', riskId: 'R-01', strategie: 'zaubern' }, /Unknown strategy «zaubern»/],
      [{ type: 'plan', riskId: 'R-01' }, /Unknown strategy «undefined»/],
    ];
    for (const [input, message] of bad) expect(() => send(table, input)).toThrow(message);
    const overview = send(begin(registerWith(top)), { type: 'adoptAi' });
    expect(() => send(overview, { type: 'revise', riskId: 'R-09' })).toThrow(/R-09 is not among/);
  });

  it('rejects a launch with a risk that has no strategy, as an old save could hold', () => {
    const table = send(begin(registerWith(top)), { type: 'adoptAi' });
    const holed = { ...table, state: { ...table.state, choices: {} } };
    expect(() => send(holed, { type: 'launch' })).toThrow(/R-01 has no strategy yet/);
    // The cost of a plan with holes counts what is there.
    expect(planCost(holed.state, ctx)).toEqual({ budget: 0, zeit: 0 });
  });
});

describe('the time-lapse (P-205 to P-207)', () => {
  // Every risk of the fixture does the same damage: budget small, time medium.
  const { klein, mittel } = B.damagePoints;
  const top = ['R-01', 'R-02', 'R-03', 'R-04'];
  const picks: Record<string, string> = {
    'R-01': 'vermeiden',
    'R-02': 'vermindern',
    'R-03': 'uebertragen',
    'R-04': 'akzeptieren',
  };
  const launched = () =>
    send(
      planAll(begin(registerWith(top, ['R-05'])), (id) => picks[id] ?? 'akzeptieren'),
      { type: 'launch' },
    );

  it('runs through six sections, quiet ones included, and ends at the evaluation', () => {
    const table = launched();
    const after = lapse(table, [{ section: 2, riskId: 'R-02' }]);
    expect(after.state.stage).toBe('bilanz');
    expect(after.state.section).toBe(B.sections);
    expect(after.state.log.map((s) => s.riskId)).toEqual([null, 'R-02', null, null, null, null]);
    expect(after.state.log[0]).toMatchObject({
      section: 1,
      strategie: null,
      delta: { budget: 0, zeit: 0, stabilitaet: 0 },
    });
    expect(game.isDone(after.state)).toBe(false);
    const closed = send(after, { type: 'close' });
    expect(game.isDone(closed.state)).toBe(true);
    expect(() => send(closed, { type: 'close' })).toThrow(GameError);
  });

  it('weakens what has a measure and lets everything else strike in full', () => {
    const table = launched();
    const after = lapse(table, [
      { section: 1, riskId: 'R-01' },
      { section: 2, riskId: 'R-02' },
      { section: 3, riskId: 'R-03' },
      { section: 4, riskId: 'R-04' },
      { section: 5, riskId: 'R-05' },
      { section: 6, riskId: 'R-06' },
    ]);
    const full = { budget: -klein, zeit: -mittel, stabilitaet: 0 };
    const none = { budget: 0, zeit: 0, stabilitaet: 0 };
    expect(after.state.log).toEqual([
      // Avoided: nothing happens.
      { section: 1, riskId: 'R-01', inRegister: true, strategie: 'vermeiden', full, delta: none },
      // Mitigated: every damage one step smaller.
      {
        section: 2,
        riskId: 'R-02',
        inRegister: true,
        strategie: 'vermindern',
        full,
        delta: { budget: 0, zeit: -klein, stabilitaet: 0 },
      },
      // Transferred: someone else pays, the time is still lost.
      {
        section: 3,
        riskId: 'R-03',
        inRegister: true,
        strategie: 'uebertragen',
        full,
        delta: { budget: 0, zeit: -mittel, stabilitaet: 0 },
      },
      { section: 4, riskId: 'R-04', inRegister: true, strategie: 'akzeptieren', full, delta: full },
      // In the register, but ranked too low for a measure.
      { section: 5, riskId: 'R-05', inRegister: true, strategie: null, full, delta: full },
      // Never found.
      { section: 6, riskId: 'R-06', inRegister: false, strategie: null, full, delta: full },
    ]);
    expect(table.gauges.zeit - after.gauges.zeit).toBe(klein + 4 * mittel);
    expect(table.gauges.budget - after.gauges.budget).toBe(3 * klein);
    expect(after.gauges.stabilitaet).toBe(table.gauges.stabilitaet);
  });

  it('marks what happened in the register, except what was avoided (P-207)', () => {
    const after = lapse(launched(), [
      { section: 1, riskId: 'R-01' },
      { section: 2, riskId: 'R-02' },
      { section: 3, riskId: 'R-05' },
      { section: 4, riskId: 'R-06' },
    ]);
    expect(findEntry(after.register, 'R-01')?.status).toBe('offen');
    expect(findEntry(after.register, 'R-02')?.status).toBe('eingetreten');
    expect(findEntry(after.register, 'R-05')?.status).toBe('eingetreten');
    expect(findEntry(after.register, 'R-03')?.status).toBe('offen');
    // A risk that was never found strikes without getting an entry.
    expect(findEntry(after.register, 'R-06')).toBeNull();
  });

  it('logs every section with ids and numbers only (P-53)', () => {
    const table = { ...launched() };
    const strikes = [{ section: 1, riskId: 'R-02' }];
    const step = game.apply(
      { ...table.state, strikes },
      { type: 'advance' },
      ctx,
      table.register,
      table.gauges,
    );
    expect(step.events).toEqual([
      {
        event: 'phase.massnahmen.section',
        data: {
          section: 1,
          riskId: 'R-02',
          strategie: 'vermindern',
          inRegister: true,
          budget: 0,
          zeit: -klein,
          stabilitaet: 0,
        },
      },
    ]);
  });

  it('skips a strike whose risk the content no longer has', () => {
    const after = lapse(launched(), [{ section: 1, riskId: 'R-99' }]);
    expect(after.state.log[0]?.riskId).toBeNull();
  });
});

describe('points and evaluation (P-209, P-210)', () => {
  it('gives two points for the recommended strategy, whatever happens (M-25)', () => {
    // Recommended in the fixture: R-01 vermeiden, R-02 vermindern, R-03 uebertragen, R-04 akzeptieren.
    const top = ['R-01', 'R-02', 'R-03', 'R-04'];
    const planned = send(planAll(begin(registerWith(top)), recommended), { type: 'launch' });
    const lucky = lapse(planned, []);
    const unlucky = lapse(planned, [
      { section: 1, riskId: 'R-01' },
      { section: 2, riskId: 'R-02' },
    ]);
    expect(planScore(lucky.state, ctx)).toEqual({ points: 8, max: 8 });
    expect(game.score(unlucky.state, ctx)).toEqual({ points: 8, max: 8 });
    expect(reviewPlan(lucky.state, ctx).map((r) => r.verdict)).toEqual([
      'gut',
      'gut',
      'gut',
      'gut',
    ]);
    // Avoided and struck: no harm. Mitigated and struck: harm remains, so «Pech».
    expect(reviewPlan(unlucky.state, ctx).map((r) => r.verdict)).toEqual([
      'gut',
      'pech',
      'gut',
      'gut',
    ]);
  });

  it('gives one point for another active strategy and none for the wrong side', () => {
    const top = ['R-01', 'R-02', 'R-03', 'R-04'];
    const picks: Record<string, string> = {
      // Recommended vermeiden: less protection, still active.
      'R-01': 'vermindern',
      // Recommended vermindern: more protection than needed.
      'R-02': 'vermeiden',
      // Recommended uebertragen: accepted instead.
      'R-03': 'akzeptieren',
      // Recommended akzeptieren: paid for nothing.
      'R-04': 'uebertragen',
    };
    const planned = send(
      planAll(begin(registerWith(top)), (id) => picks[id] ?? ''),
      {
        type: 'launch',
      },
    );
    const quiet = reviewPlan(lapse(planned, []).state, ctx);
    expect(quiet.map((r) => [r.points, r.verdict])).toEqual([
      [B.points.partial, 'glueck'],
      [B.points.partial, 'teuer'],
      [0, 'glueck'],
      [0, 'teuer'],
    ]);
    const struck = reviewPlan(
      lapse(planned, [
        { section: 1, riskId: 'R-01' },
        { section: 2, riskId: 'R-03' },
      ]).state,
      ctx,
    );
    expect(struck.map((r) => r.verdict)).toEqual(['vorsorge', 'teuer', 'vorsorge', 'teuer']);
    expect(struck[0]).toMatchObject({ riskId: 'R-01', real: true, empfohlen: 'vermeiden' });
  });

  it('rewards leaving an apparent risk alone, but never in full', () => {
    const top = ['SR-01', 'SR-02'];
    const planned = planAll(begin(registerWith(top)), (id) =>
      id === 'SR-01' ? 'akzeptieren' : 'vermindern',
    );
    const done = lapse(send(planned, { type: 'launch' }), []);
    expect(reviewPlan(done.state, ctx)).toMatchObject([
      { riskId: 'SR-01', real: false, empfohlen: null, verdict: 'schein-gut' },
      { riskId: 'SR-02', real: false, empfohlen: null, verdict: 'schein-teuer' },
    ]);
    expect(planScore(done.state, ctx)).toEqual({
      points: B.points.apparentAccepted,
      max: 2 * B.points.recommended,
    });
  });

  it('says where the estimate of the AI was off and what was taken over unchecked', () => {
    const top = ['R-01', 'R-03'];
    const adopted = lapse(
      send(send(begin(registerWith(top)), { type: 'adoptAi' }), { type: 'launch' }),
      [],
    );
    const [first, second] = reviewPlan(adopted.state, ctx);
    expect(first).toMatchObject({
      vonAi: true,
      aiCostOff: {
        estimated: { budget: 0, zeit: 0 },
        actual: strategyCost(ctx, 'R-01', 'vermeiden'),
      },
    });
    // R-03: the AI's estimate was right.
    expect(second).toMatchObject({ vonAi: true, aiCostOff: null });
    // Chosen by hand, another strategy than the AI's: its estimate does not matter.
    const own = lapse(
      send(
        planAll(begin(registerWith(top)), () => 'vermindern'),
        { type: 'launch' },
      ),
      [],
    );
    expect(reviewPlan(own.state, ctx).map((r) => [r.vonAi, r.aiCostOff])).toEqual([
      [false, null],
      [false, null],
    ]);
  });

  it('has no evaluation before the launch', () => {
    const table = planAll(begin(registerWith(['R-01'])), recommended);
    expect(reviewPlan(table.state, ctx)).toEqual([]);
    expect(planScore(table.state, ctx)).toEqual({ points: 0, max: 2 });
  });
});

describe('autoplay and replay (P-31, P-212)', () => {
  function playOut(style: (typeof PLAY_STYLES)[number], register: Register, gauges = FULL) {
    const rng = createRng(5);
    let table = begin(register, gauges);
    const inputs: PhaseInput[] = [];
    for (let i = 0; !game.isDone(table.state); i++) {
      if (i > 100) throw new Error('game does not end');
      const input = game.autoplay(table.state, ctx, table.register, style, rng);
      inputs.push(input);
      table = send(table, input);
    }
    return { table, inputs };
  }

  it('plays every style to the end', () => {
    const register = standardRegister(project, draw, 2);
    for (const style of PLAY_STYLES) {
      const { table } = playOut(style, register);
      expect(table.state.stage).toBe('fertig');
      expect(table.state.log).toHaveLength(B.sections);
    }
  });

  it('plays carefully for full points, also with an apparent risk among the most important', () => {
    const { table } = playOut('sorgfaeltig', registerWith(['R-01', 'R-02', 'SR-01', 'R-04']));
    expect(table.state.choices['SR-01']?.strategie).toBe('akzeptieren');
    expect(planScore(table.state, ctx)).toEqual({ points: 7, max: 8 });
  });

  it('takes the plan of the AI as it comes when playing middling, and nothing when careless', () => {
    const register = registerWith(['R-01', 'R-02', 'R-03', 'R-04']);
    const middling = playOut('vertretbar', register);
    expect(middling.inputs.slice(0, 2)).toEqual([{ type: 'adoptAi' }, { type: 'launch' }]);
    expect(findEntry(middling.table.register, 'R-01')?.aiUngeprueft).toBe(true);
    const careless = playOut('riskant', register);
    expect(Object.values(careless.table.state.choices).map((c) => c.strategie)).toEqual(
      Array.from({ length: 4 }, () => 'akzeptieren'),
    );
    // Only R-04, where accepting is recommended, scores.
    expect(planScore(careless.table.state, ctx).points).toBe(B.points.recommended);
    const random = playOut('zufall', register);
    expect(
      Object.values(random.table.state.choices).every((c) => STRATEGY_IDS.includes(c.strategie)),
    ).toBe(true);
  });

  it('drops measures it cannot pay instead of getting stuck', () => {
    const { mittel } = B.costPoints;
    // Recommended for R-01 and R-05 is «vermeiden»: two measures of medium cost.
    const { table, inputs } = playOut('sorgfaeltig', registerWith(['R-01', 'R-05']), {
      budget: 2 * mittel,
      zeit: 90,
      stabilitaet: 90,
    });
    expect(inputs.filter((i) => i.type === 'revise')).toEqual([{ type: 'revise', riskId: 'R-05' }]);
    expect(table.state.choices['R-05']?.strategie).toBe('akzeptieren');
    expect(table.state.choices['R-01']?.strategie).toBe('vermeiden');
    expect(table.state.paid).toEqual({ budget: mittel, zeit: mittel });
  });

  it('gives the same state for the same inputs and seed (Q-06)', () => {
    const register = standardRegister(project, draw, 2);
    const first = playOut('zufall', register);
    let again = begin(register);
    for (const input of first.inputs) again = send(again, input);
    expect(again).toEqual(first.table);
  });

  it('is rebuilt from the stored inputs inside the flow of a project (P-51)', () => {
    const content = makeContent();
    const games = PLACEHOLDERS.map((g, i) => (i === 2 ? massnahmenGame : g));
    let save = startProject(content, 4711);
    save = {
      ...save,
      phaseNr: 3,
      checkpoint: {
        gauges: FULL,
        register: standardRegister(content.project, drawRisks(content.project, 4711), 2),
      },
    };
    const env = phaseEnv(content, games, save);
    let run = beginPhase(env, save);
    const rng = createRng(1);
    const inputs: PhaseInput[] = [{ type: 'continue' }, { type: 'continue' }, { type: 'continue' }];
    for (const input of inputs) ({ save, run } = play(save, run, input, env));
    expect(run.stage).toBe('game');
    for (let i = 0; run.stage === 'game'; i++) {
      if (i > 100) throw new Error('game does not end');
      const state = run.game as MassnahmenState;
      const input = game.autoplay(
        state,
        { ...ctx, ...env, phase, seed: run.gameSeed },
        run.register,
        'sorgfaeltig',
        rng,
      );
      ({ save, run } = play(save, run, input, env));
    }
    expect(run.stage).toBe('situation');
    expect(run.gameScore).toEqual({ points: 10, max: 10 });
    expect(replayPhase(env, save)).toEqual(run);
    expect(run.register.entries.filter((e) => e.massnahme !== null)).toHaveLength(5);
  });

  it('keeps whole projects running: careful play passes, careless play does not (P-65)', () => {
    expect(PHASE_GAMES[2]).toBe(massnahmenGame);
    const content = makeContent();
    for (const seed of [1, 2, 3, 4, 5]) {
      const careful = simulateProject(content, PHASE_GAMES, 'sorgfaeltig', seed);
      expect(careful).toMatchObject({ finished: true, retries: 0 });
      expect(simulateProject(content, PHASE_GAMES, 'riskant', seed).finished).toBe(false);
    }
  });
});

describe('the game on the building site (P-79, P-214)', () => {
  const top = ['R-01', 'R-02', 'R-03', 'R-04'];
  const picks: Record<string, string> = {
    'R-01': 'vermeiden',
    'R-02': 'vermindern',
    'R-03': 'uebertragen',
    'R-04': 'akzeptieren',
  };
  const site = (table: Table) => {
    const found = game.site?.(table.state, ctx, table.register);
    if (!found) throw new Error('phase 3 has no site');
    return found;
  };
  const planned = () =>
    planAll(begin(registerWith(top, ['R-05'])), (id) => picks[id] ?? 'akzeptieren');

  it('gives every risk that gets a measure an open plot, under a storm that looms', () => {
    const start = site(begin(registerWith(top)));
    // P-201: the first risk is on the table from the start, so its plot is the one marked.
    expect(start.plots).toEqual(
      top.map((id, index) => ({
        id: `plot:${id}`,
        part: null,
        selected: index === 0,
        outcome: null,
        pickable: false,
      })),
    );
    expect(start.threat).toEqual({ look: 'sturm', state: 'announced', round: 0 });
  });

  it('marks the plot being decided and puts the chosen part on it', () => {
    let table = begin(registerWith(top));
    expect(site(table).plots?.map((p) => p.selected)).toEqual([true, false, false, false]);
    table = send(table, { type: 'plan', riskId: 'R-01', strategie: 'vermindern' });
    const plots = site(table).plots ?? [];
    expect(plots[0]).toMatchObject({ part: 'vermindern', selected: false, pickable: false });
    expect(plots[1]).toMatchObject({ part: null, selected: true });
  });

  it('offers the plots for a change in the overview only, and shows accepting as left empty', () => {
    const table = planned();
    expect(site(table).plots?.map((p) => p.part)).toEqual([
      'vermeiden',
      'vermindern',
      'uebertragen',
      'leer',
    ]);
    expect(site(table).plots?.every((p) => p.pickable)).toBe(true);
    const revising = send(table, { type: 'revise', riskId: 'R-03' });
    expect(site(revising).plots?.map((p) => p.selected)).toEqual([false, false, true, false]);
    const launched = send(table, { type: 'launch' });
    expect(site(launched).plots?.some((p) => p.pickable)).toBe(false);
    expect(site(launched).threat).toEqual({ look: 'sturm', state: 'announced', round: 0 });
  });

  it('shows wave by wave what held, what broke and what the storm found nothing at', () => {
    let table = send(planned(), { type: 'launch' });
    table = {
      ...table,
      state: {
        ...table.state,
        strikes: [
          { section: 1, riskId: 'R-01' },
          { section: 2, riskId: 'R-02' },
          { section: 4, riskId: 'R-04' },
        ],
      },
    };
    table = send(table, { type: 'advance' });
    // Avoided: the storm passes, the plot is spared.
    expect(site(table).threat).toEqual({ look: 'sturm', state: 'passed', round: 1 });
    expect(site(table).plots?.[0]?.outcome).toBe('spared');
    table = send(table, { type: 'advance' });
    expect(site(table).threat).toEqual({ look: 'sturm', state: 'struck', round: 2 });
    expect(site(table).plots?.[1]?.outcome).toBe('held');
    table = send(table, { type: 'advance' });
    // A quiet wave passes by.
    expect(site(table).threat).toEqual({ look: 'sturm', state: 'passed', round: 3 });
    table = send(table, { type: 'advance' });
    expect(site(table).plots?.[3]).toMatchObject({ part: 'leer', outcome: 'broken' });
    expect(site(table).plots?.[2]?.outcome).toBeNull();
  });

  it('lets a risk without a plot strike the bare building, also with an empty register', () => {
    let table = begin(emptyRegister());
    expect(site(table).plots).toEqual([]);
    table = lapse(send(table, { type: 'launch' }), [{ section: 6, riskId: 'R-05' }]);
    expect(table.state.stage).toBe('bilanz');
    expect(site(table).plots).toEqual([
      { id: 'hit:6', part: null, selected: false, outcome: 'broken', pickable: false },
    ]);
    // The last wave stays in the picture while its evaluation is read.
    expect(site(table).threat).toEqual({ look: 'sturm', state: 'struck', round: 6 });
  });

  it('calls a part broken when it took nothing off the damage', () => {
    const full = { budget: 0, zeit: -5, stabilitaet: 0 };
    const result = {
      section: 1,
      riskId: 'R-03',
      inRegister: true,
      strategie: 'uebertragen' as const,
      full,
      delta: full,
    };
    expect(plotOutcome(result)).toBe('broken');
    expect(plotOutcome({ ...result, delta: { ...full, zeit: 0 } })).toBe('held');
  });
});
