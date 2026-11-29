import { describe, expect, it } from 'vitest';
import type { PhaseRun } from '../../../src/core/project/flow.ts';
import { phaseSite } from '../../../src/core/project/flow.ts';
import type { PlayStyle } from '../../../src/core/project/phase.ts';
import type { ProjectSave } from '../../../src/core/project/project.ts';
import {
  beginPhase,
  isFinished,
  phaseEnv,
  play,
  proceed,
  startProject,
} from '../../../src/core/project/project.ts';
import { projectSceneModel, towerFloors, towerStars } from '../../../src/core/project/scene.ts';
import { styleInput } from '../../../src/core/project/simulate.ts';
import { createRng } from '../../../src/core/rng.ts';
import { makeContent, PLACEHOLDERS } from './fixtures.ts';

const content = makeContent();
const games = PLACEHOLDERS;
const ENTERED = { entered: true };

interface Table {
  save: ProjectSave;
  run: PhaseRun;
}

function open(save: ProjectSave): Table {
  return { save, run: beginPhase(phaseEnv(content, games, save), save) };
}

/** Plays the current phase in the given style until `until` holds; by default to its evaluation. */
function playOn(
  table: Table,
  style: PlayStyle = 'sorgfaeltig',
  until: (run: PhaseRun) => boolean = (run) => run.stage === 'result',
): Table {
  let { save, run } = table;
  const env = phaseEnv(content, games, save);
  const rng = createRng(1);
  for (let guard = 0; !until(run); guard++) {
    if (guard > 200) throw new Error('phase does not get there');
    ({ save, run } = play(save, run, styleInput(run, env, style, rng), env));
  }
  return { save, run };
}

/** A project with its first `phases` phases accepted, played in the given style. */
function after(phases: number, style: PlayStyle = 'sorgfaeltig'): ProjectSave {
  let save = startProject(content, 11);
  for (let i = 0; i < phases; i++) {
    const done = playOn(open(save), style);
    save = proceed(done.save, done.run).save;
  }
  return save;
}

