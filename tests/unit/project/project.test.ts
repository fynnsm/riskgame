import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import { startGauges } from '../../../src/core/gauges.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type { PhaseRun } from '../../../src/core/project/flow.ts';
import { phaseOptions } from '../../../src/core/project/flow.ts';
import type { PhaseGame, PhaseInput } from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import { placeholderGame } from '../../../src/core/project/placeholder.ts';
import type { ProjectSave } from '../../../src/core/project/project.ts';
import {
  beginPhase,
  isFinished,
  isSaveUsable,
  phaseEnv,
  phaseSeed,
  phaseStartGauges,
  play,
  proceed,
  projectDraw,
  projectStars,
  replayPhase,
  restorePhase,
  startProject,
  withoutInputs,
} from '../../../src/core/project/project.ts';
import { drawRisks, emptyRegister, standardRegister } from '../../../src/core/project/register.ts';
import {
  projectBalanceProblems,
  simulateProject,
  simulateProjects,
  styleInput,
} from '../../../src/core/project/simulate.ts';
import { createRng } from '../../../src/core/rng.ts';
import { counterGame, makeContent, makePhase, PLACEHOLDERS } from './fixtures.ts';

const content = makeContent();
const games = PLACEHOLDERS;

interface Table {
  save: ProjectSave;
  run: PhaseRun;
}

function open(save: ProjectSave): Table {
  return { save, run: beginPhase(phaseEnv(content, games, save), save) };
}

function send(table: Table, input: PhaseInput): Table {
  const { save, run } = play(table.save, table.run, input, phaseEnv(content, games, table.save));
  return { save, run };
}

/** Plays the current phase to its evaluation; `rating` picks the options. */
function playPhase(table: Table, rating: 'gut' | 'vertretbar' | 'riskant' = 'gut'): Table {
  let current = table;
  for (let guard = 0; current.run.stage !== 'result'; guard++) {
    if (guard > 100) throw new Error('phase does not end');
    const { run } = current;
    if (run.stage === 'game') current = send(current, { type: 'finish' });
    else if (run.stage === 'situation') {
      const env = phaseEnv(content, games, current.save);
      const option = phaseOptions(run, env.phase).find((o) => o.einstufung === rating);
      current = send(current, { type: 'choose', optionId: option?.id ?? 'A' });
    } else current = send(current, { type: 'continue' });
  }
  return current;
}

function playProject(seed: number): ProjectSave {
  let save = startProject(content, seed);
  while (!isFinished(save)) {
    const done = playPhase(open(save));
    save = proceed(done.save, done.run).save;
  }
  return save;
}

describe('starting a project (P-01)', () => {
  it('starts in phase 1 with full gauges and an empty register', () => {
    expect(startProject(content, 5)).toEqual({
      projectId: 'projekt-1',
      seed: 5,
      phaseNr: 1,
      attempt: 0,
      checkpoint: { gauges: startGauges(), register: emptyRegister() },
      inputs: [],
      results: [],
    });
  });

  it('draws the risks of the run from the seed of the project', () => {
    const save = startProject(content, 5);
    expect(projectDraw(content, save)).toEqual(drawRisks(content.project, 5));
  });
});

describe('seeds of the phases (P-22, Q-06)', () => {
  it('gives every phase and every attempt its own seed, the same each time', () => {
    const seeds = [1, 2, 3, 4, 5].flatMap((phase) => [0, 1, 2].map((a) => phaseSeed(9, phase, a)));
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(phaseSeed(9, 2, 1)).toBe(phaseSeed(9, 2, 1));
    expect(phaseSeed(9, 2, 1)).not.toBe(phaseSeed(10, 2, 1));
    expect(seeds.every((s) => Number.isInteger(s) && s >= 0 && s <= 0xffffffff)).toBe(true);
  });
});

describe('the gauges a phase starts with (P-20, P-21)', () => {
  const { tranche, phaseStartFloor } = BALANCE.project;

  it('leaves the gauges of phase 1 as they are', () => {
    expect(phaseStartGauges(startGauges(), 1)).toEqual(startGauges());
  });

  it('adds the tranche to budget and time from phase 2 on, never beyond 100', () => {
    expect(phaseStartGauges({ budget: 50, zeit: 60, stabilitaet: 70 }, 2)).toEqual({
      budget: 50 + tranche.budget,
      zeit: 60 + tranche.zeit,
      stabilitaet: 70,
    });
    expect(phaseStartGauges({ budget: 95, zeit: 100, stabilitaet: 100 }, 5)).toEqual({
      budget: 100,
      zeit: 100,
      stabilitaet: 100,
    });
  });

  it('lifts every gauge to the floor, so no phase starts beyond saving', () => {
    expect(phaseStartGauges({ budget: 1, zeit: 2, stabilitaet: 3 }, 3)).toEqual({
      budget: phaseStartFloor,
      zeit: phaseStartFloor,
      stabilitaet: phaseStartFloor,
    });
  });
});

