import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import { startGauges } from '../../../src/core/gauges.ts';
import type { PhaseEnv, PhaseRun } from '../../../src/core/project/flow.ts';
import {
  gameRating,
  phaseFloors,
  phaseOptions,
  phaseScore,
  phaseSituation,
  phaseStars,
  startPhase,
  stepPhase,
} from '../../../src/core/project/flow.ts';
import type { PhaseGame, PhaseInput } from '../../../src/core/project/phase.ts';
import { placeholderGame } from '../../../src/core/project/placeholder.ts';
import {
  drawRisks,
  emptyRegister,
  findEntry,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { counterGame, makePhase, makeProject } from './fixtures.ts';

const project = makeProject();
const draw = drawRisks(project, 9);
const CONTINUE: PhaseInput = { type: 'continue' };

function envFor(nummer: number, game: PhaseGame, phase = makePhase(nummer)): PhaseEnv {
  return { project, phase, draw, game };
}

function begin(env: PhaseEnv, overrides: Partial<Parameters<typeof startPhase>[1]> = {}): PhaseRun {
  return startPhase(env, {
    seed: 42,
    gauges: startGauges(),
    register: emptyRegister(),
    canSkipTheory: false,
    ...overrides,
  });
}

/** Applies inputs in order and returns the last run with every event along the way. */
function drive(env: PhaseEnv, run: PhaseRun, inputs: readonly PhaseInput[]) {
  const events: string[] = [];
  let current = run;
  for (const input of inputs) {
    const result = stepPhase(current, input, env);
    current = result.run;
    events.push(...result.events.map((e) => e.event));
  }
  return { run: current, events };
}

/** The option of the current situation with the given rating. */
function pick(run: PhaseRun, env: PhaseEnv, rating: 'gut' | 'vertretbar' | 'riskant'): PhaseInput {
  const option = phaseOptions(run, env.phase).find((o) => o.einstufung === rating);
  return { type: 'choose', optionId: option?.id ?? 'A' };
}

/** From the briefing to the first situation of a phase whose game is the placeholder. */
function toSituations(env: PhaseEnv, run = begin(env)): PhaseRun {
  return drive(env, run, [CONTINUE, CONTINUE, CONTINUE, { type: 'finish' }]).run;
}

describe('starting a phase (P-05)', () => {
  const env = envFor(1, placeholderGame('erkundung'));

  it('starts in the briefing with the gauges and register it is given', () => {
    const run = begin(env);
    expect(run).toMatchObject({
      phaseNr: 1,
      stage: 'briefing',
      outcome: 'running',
      gauges: startGauges(),
      game: null,
      gameScore: null,
      lateOffered: [],
      step: 0,
    });
    expect(run.situationIds).toHaveLength(2);
    expect(new Set(run.situationIds).size).toBe(2);
    expect(run.optionOrders.every((order) => [...order].sort().join('') === 'ABC')).toBe(true);
  });

  it('draws the same for the same seed and something else for another (Q-06)', () => {
    expect(begin(env)).toEqual(begin(env));
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => begin(env, { seed }));
    expect(new Set(seeds.map((r) => r.situationIds.join())).size).toBeGreaterThan(1);
    expect(new Set(seeds.map((r) => r.gameSeed)).size).toBe(8);
  });
});