describe('the picture of the project (P-72)', () => {
  it('shows an empty plot in the city before a project exists', () => {
    const model = projectSceneModel(content, null, null, { entered: false });
    expect(model).toMatchObject({
      mode: 'city',
      focus: null,
      allCompleted: false,
      deciding: false,
    });
    expect(model.lots).toHaveLength(1);
    expect(model.lots[0]).toMatchObject({
      levelId: content.project.id,
      kind: content.project.gebaeude,
      status: 'open',
      building: null,
      construction: false,
    });
    expect(model.finaleStars).toBeUndefined();
  });

  it('follows the tower from the first briefing on, without a floor yet', () => {
    const table = open(startProject(content, 11));
    const model = projectSceneModel(content, table.save, table.run, ENTERED);
    expect(model).toMatchObject({ mode: 'level', focus: 0, deciding: false });
    expect(model.lots[0]).toMatchObject({ status: 'active', nummer: 1, construction: true });
    expect(model.lots[0]?.building?.floors).toEqual([]);
  });

  it('adds a floor for the game and one per decision, and asks for calm while deciding', () => {
    const start = open(startProject(content, 11));
    const atGame = playOn(start, 'sorgfaeltig', (run) => run.stage === 'game');
    expect(projectSceneModel(content, atGame.save, atGame.run, ENTERED)).toMatchObject({
      deciding: true,
    });
    const atSituation = playOn(atGame, 'sorgfaeltig', (run) => run.stage === 'situation');
    const model = projectSceneModel(content, atSituation.save, atSituation.run, ENTERED);
    expect(model.deciding).toBe(true);
    expect(model.lots[0]?.building?.floors).toHaveLength(1);
    const atFeedback = playOn(atSituation, 'sorgfaeltig', (run) => run.stage === 'feedback');
    const next = projectSceneModel(content, atFeedback.save, atFeedback.run, ENTERED);
    expect(next.deciding).toBe(false);
    expect(next.lots[0]?.building?.floors).toHaveLength(2);
    expect(next.lots[0]?.building?.floors.map((f) => f.section)).toEqual([1, 1]);
  });

  it('keeps the sections of accepted phases and marks which phase set each floor', () => {
    const save = after(2);
    const table = playOn(open(save), 'sorgfaeltig', (run) => run.stage === 'situation');
    const floors = towerFloors(table.save, table.run);
    expect(floors.map((f) => f.section)).toEqual([1, 1, 1, 2, 2, 2, 3]);
    const model = projectSceneModel(content, table.save, table.run, ENTERED);
    expect(model.lots[0]).toMatchObject({ nummer: 3, status: 'active' });
    expect(model.lots[0]?.building?.floors.map((f) => f.section)).toEqual([1, 1, 1, 2, 2, 2, 3]);
  });

  it('shows the stored tower on the start page, without the phase in play', () => {
    const save = after(1);
    const table = playOn(open(save), 'sorgfaeltig', (run) => run.stage === 'situation');
    const model = projectSceneModel(content, table.save, table.run, { entered: false });
    expect(model).toMatchObject({ mode: 'city', focus: null, deciding: false });
    expect(model.lots[0]?.building?.floors).toHaveLength(3);
    // A project that has only just begun has nothing to show yet.
    const fresh = open(startProject(content, 11));
    expect(
      projectSceneModel(content, fresh.save, fresh.run, { entered: false }).lots[0]?.building,
    ).toBeNull();
  });

  it('lets the cranes stand after an accepted phase that is not the last', () => {
    const done = playOn(open(after(1)));
    expect(done.run.outcome).toBe('completed');
    expect(projectSceneModel(content, done.save, done.run, ENTERED).lots[0]).toMatchObject({
      finished: false,
      construction: true,
      collapsed: false,
      rejected: false,
    });
  });

  it('tapes the site off after a rejected phase and shows the fall after a collapse', () => {
    const rejected = playOn(open(startProject(content, 11)), 'riskant');
    expect(rejected.run.outcome).toBe('rejected');
    expect(projectSceneModel(content, rejected.save, rejected.run, ENTERED).lots[0]).toMatchObject({
      rejected: true,
      collapsed: false,
      construction: false,
      finished: false,
    });

    const weak = startProject(content, 11);
    const frail: ProjectSave = {
      ...weak,
      checkpoint: { ...weak.checkpoint, gauges: { budget: 76, zeit: 76, stabilitaet: 20 } },
    };
    const fallen = playOn(open(frail), 'riskant');
    expect(fallen.run.outcome).toBe('collapsed');
    // The collapse belongs to the evaluation, not to the feedback of the last choice.
    const before = playOn(open(frail), 'riskant', (run) => run.outcome === 'collapsed');
    expect(before.run.stage).toBe('feedback');
    expect(projectSceneModel(content, before.save, before.run, ENTERED).lots[0]?.collapsed).toBe(
      false,
    );
    expect(projectSceneModel(content, fallen.save, fallen.run, ENTERED).lots[0]).toMatchObject({
      collapsed: true,
      rejected: false,
      construction: false,
    });
  });

  it('puts the roof on with the last phase and closes with the stars of the whole project', () => {
    const last = playOn(open(after(4)));
    expect(last.run.outcome).toBe('completed');
    expect(projectSceneModel(content, last.save, last.run, ENTERED).lots[0]).toMatchObject({
      finished: true,
      construction: false,
      nummer: 5,
      stars: 3,
    });

    const save = proceed(last.save, last.run).save;
    expect(isFinished(save)).toBe(true);
    const finale = projectSceneModel(content, save, null, ENTERED);
    expect(finale).toMatchObject({
      mode: 'finale',
      focus: null,
      allCompleted: true,
      finaleStars: 15,
    });
    expect(finale.lots[0]).toMatchObject({ status: 'done', finished: true, stars: 3 });
    expect(finale.lots[0]?.building?.floors).toHaveLength(15);
    // On the start page the finished tower stands in the city at rest.
    expect(projectSceneModel(content, save, null, { entered: false }).mode).toBe('city');
  });

  it('celebrates the tower by the average of the stars per phase', () => {
    const save = after(5);
    const withStars = (stars: number[]): ProjectSave => ({
      ...save,
      results: save.results.map((r, i) => ({ ...r, stars: (stars[i] ?? 0) as 0 | 1 | 2 | 3 })),
    });
    expect(towerStars(withStars([3, 3, 3, 3, 3]))).toBe(3);
    expect(towerStars(withStars([3, 3, 2, 2, 2]))).toBe(2);
    expect(towerStars(withStars([1, 1, 1, 2, 2]))).toBe(1);
    expect(towerStars(startProject(content, 1))).toBe(0);
  });
});