describe('playing and saving (P-50, P-51)', () => {
  it('records every input and rebuilds exactly the same state from them', () => {
    let table = open(startProject(content, 21));
    table = send(table, { type: 'continue' });
    table = send(table, { type: 'continue' });
    table = send(table, { type: 'continue' });
    table = send(table, { type: 'finish' });
    table = send(table, { type: 'choose', optionId: 'B' });
    expect(table.save.inputs).toHaveLength(5);
    const stored = JSON.parse(JSON.stringify(table.save)) as ProjectSave;
    expect(replayPhase(phaseEnv(content, games, stored), stored)).toEqual(table.run);
    expect(restorePhase(content, games, stored)).toEqual({ ok: true, run: table.run });
  });

  it('gives the same end state for the same seed and the same inputs, every time', () => {
    expect(playProject(77)).toEqual(playProject(77));
    expect(playProject(77)).not.toEqual(playProject(78));
  });

  it('refuses to play a phase that does not exist', () => {
    const save = { ...startProject(content, 1), phaseNr: 6 };
    expect(() => phaseEnv(content, games, save)).toThrow(GameError);
    expect(() => phaseEnv(content, games.slice(0, 0), startProject(content, 1))).toThrow(GameError);
  });
});

describe('restoring a stored project (F-704)', () => {
  const base = playPhase(open(startProject(content, 3))).save;

  it('reports inputs the rules no longer allow instead of throwing', () => {
    const broken = { ...base, inputs: [{ type: 'choose', optionId: 'A' }] };
    const restored = restorePhase(content, games, broken);
    expect(restored.ok).toBe(false);
    expect(restored).toMatchObject({ reason: expect.stringContaining('Cannot choose') });
    expect(restorePhase(content, games, withoutInputs(broken)).ok).toBe(true);
  });

  it('reports a failure that is not an Error as text', () => {
    const rude: PhaseGame = {
      ...placeholderGame('erkundung'),
      start: () => {
        throw 'kaputt';
      },
    };
    const save = {
      ...startProject(content, 1),
      inputs: [{ type: 'continue' }, { type: 'continue' }, { type: 'continue' }],
    };
    expect(restorePhase(content, [rude, ...games.slice(1)], save)).toEqual({
      ok: false,
      reason: 'kaputt',
    });
  });

  it.each([
    ['another project', (s: ProjectSave) => ({ ...s, projectId: 'projekt-9' }), 'project'],
    ['a finished project', (s: ProjectSave) => ({ ...s, phaseNr: 6 }), 'finished'],
    [
      'a register with unknown risks',
      (s: ProjectSave) => ({
        ...s,
        checkpoint: {
          ...s.checkpoint,
          register: {
            entries: standardRegister(
              content.project,
              { echt: ['R-01'], schein: [] },
              1,
            ).entries.map((e) => ({ ...e, riskId: 'R-99' })),
          },
        },
      }),
      'register',
    ],
  ])('does not restore %s', (_name, change, reason) => {
    expect(restorePhase(content, games, change(base))).toEqual({ ok: false, reason });
  });

  it('tells whether the frame of a stored project still fits the content', () => {
    expect(isSaveUsable(content, base)).toBe(true);
    expect(isSaveUsable(content, playProject(4))).toBe(true);
    expect(isSaveUsable(content, { ...base, projectId: 'x' })).toBe(false);
    expect(isSaveUsable(content, { ...base, phaseNr: 0 })).toBe(false);
    expect(isSaveUsable(content, { ...base, phaseNr: 7 })).toBe(false);
    expect(isSaveUsable(content, { ...base, phaseNr: 3 })).toBe(false);
    const stranger = {
      entries: [
        {
          ...standardRegister(content.project, { echt: ['R-01'], schein: [] }, 1).entries[0]!,
          riskId: 'R-99',
        },
      ],
    };
    expect(
      isSaveUsable(content, { ...base, checkpoint: { ...base.checkpoint, register: stranger } }),
    ).toBe(false);
  });
});