describe('the way through a phase (P-05)', () => {
  const env = envFor(1, placeholderGame('erkundung'));

  it('goes from briefing over theory and game to the situations and the evaluation', () => {
    let { run, events } = drive(env, begin(env), [CONTINUE]);
    expect(run.stage).toBe('theory');
    expect(events).toEqual(['phase.start']);
    ({ run } = drive(env, run, [CONTINUE]));
    expect(run).toMatchObject({ stage: 'theory', theoryIndex: 1 });
    ({ run, events } = drive(env, run, [CONTINUE]));
    expect(run.stage).toBe('game');
    expect(events).toEqual(['phase.game.start']);
    ({ run, events } = drive(env, run, [{ type: 'finish' }]));
    expect(run.stage).toBe('situation');
    expect(events).toEqual(['phase.placeholder.finish', 'phase.game.finish']);
    expect(run.register).toEqual(standardRegister(project, draw, 1));
    expect(phaseSituation(run, env.phase).id).toBe(run.situationIds[0]);

    ({ run, events } = drive(env, run, [pick(run, env, 'gut')]));
    expect(run).toMatchObject({ stage: 'feedback', outcome: 'running' });
    expect(events).toEqual(['choice.made']);
    ({ run } = drive(env, run, [CONTINUE]));
    expect(run).toMatchObject({ stage: 'situation', step: 1, lastDelta: null });
    ({ run } = drive(env, run, [pick(run, env, 'gut')]));
    expect(run).toMatchObject({ stage: 'feedback', outcome: 'completed' });
    ({ run, events } = drive(env, run, [CONTINUE]));
    expect(run.stage).toBe('result');
    expect(events).toEqual(['phase.finish']);
  });

  it('applies the effects of an option and records the decision (F-203, F-208)', () => {
    const before = toSituations(env);
    const { run } = drive(env, before, [pick(before, env, 'riskant')]);
    const choice = run.history[0]!;
    expect(choice.rating).toBe('riskant');
    expect(run.gauges.stabilitaet).toBe(before.gauges.stabilitaet - BALANCE.effectPoints.gross);
    expect(choice.gaugesAfter).toEqual(run.gauges);
    expect(run.lastDelta).toEqual(choice.delta);
  });

  it('lets the theory be skipped only from the second attempt on (F-505)', () => {
    const first = drive(env, begin(env), [CONTINUE]).run;
    expect(() => stepPhase(first, { type: 'skipTheory' }, env)).toThrow(/first attempt/);
    const again = drive(env, begin(env, { canSkipTheory: true }), [CONTINUE]).run;
    const skipped = stepPhase(again, { type: 'skipTheory' }, env);
    expect(skipped.run.stage).toBe('game');
    expect(skipped.events.map((e) => e.event)).toEqual(['phase.theory.skip', 'phase.game.start']);
    expect(() =>
      stepPhase(begin(env, { canSkipTheory: true }), { type: 'skipTheory' }, env),
    ).toThrow(GameError);
  });

  it('goes straight into the game of a phase without theory', () => {
    const bare = envFor(1, placeholderGame('erkundung'), { ...makePhase(1), theorie: [] });
    expect(drive(bare, begin(bare), [CONTINUE]).run.stage).toBe('game');
  });

  it.each([
    ['continue in a situation', 'situation', CONTINUE],
    ['choose in the briefing', 'briefing', { type: 'choose', optionId: 'A' }],
    ['take up a late report outside of it', 'briefing', { type: 'lateAdd', riskId: 'R-01' }],
    ['an input nobody knows', 'briefing', { type: 'dance' }],
    ['an option that does not exist', 'situation', { type: 'choose', optionId: 'Z' }],
    ['an option without id', 'situation', { type: 'choose' }],
  ] as const)('refuses to %s', (_name, stage, input) => {
    const run = stage === 'situation' ? toSituations(env) : begin(env);
    expect(() => stepPhase(run, input, env)).toThrow(GameError);
  });

  it('refuses a run that belongs to another phase', () => {
    expect(() => stepPhase(begin(env), CONTINUE, envFor(2, placeholderGame('matrix')))).toThrow(
      /belongs to phase 1/,
    );
  });

  it('refuses to read a situation where there is none, or an order that names a stranger', () => {
    const run = toSituations(env);
    expect(() => phaseSituation({ ...run, step: 9 }, env.phase)).toThrow(GameError);
    expect(() =>
      phaseOptions({ ...run, optionOrders: [['A', 'B', 'X' as 'C']] }, env.phase),
    ).toThrow(GameError);
    expect(phaseOptions({ ...run, optionOrders: [] }, env.phase)).toEqual([]);
  });
});