describe('the game of a phase on the building site (P-75)', () => {
  const marker = {
    siteId: 'S-1',
    ort: 'lager' as const,
    marked: false,
    judged: false,
    verdict: null,
    selected: false,
    at: { angle: 1, ring: 0 as const },
  };
  const withSite = PLACEHOLDERS.map((game, i) =>
    i === 0 ? { ...game, site: () => ({ tour: [marker], droneRound: 2 }) } : game,
  );

  it('asks the game for its site while it is played, and no longer once it is over', () => {
    const save = startProject(content, 11);
    const env = phaseEnv(content, withSite, save);
    const start = { save, run: beginPhase(env, save) };
    expect(phaseSite(start.run, env)).toBeNull();
    let { run } = start;
    let current = save;
    while (run.stage !== 'game') {
      ({ save: current, run } = play(current, run, { type: 'continue' }, env));
    }
    expect(phaseSite(run, env)).toEqual({ tour: [marker], droneRound: 2 });
    const model = projectSceneModel(content, current, run, ENTERED, phaseSite(run, env));
    expect(model.lots[0]?.tour).toEqual([marker]);
    expect(model.lots[0]?.droneRound).toBe(2);

    ({ save: current, run } = play(current, run, { type: 'finish' }, env));
    expect(run.stage).not.toBe('game');
    expect(phaseSite(run, env)).toBeNull();
    // A site handed over too late is not drawn either.
    const late = projectSceneModel(content, current, run, ENTERED, {
      tour: [marker],
      droneRound: 2,
    });
    expect(late.lots[0]?.tour).toBeNull();
  });

  it('hands plots and an event of the game to the picture (P-79)', () => {
    const save = startProject(content, 11);
    const env = phaseEnv(content, games, save);
    let run = beginPhase(env, save);
    let current = save;
    while (run.stage !== 'game') {
      ({ save: current, run } = play(current, run, { type: 'continue' }, env));
    }
    const plot = { id: 'plot:R-1', part: 'leer', selected: false, outcome: null, pickable: true };
    const threat = { look: 'sturm', state: 'struck', round: 3 } as const;
    const model = projectSceneModel(content, current, run, ENTERED, {
      plots: [{ ...plot, part: 'leer' }],
      threat,
    });
    expect(model.lots[0]?.plots).toEqual([plot]);
    expect(model.lots[0]?.threat).toEqual(threat);
    // A game that only has places leaves the rest of the site empty.
    const plain = projectSceneModel(content, current, run, ENTERED, { tour: [marker] });
    expect(plain.lots[0]).toMatchObject({ plots: null, threat: null, slab: null });
  });

  it('has no site for a game without one, and none on the start page', () => {
    const save = startProject(content, 11);
    const env = phaseEnv(content, games, save);
    let run = beginPhase(env, save);
    let current = save;
    while (run.stage !== 'game') {
      ({ save: current, run } = play(current, run, { type: 'continue' }, env));
    }
    expect(phaseSite(run, env)).toBeNull();
    const idle = projectSceneModel(
      content,
      current,
      run,
      { entered: false },
      {
        tour: [marker],
        droneRound: 0,
      },
    );
    expect(idle.lots[0]?.tour).toBeNull();
  });
});