describe('leaving the evaluation of a phase (P-22, P-24)', () => {
  it('turns an accepted phase into a result and opens the next with a new checkpoint', () => {
    const done = playPhase(open(startProject(content, 8)));
    const { save, events } = proceed(done.save, done.run);
    expect(save).toMatchObject({ phaseNr: 2, attempt: 0, inputs: [] });
    expect(save.checkpoint).toEqual({ gauges: done.run.gauges, register: done.run.register });
    expect(save.results).toEqual([
      {
        phaseNr: 1,
        stars: 3,
        points: 4,
        max: 4,
        gauges: done.run.gauges,
        floors: [
          // P-70: the floor of the game first, with the gauges of the moment it ended.
          { gauges: startGauges(), rating: 'gut' },
          { gauges: done.run.history[0]!.gaugesAfter, rating: 'gut' },
          { gauges: done.run.gauges, rating: 'gut' },
        ],
        attempts: 1,
      },
    ]);
    expect(events).toEqual([{ event: 'phase.next', data: { phaseNr: 2 } }]);
  });

  it('starts a rejected phase again from its checkpoint, with a new draw', () => {
    const start = startProject(content, 8);
    const failed = playPhase(open(start), 'vertretbar');
    expect(failed.run.outcome).toBe('rejected');
    const { save, events } = proceed(failed.save, failed.run);
    expect(save).toEqual({ ...start, attempt: 1 });
    expect(events).toEqual([{ event: 'phase.retry', data: { phaseNr: 1, attempt: 1 } }]);
    const again = open(save).run;
    expect(again).toMatchObject({ stage: 'briefing', canSkipTheory: true, gauges: startGauges() });
    expect(again.seed).not.toBe(open(start).run.seed);
  });

  it('throws a collapsed phase back to its own start, not the project (P-22)', () => {
    let save = startProject(content, 8);
    const first = playPhase(open(save));
    save = proceed(first.save, first.run).save;
    const checkpoint = save.checkpoint;
    // Three risky decisions are more than the stability of a phase can take.
    const weak = {
      ...save,
      checkpoint: { ...checkpoint, gauges: { budget: 60, zeit: 60, stabilitaet: 40 } },
    };
    const collapsed = playPhase(open(weak), 'riskant');
    expect(collapsed.run.outcome).toBe('collapsed');
    const next = proceed(collapsed.save, collapsed.run).save;
    expect(next).toMatchObject({ phaseNr: 2, attempt: 1, inputs: [] });
    expect(next.checkpoint).toEqual(weak.checkpoint);
    expect(next.results).toHaveLength(1);
  });

  it('counts the attempts a phase took', () => {
    const start = startProject(content, 8);
    const failed = playPhase(open(start), 'riskant');
    const retry = proceed(failed.save, failed.run).save;
    const done = playPhase(open(retry));
    expect(proceed(done.save, done.run).save.results[0]?.attempts).toBe(2);
  });

  it('refuses to leave a phase that is not at its evaluation', () => {
    const table = open(startProject(content, 8));
    expect(() => proceed(table.save, table.run)).toThrow(GameError);
    expect(() => proceed(table.save, { ...table.run, stage: 'result' })).toThrow(GameError);
  });

  it('finishes the project after phase 5 and adds up the stars', () => {
    const save = playProject(12);
    expect(isFinished(save)).toBe(true);
    expect(save.results.map((r) => r.phaseNr)).toEqual([1, 2, 3, 4, 5]);
    expect(projectStars(save)).toBe(15);
    let last = startProject(content, 12);
    for (let i = 0; i < 4; i++) {
      const done = playPhase(open(last));
      last = proceed(done.save, done.run).save;
    }
    const final = playPhase(open(last));
    expect(proceed(final.save, final.run).events).toEqual([
      { event: 'project.finish', data: { stars: 15 } },
    ]);
  });

  it('carries register and gauges from phase to phase', () => {
    let save = startProject(content, 30);
    const draw = projectDraw(content, save);
    for (let phase = 1; phase <= 3; phase++) {
      const done = playPhase(open(save));
      save = proceed(done.save, done.run).save;
      expect(save.checkpoint.register).toEqual(standardRegister(content.project, draw, phase));
    }
    const third = open(save).run;
    expect(third.gauges).toEqual(phaseStartGauges(save.checkpoint.gauges, 4));
  });
});