describe('the game inside a phase (P-30)', () => {
  it('hands every input to the game while it runs, whatever it is called', () => {
    const env = envFor(1, counterGame(2));
    let { run } = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]);
    expect(run.game).toEqual({ left: 2, points: 0 });
    // «continue» means nothing to this game, and the flow does not take it either.
    expect(() => stepPhase(run, CONTINUE, env)).toThrow(/Cannot «continue»/);
    let events: string[];
    ({ run, events } = drive(env, run, [{ type: 'work', points: 1 }]));
    expect(run).toMatchObject({ stage: 'game', game: { left: 1, points: 1 }, lastDelta: null });
    expect(events).toEqual(['test.work']);
    ({ run, events } = drive(env, run, [{ type: 'work', points: 1 }]));
    expect(run).toMatchObject({ stage: 'situation', gameScore: { points: 2, max: 2 } });
    expect(events).toEqual(['test.work', 'phase.game.finish']);
  });

  it('adds what the game changes to the gauges, never beyond 0 and 100', () => {
    const env = envFor(1, counterGame(3));
    let { run } = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]);
    ({ run } = drive(env, run, [{ type: 'work', zeit: -10, budget: 50 }]));
    expect(run.gauges).toEqual({ budget: 100, zeit: 66, stabilitaet: 76 });
    expect(run.lastDelta).toEqual({ budget: 24, zeit: -10, stabilitaet: 0 });
  });

  it('ends the phase at once when the game brings a gauge to zero (F-204)', () => {
    const env = envFor(1, counterGame(3));
    const start = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]).run;
    const { run, events } = drive(env, start, [{ type: 'work', stabilitaet: -200 }]);
    expect(run).toMatchObject({ stage: 'result', outcome: 'collapsed' });
    expect(run.gauges.stabilitaet).toBe(0);
    expect(events).toEqual(['test.work', 'phase.collapse']);
    expect(phaseStars(run)).toBe(0);
  });

  it('refuses a change that is not a number', () => {
    const env = envFor(1, counterGame(1));
    const start = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]).run;
    expect(() => stepPhase(start, { type: 'work', zeit: Number.NaN }, env)).toThrow(/not a number/);
  });

  it('moves on at once if the game is over before it starts', () => {
    const env = envFor(1, counterGame(0, 0));
    const { run } = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]);
    expect(run).toMatchObject({ stage: 'situation', gameScore: { points: 0, max: 0 } });
  });

  it('ends a phase without situations with the game alone', () => {
    const passed = envFor(1, counterGame(1), makePhase(1, 0, 0));
    const start = drive(passed, begin(passed), [CONTINUE, CONTINUE, CONTINUE]).run;
    const good = drive(passed, start, [{ type: 'work', points: 1 }]);
    expect(good.run).toMatchObject({ stage: 'result', outcome: 'completed' });
    expect(good.events).toEqual(['test.work', 'phase.game.finish', 'phase.finish']);
    expect(drive(passed, start, [{ type: 'work', points: 0 }]).run.outcome).toBe('rejected');
  });
});

describe('risks the team reports late (P-23)', () => {
  const late = BALANCE.project.lateReport;
  const env = envFor(2, placeholderGame('matrix'));
  const partial = { entries: standardRegister(project, draw, 1).entries.slice(0, 5) };

  it('offers at most the configured number of missed risks, in phases 2 and 3 only', () => {
    const run = begin(env, { register: partial });
    expect(run.lateOffered).toHaveLength(late.maxRisks);
    expect(run.lateOffered.every((id) => draw.echt.includes(id) && !findEntry(partial, id))).toBe(
      true,
    );
    for (const nummer of [1, 4, 5]) {
      const other = envFor(nummer, placeholderGame('erkundung'));
      expect(begin(other, { register: partial }).lateOffered).toEqual([]);
    }
    expect(
      begin(envFor(3, placeholderGame('massnahmen')), { register: partial }).lateOffered,
    ).toHaveLength(late.maxRisks);
  });

  it('offers nothing if nothing was missed', () => {
    const run = begin(env, { register: standardRegister(project, draw, 1) });
    expect(run.lateOffered).toEqual([]);
    expect(drive(env, run, [CONTINUE]).run.stage).toBe('theory');
  });

  it('takes up a reported risk for time and enters it as reported late', () => {
    const start = drive(env, begin(env, { register: partial }), [CONTINUE]).run;
    expect(start.stage).toBe('lateReport');
    const riskId = start.lateOffered[0]!;
    const { run, events } = drive(env, start, [{ type: 'lateAdd', riskId }]);
    expect(run.gauges.zeit).toBe(start.gauges.zeit - late.costTime);
    expect(run.lastDelta).toEqual({ budget: 0, zeit: -late.costTime, stabilitaet: 0 });
    expect(findEntry(run.register, riskId)).toMatchObject({ origin: 'nachmeldung', phase: 2 });
    expect(run.lateAdded).toEqual([riskId]);
    expect(events).toEqual(['phase.late.add']);
    expect(drive(env, run, [CONTINUE]).run).toMatchObject({ stage: 'theory', lastDelta: null });
  });

  it('refuses a risk the team did not report, or the same one twice', () => {
    const start = drive(env, begin(env, { register: partial }), [CONTINUE]).run;
    const riskId = start.lateOffered[0]!;
    expect(() => stepPhase(start, { type: 'lateAdd', riskId: 'R-99' }, env)).toThrow(GameError);
    expect(() => stepPhase(start, { type: 'lateAdd' }, env)).toThrow(GameError);
    const once = stepPhase(start, { type: 'lateAdd', riskId }, env).run;
    expect(() => stepPhase(once, { type: 'lateAdd', riskId }, env)).toThrow(/already taken up/);
  });

  it('collapses if the time for a late report is not there', () => {
    const start = drive(
      env,
      begin(env, {
        register: partial,
        gauges: { budget: 50, zeit: late.costTime, stabilitaet: 50 },
      }),
      [CONTINUE],
    ).run;
    const { run, events } = drive(env, start, [{ type: 'lateAdd', riskId: start.lateOffered[0]! }]);
    expect(run).toMatchObject({ stage: 'result', outcome: 'collapsed' });
    expect(events).toEqual(['phase.late.add', 'phase.collapse']);
  });
});

describe('the evaluation of a phase (P-24)', () => {
  const env = envFor(1, placeholderGame('erkundung'));

  function playSituations(ratings: ('gut' | 'vertretbar' | 'riskant')[], gauges = startGauges()) {
    let run = toSituations(env, begin(env, { gauges }));
    for (const rating of ratings) {
      run = stepPhase(run, pick(run, env, rating), env).run;
      if (run.outcome === 'running') run = stepPhase(run, CONTINUE, env).run;
    }
    return run;
  }

  it('counts the points of the decisions and asks for 69 percent, rounded', () => {
    const run = playSituations(['gut', 'vertretbar']);
    expect(phaseScore(run)).toEqual({ points: 3, max: 4, required: 3 });
    expect(run.outcome).toBe('completed');
  });

  it('adds the points of the game to those of the decisions', () => {
    const withGame = envFor(1, counterGame(2, 6));
    let run = drive(withGame, begin(withGame), [CONTINUE, CONTINUE, CONTINUE]).run;
    run = drive(withGame, run, [
      { type: 'work', points: 3 },
      { type: 'work', points: 2 },
    ]).run;
    expect(phaseScore(run)).toEqual({ points: 5, max: 10, required: 7 });
  });

  it('rejects a phase that stands but has too few points', () => {
    const run = playSituations(['vertretbar', 'vertretbar']);
    expect(run.outcome).toBe('rejected');
    expect(phaseStars(run)).toBe(0);
  });

  it('collapses exactly when a gauge reaches zero, also before the last decision (F-204)', () => {
    const gross = BALANCE.effectPoints.gross;
    const collapsed = playSituations(['riskant'], { budget: 50, zeit: 50, stabilitaet: gross });
    expect(collapsed).toMatchObject({ outcome: 'collapsed', stage: 'feedback', step: 0 });
    expect(collapsed.gauges.stabilitaet).toBe(0);
    expect(stepPhase(collapsed, CONTINUE, env).run.stage).toBe('result');
    const standing = playSituations(['riskant'], { budget: 50, zeit: 50, stabilitaet: gross + 1 });
    expect(standing.outcome).toBe('running');
    expect(standing.gauges.stabilitaet).toBe(1);
  });

  it('gives stars by points and by the lowest gauge (F-603)', () => {
    expect(phaseStars(playSituations(['gut', 'gut']))).toBe(3);
    expect(phaseStars(playSituations(['gut', 'vertretbar']))).toBe(1);
    const { three, two } = BALANCE.stars;
    const perfect = playSituations(['gut', 'gut']);
    const low = (value: number) => ({ ...perfect, gauges: { ...perfect.gauges, zeit: value } });
    expect(phaseStars(low(three.minGauge - 1))).toBe(2);
    expect(phaseStars(low(two.minGauge - 1))).toBe(1);
  });

  it('accepts a phase with nothing to score, with one star', () => {
    const empty = envFor(1, counterGame(0, 0), makePhase(1, 0, 0));
    const run = drive(empty, begin(empty), [CONTINUE, CONTINUE, CONTINUE]).run;
    expect(run).toMatchObject({ stage: 'result', outcome: 'completed' });
    expect(phaseScore(run)).toEqual({ points: 0, max: 0, required: 0 });
    expect(phaseStars(run)).toBe(1);
  });
});