describe('the placeholder of a phase (P-16)', () => {
  it('takes exactly one «finish» and gives no points', () => {
    const game = placeholderGame('matrix');
    const save = startProject(content, 1);
    const ctx = {
      project: content.project,
      phase: makePhase(2),
      draw: projectDraw(content, save),
      seed: 1,
    };
    const state = game.start(ctx, emptyRegister(), startGauges());
    expect(game.isDone(state)).toBe(false);
    expect(() =>
      game.apply(state, { type: 'continue' }, ctx, emptyRegister(), startGauges()),
    ).toThrow(GameError);
    const step = game.apply(state, { type: 'finish' }, ctx, emptyRegister(), startGauges());
    expect(game.isDone(step.state)).toBe(true);
    expect(step.register).toEqual(standardRegister(content.project, ctx.draw, 2));
    expect(game.score(step.state, ctx)).toEqual({ points: 0, max: 0 });
    expect(() =>
      game.apply(step.state, { type: 'finish' }, ctx, emptyRegister(), startGauges()),
    ).toThrow(GameError);
    expect(game.autoplay(state, ctx, emptyRegister(), 'zufall', createRng(1))).toEqual({
      type: 'finish',
    });
  });

  it('is what all five phases are wired to for now, in order', () => {
    expect(PHASE_GAMES.map((g) => g.id)).toEqual([
      'erkundung',
      'matrix',
      'massnahmen',
      'leitstand',
      'untersuchung',
    ]);
  });
});