describe('the floors a phase adds to the tower (P-70)', () => {
  const { goodFrom, fairFrom } = BALANCE.project.gameFloor;

  it('rates the floor of the game by the share of its points', () => {
    expect(gameRating({ points: 10, max: 10 })).toBe('gut');
    expect(gameRating({ points: goodFrom * 100, max: 100 })).toBe('gut');
    expect(gameRating({ points: goodFrom * 100 - 1, max: 100 })).toBe('vertretbar');
    expect(gameRating({ points: fairFrom * 100, max: 100 })).toBe('vertretbar');
    expect(gameRating({ points: fairFrom * 100 - 1, max: 100 })).toBe('riskant');
    // A game with nothing to score leaves a clean floor.
    expect(gameRating({ points: 0, max: 0 })).toBe('gut');
  });

  it('sets no floor before the game is over, then one with the gauges of that moment', () => {
    const env = envFor(1, counterGame(2));
    let { run } = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]);
    expect(run.gameFloor).toBeNull();
    expect(phaseFloors(run)).toEqual([]);
    ({ run } = drive(env, run, [{ type: 'work', points: 1, zeit: -10 }]));
    expect(phaseFloors(run)).toEqual([]);
    ({ run } = drive(env, run, [{ type: 'work', points: 0, zeit: -6 }]));
    const afterGame = { budget: 76, zeit: 60, stabilitaet: 76 };
    // One of two points: below the bar for a clean floor.
    expect(run.gameFloor).toEqual({ gauges: afterGame, rating: 'riskant' });
    expect(phaseFloors(run)).toEqual([{ gauges: afterGame, rating: 'riskant' }]);
  });

  it('adds one floor per decision; the top floor shows the gauges of now', () => {
    const env = envFor(1, counterGame(1));
    let { run } = drive(env, begin(env), [
      CONTINUE,
      CONTINUE,
      CONTINUE,
      { type: 'work', points: 1 },
    ]);
    const afterGame = run.gauges;
    ({ run } = drive(env, run, [pick(run, env, 'gut')]));
    expect(phaseFloors(run)).toEqual([
      { gauges: afterGame, rating: 'gut' },
      { gauges: run.gauges, rating: 'gut' },
    ]);
    const first = run.gauges;
    ({ run } = drive(env, run, [CONTINUE]));
    ({ run } = drive(env, run, [pick(run, env, 'riskant')]));
    expect(phaseFloors(run)).toEqual([
      { gauges: afterGame, rating: 'gut' },
      { gauges: first, rating: 'gut' },
      { gauges: run.gauges, rating: 'riskant' },
    ]);
  });

  it('leaves no floor of a game that brought the tower down', () => {
    const env = envFor(1, counterGame(1));
    const start = drive(env, begin(env), [CONTINUE, CONTINUE, CONTINUE]).run;
    const { run } = drive(env, start, [{ type: 'work', zeit: -200 }]);
    expect(run.outcome).toBe('collapsed');
    expect(phaseFloors(run)).toEqual([]);
  });
});