describe('simulating whole projects (P-65)', () => {
  it('gets a careful player through all five phases without repeating one', () => {
    expect(simulateProject(content, games, 'sorgfaeltig', 5)).toEqual({
      finished: true,
      retries: 0,
      collapses: 0,
      stuckIn: null,
      lowest: expect.any(Number),
      lowestPhaseEnd: expect.any(Number),
      stars: 15,
    });
  });

  it('plays «gemischt» with careful and middling moves, the same way for the same seed (P-71)', () => {
    const mixed = simulateProject(content, games, 'gemischt', 5);
    expect(mixed).toEqual(simulateProject(content, games, 'gemischt', 5));
    // With placeholders a middling decision costs points but no acceptance is lost for good.
    expect(mixed.finished).toBe(true);
    expect(mixed.stars).toBeLessThanOrEqual(15);
    // A run that never gets a phase accepted has no end of a phase to report.
    expect(simulateProject(content, games, 'riskant', 5).lowestPhaseEnd).toBeNull();
  });

  it('stops a reckless player in the first phase after the allowed retries', () => {
    const report = simulateProject(content, games, 'riskant', 5);
    expect(report).toMatchObject({ finished: false, stuckIn: 1, stars: 0 });
    expect(report.retries).toBe(BALANCE.project.checks.maxRetries + 1);
  });

  it('plays the same project the same way for the same seed', () => {
    for (const style of PLAY_STYLES) {
      expect(simulateProject(content, games, style, 99)).toEqual(
        simulateProject(content, games, style, 99),
      );
    }
  });

  it('lets each style answer late reports, situations and the game in its own way', () => {
    const save = { ...startProject(content, 2), phaseNr: 2 };
    const env = phaseEnv(content, games, save);
    const run = beginPhase(env, save);
    expect(run.lateOffered).toHaveLength(2);
    const late: PhaseRun = { ...run, stage: 'lateReport' };
    const first = { type: 'lateAdd', riskId: run.lateOffered[0] };
    const rng = () => 0.9;
    expect(styleInput(late, env, 'sorgfaeltig', rng)).toEqual(first);
    expect(styleInput(late, env, 'vertretbar', rng)).toEqual(first);
    expect(styleInput(late, env, 'riskant', rng)).toEqual({ type: 'continue' });
    expect(styleInput(late, env, 'zufall', rng)).toEqual({ type: 'continue' });
    expect(styleInput(late, env, 'zufall', () => 0.1)).toEqual(first);
    const taken = { ...late, lateAdded: [run.lateOffered[0]!] };
    expect(styleInput(taken, env, 'vertretbar', rng)).toEqual({ type: 'continue' });
    const all = { ...late, lateAdded: run.lateOffered };
    expect(styleInput(all, env, 'sorgfaeltig', rng)).toEqual({ type: 'continue' });

    const situation: PhaseRun = { ...run, stage: 'situation' };
    const ratingOf = (input: PhaseInput) =>
      phaseOptions(situation, env.phase).find((o) => o.id === input.optionId)?.einstufung;
    expect(ratingOf(styleInput(situation, env, 'sorgfaeltig', rng))).toBe('gut');
    expect(ratingOf(styleInput(situation, env, 'vertretbar', rng))).toBe('vertretbar');
    expect(ratingOf(styleInput(situation, env, 'riskant', rng))).toBe('riskant');
    expect(styleInput(situation, env, 'zufall', () => 0)).toEqual({
      type: 'choose',
      optionId: situation.optionOrders[0]![0],
    });
    expect(styleInput({ ...run, stage: 'game' }, env, 'riskant', rng)).toEqual({ type: 'finish' });
    expect(styleInput(run, env, 'riskant', rng)).toEqual({ type: 'continue' });
  });

  it('takes the good option where a situation has no middle one', () => {
    const phase = makePhase(1);
    const noMiddle = {
      ...phase,
      situationen: phase.situationen.map((s) => ({
        ...s,
        optionen: s.optionen.map((o) =>
          o.einstufung === 'vertretbar' ? { ...o, einstufung: 'riskant' as const } : o,
        ),
      })),
    };
    const save = startProject(content, 2);
    const env = { ...phaseEnv(content, games, save), phase: noMiddle };
    const run: PhaseRun = { ...beginPhase(env, save), stage: 'situation' };
    const input = styleInput(run, env, 'vertretbar', () => 0.5);
    expect(phaseOptions(run, noMiddle).find((o) => o.id === input.optionId)?.einstufung).toBe(
      'gut',
    );
  });

  it('gives up on a game that never ends instead of running forever', () => {
    const endless = [counterGame(5000), ...games.slice(1)];
    expect(() => simulateProject(content, endless, 'sorgfaeltig', 1)).toThrow(/does not end/);
  });

  it('reports per style and names what breaks the rules', () => {
    const report = simulateProjects(content, games);
    expect(report.sorgfaeltig).toMatchObject({
      finishRate: 1,
      cleanRate: 1,
      collapseRate: 0,
      minStars: 15,
    });
    expect(report.riskant).toMatchObject({
      finishRate: 0,
      cleanRate: 0,
      lowest: null,
      minStars: null,
    });
    expect(projectBalanceProblems(report)).toEqual([]);
    expect(
      projectBalanceProblems({
        ...report,
        sorgfaeltig: { ...report.sorgfaeltig, cleanRate: 0.99 },
        riskant: { ...report.riskant, cleanRate: 0.01 },
      }),
    ).toEqual(['careful-repeats', 'risky-clean']);
  });

  it('demands gauges out of the critical range of careful play, and an end for mixed play (P-71)', () => {
    const report = simulateProjects(content, games);
    expect(report.gemischt.finishRate).toBeGreaterThanOrEqual(
      BALANCE.project.checks.mixedFinishMin,
    );
    expect(report.sorgfaeltig.retriesPerRun).toBe(0);
    const { carefulMinPhaseGauge, carefulMinEndGauge, mixedFinishMin } = BALANCE.project.checks;
    const careful = report.sorgfaeltig;
    // Exactly at the bar is still fine.
    expect(
      projectBalanceProblems({
        ...report,
        sorgfaeltig: {
          ...careful,
          lowestPhaseEnd: carefulMinPhaseGauge,
          lowest: carefulMinEndGauge,
        },
        gemischt: { ...report.gemischt, finishRate: mixedFinishMin },
      }),
    ).toEqual([]);
    expect(
      projectBalanceProblems({
        ...report,
        sorgfaeltig: {
          ...careful,
          lowestPhaseEnd: carefulMinPhaseGauge - 1,
          lowest: carefulMinEndGauge - 1,
        },
        gemischt: { ...report.gemischt, finishRate: mixedFinishMin - 0.01 },
      }),
    ).toEqual(['careful-low-phase', 'careful-low-end', 'mixed-stuck']);
    // Nothing finished: nothing to measure, and the other rules report it.
    expect(
      projectBalanceProblems({
        ...report,
        sorgfaeltig: { ...careful, lowestPhaseEnd: null, lowest: null },
      }),
    ).toEqual([]);
  });
});
