import { describe, expect, it } from 'vitest';
import { validateProject } from '../../../src/content/project-validate.ts';
import type { PhaseContent } from '../../../src/content/project-schema.ts';
import type { MatrixSpiel } from '../../../src/content/phases/matrix.ts';
import { matrixContent } from '../../../src/content/phases/matrix.ts';
import { BALANCE, CONTENT_RULES } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import { startGauges } from '../../../src/core/gauges.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type { MatrixContext, MatrixState } from '../../../src/core/phases/matrix.ts';
import {
  cellDistance,
  matrixGame,
  matrixStrain,
  openCards,
  requiredPicks,
  reviewCards,
  teamStatement,
  trueCell,
} from '../../../src/core/phases/matrix.ts';
import type { PhaseInput, PlayStyle } from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import type { Register, RiskDraw } from '../../../src/core/project/register.ts';
import {
  addEntry,
  emptyRegister,
  findEntry,
  flagAiUnchecked,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { createRng } from '../../../src/core/rng.ts';
import { simulateProject } from '../../../src/core/project/simulate.ts';
import { makeContent, makeFiles, makePhase, makeProject } from '../project/fixtures.ts';

const B = BALANCE.project.phases.matrix;
const project = makeProject();
const phase = makePhase(2) as PhaseContent<MatrixSpiel>;
const draw: RiskDraw = {
  echt: ['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10'],
  schein: ['SR-01', 'SR-02', 'SR-03', 'SR-04'],
};
const ctx: MatrixContext = { project, phase, draw, seed: 7 };
const gauges = startGauges();

/** The game as the flow sees it: typed loosely, state passed back as it came. */
const game = matrixGame;
const start = (register: Register) => game.start(ctx, register, gauges) as MatrixState;

interface Table {
  state: MatrixState;
  register: Register;
  zeit: number;
  events: string[];
}

function open(register: Register): Table {
  return { state: start(register), register, zeit: 0, events: [] };
}

function send(table: Table, ...inputs: PhaseInput[]): Table {
  let current = table;
  for (const input of inputs) {
    const step = game.apply(current.state, input, ctx, current.register, gauges);
    current = {
      state: step.state as MatrixState,
      register: step.register,
      zeit: current.zeit + (step.delta?.zeit ?? 0),
      events: [...current.events, ...(step.events ?? []).map((e) => e.event)],
    };
  }
  return current;
}

const placeTrue = (riskId: string): PhaseInput => ({
  type: 'place',
  riskId,
  ...trueCell(project, riskId),
});

function playOut(register: Register, style: PlayStyle, seed = 1): Table {
  const rng = createRng(seed);
  let table = open(register);
  for (let i = 0; !game.isDone(table.state); i++) {
    if (i > 500) throw new Error('game does not end');
    table = send(table, game.autoplay(table.state, ctx, table.register, style, rng));
  }
  return table;
}

/** Ten real risks as phase 1 leaves them, plus one apparent risk that slipped in. */
const found = standardRegister(project, draw, 1);
const withApparent = addEntry(found, { riskId: 'SR-01', origin: 'erkundung', phase: 1 });

describe('matrix: start (P-151)', () => {
  it('lays one card per entry on the field the AI proposed, undecided', () => {
    const state = start(withApparent);
    expect(state.stage).toBe('sort');
    expect(state.cards.map((c) => c.riskId)).toEqual([...draw.echt, 'SR-01']);
    expect(state.focus).toBe('R-01');
    expect(state.checksLeft).toBe(B.teamChecks);
    for (const card of state.cards) {
      const ai = project.risiken.find((r) => r.id === card.riskId)?.aiSchaetzung;
      expect(card.cell).toEqual({ w: ai?.wahrscheinlichkeit, a: ai?.auswirkung });
      expect(card).toMatchObject({ decided: false, checked: false, noRisk: false });
    }
  });

  it('is over at once with an empty register, without points to win (P-159)', () => {
    const state = start(emptyRegister());
    expect(game.isDone(state)).toBe(true);
    expect(game.score(state, ctx)).toEqual({ points: 0, max: 0 });
  });

  it('refuses a register with a risk the project does not know', () => {
    const odd: Register = {
      entries: [{ ...(found.entries[0] as Register['entries'][number]), riskId: 'R-99' }],
    };
    expect(() => start(odd)).toThrow(GameError);
  });
});

describe('matrix: placing a card (P-152, P-154)', () => {
  it('rates the entry as unchecked and marks nothing if the field is the player’s own', () => {
    // R-02 is one the AI gets wrong, so its true field is not the AI's.
    const table = send(open(found), placeTrue('R-02'));
    const truth = trueCell(project, 'R-02');
    expect(findEntry(table.register, 'R-02')).toMatchObject({
      bewertung: { wahrscheinlichkeit: truth.w, auswirkung: truth.a, geprueft: false },
      aiUngeprueft: false,
    });
    expect(table.state.cards[1]).toMatchObject({ cell: truth, decided: true, checked: false });
    expect(table.events).toEqual(['phase.matrix.place']);
    expect(table.zeit).toBe(0);
  });

  it('marks the entry when the card stays on the field of the AI, and clears it on a move', () => {
    const ai = start(found).cards[1]?.ai ?? { w: 'tief', a: 'tief' };
    let table = send(open(found), { type: 'place', riskId: 'R-02', ...ai });
    expect(findEntry(table.register, 'R-02')?.aiUngeprueft).toBe(true);
    table = send(table, placeTrue('R-02'));
    expect(findEntry(table.register, 'R-02')?.aiUngeprueft).toBe(false);
  });

  it('never removes a mark an earlier phase has set', () => {
    const marked = flagAiUnchecked(found, 'R-02');
    const table = send(open(marked), placeTrue('R-02'));
    expect(findEntry(table.register, 'R-02')?.aiUngeprueft).toBe(true);
    expect(
      findEntry(send(table, { type: 'check', riskId: 'R-02' }).register, 'R-02'),
    ).toMatchObject({ aiUngeprueft: true });
  });

  it.each([
    [{ type: 'place', riskId: 'R-99', w: 'tief', a: 'tief' }, 'names no card'],
    [{ type: 'place', w: 'tief', a: 'tief' }, 'names no card'],
    [{ type: 'place', riskId: 'R-01', w: 'riesig', a: 'tief' }, '«w» must be one of'],
    [{ type: 'place', riskId: 'R-01', w: 'tief', a: 3 }, '«a» must be one of'],
    [{ type: 'dance' }, 'unknown input'],
  ])('rejects %j', (input, message) => {
    expect(() => send(open(found), input as PhaseInput)).toThrow(GameError);
    expect(() => send(open(found), input as PhaseInput)).toThrow(message);
  });
});

describe('matrix: check by the team (P-153)', () => {
  it('moves the card to its true field for good, rates it as checked and costs time', () => {
    const table = send(open(found), { type: 'check', riskId: 'R-04' });
    const truth = trueCell(project, 'R-04');
    expect(table.state.cards[3]).toMatchObject({ cell: truth, decided: true, checked: true });
    expect(table.state.checksLeft).toBe(B.teamChecks - 1);
    expect(table.zeit).toBe(-B.checkCostTime);
    expect(findEntry(table.register, 'R-04')).toMatchObject({
      bewertung: { wahrscheinlichkeit: truth.w, auswirkung: truth.a, geprueft: true },
      aiUngeprueft: false,
    });
    expect(() => send(table, placeTrue('R-04'))).toThrow('stays where it is');
    expect(() => send(table, { type: 'check', riskId: 'R-04' })).toThrow('already checked');
  });

  it('clears the mark of a card that first lay on the field of the AI', () => {
    const ai = start(found).cards[3]?.ai ?? { w: 'tief', a: 'tief' };
    const table = send(
      open(found),
      { type: 'place', riskId: 'R-04', ...ai },
      { type: 'check', riskId: 'R-04' },
    );
    expect(findEntry(table.register, 'R-04')?.aiUngeprueft).toBe(false);
  });

  it('shows an apparent risk for what it is; it stays in the register, in the lowest field', () => {
    const table = send(open(withApparent), { type: 'check', riskId: 'SR-01' });
    expect(table.state.cards.at(-1)).toMatchObject({
      cell: { w: 'tief', a: 'tief' },
      checked: true,
      noRisk: true,
    });
    expect(findEntry(table.register, 'SR-01')?.bewertung?.geprueft).toBe(true);
    expect(table.register.entries).toHaveLength(withApparent.entries.length);
  });

  it('goes only as often as the balance allows', () => {
    const ids = draw.echt.slice(0, B.teamChecks);
    const table = send(open(found), ...ids.map((riskId) => ({ type: 'check', riskId })));
    expect(table.state.checksLeft).toBe(0);
    expect(table.zeit).toBe(-B.teamChecks * B.checkCostTime);
    expect(() => send(table, { type: 'check', riskId: 'R-10' })).toThrow('no team checks left');
  });
});

describe('matrix: from sorting to picking (P-155, P-156)', () => {
  const sorted = (register: Register) =>
    send(open(register), ...register.entries.map((e) => placeTrue(e.riskId)));

  it('keeps the card in view the player asked for', () => {
    const table = send(open(found), { type: 'show', riskId: 'R-05' });
    expect(table.state.focus).toBe('R-05');
    expect(table.events).toEqual(['phase.matrix.show']);
    expect(() => send(table, { type: 'show', riskId: 'R-77' })).toThrow(GameError);
  });

  it('moves on only when every card is decided', () => {
    const table = send(open(found), placeTrue('R-01'));
    expect(openCards(table.state)).toHaveLength(found.entries.length - 1);
    expect(() => send(table, { type: 'rank' })).toThrow('9 cards are not decided yet');
    const done = send(sorted(found), { type: 'rank' });
    expect(done.state).toMatchObject({ stage: 'top', picks: [], focus: null });
    expect(() => send(done, placeTrue('R-01'))).toThrow('not possible in stage «top»');
    expect(() => send(done, { type: 'close' })).toThrow('not possible in stage «top»');
  });

  it('picks and unpicks cards, at most as many as get a measure', () => {
    let table = send(sorted(found), { type: 'rank' });
    expect(requiredPicks(table.state)).toBe(BALANCE.project.topRisks);
    expect(() => send(table, { type: 'finish' })).toThrow('0 cards picked, 5 are needed');
    const five = draw.echt.slice(0, 5);
    table = send(table, ...five.map((riskId) => ({ type: 'pick', riskId })));
    expect(table.state.picks).toEqual(five);
    expect(() => send(table, { type: 'pick', riskId: 'R-06' })).toThrow('only 5 cards');
    table = send(table, { type: 'pick', riskId: 'R-01' });
    expect(table.state.picks).toEqual(five.slice(1));
    expect(() => send(table, { type: 'pick', riskId: 'R-99' })).toThrow(GameError);
  });

  it('takes the highest ranked of the own matrix on request (P-34)', () => {
    const table = send(sorted(found), { type: 'rank' }, { type: 'pickRanked' }, { type: 'finish' });
    const top = table.register.entries.filter((e) => e.top).map((e) => e.riskId);
    expect(top).toEqual(
      standardRegister(project, draw, 2)
        .entries.filter((e) => e.top)
        .map((e) => e.riskId),
    );
    expect(table.state.stage).toBe('review');
    expect(game.isDone(table.state)).toBe(false);
    expect(() => send(table, { type: 'pick', riskId: 'R-01' })).toThrow('stage «review»');
    const closed = send(table, { type: 'close' });
    expect(game.isDone(closed.state)).toBe(true);
    expect(closed.events.slice(-2)).toEqual(['phase.matrix.finish', 'phase.matrix.close']);
  });

  it('needs fewer picks if fewer cards can be picked, and never a card that is no risk', () => {
    let small = emptyRegister();
    for (const riskId of ['R-01', 'R-02', 'SR-01']) {
      small = addEntry(small, { riskId, origin: 'erkundung', phase: 1 });
    }
    let table = send(
      open(small),
      placeTrue('R-01'),
      placeTrue('R-02'),
      { type: 'check', riskId: 'SR-01' },
      { type: 'rank' },
    );
    expect(requiredPicks(table.state)).toBe(2);
    expect(() => send(table, { type: 'pick', riskId: 'SR-01' })).toThrow('is no risk');
    table = send(table, { type: 'pickRanked' });
    expect([...table.state.picks].sort()).toEqual(['R-01', 'R-02']);
    table = send(table, { type: 'finish' }, { type: 'close' });
    expect(game.score(table.state, ctx)).toEqual({ points: 8, max: 8 });
  });
});

describe('matrix: points (P-157, P-158)', () => {
  it('gives two points per card on its true field and one per right pick', () => {
    const table = playOut(withApparent, 'sorgfaeltig');
    const max = withApparent.entries.length * B.points.exact + 5 * B.points.top;
    expect(game.score(table.state, ctx)).toEqual({ points: max, max });
    expect(table.zeit).toBe(-B.teamChecks * B.checkCostTime);
    // The check went to the card the AI was furthest off: the apparent risk.
    expect(table.state.cards.at(-1)?.noRisk).toBe(true);
  });

  it('knows the maximum from the first moment, and counts picks only once they are final', () => {
    const state = start(withApparent);
    const max = withApparent.entries.length * B.points.exact + 5 * B.points.top;
    expect(game.score(state, ctx)).toEqual({ points: 0, max });
    let table = send(open(found), ...found.entries.map((e) => placeTrue(e.riskId)));
    table = send(table, { type: 'rank' }, { type: 'pickRanked' });
    expect(game.score(table.state, ctx).points).toBe(found.entries.length * B.points.exact);
  });

  it('gives one point for the field next to the true one and none further off', () => {
    expect(cellDistance({ w: 'tief', a: 'hoch' }, { w: 'hoch', a: 'tief' })).toBe(4);
    // R-01 is truly tief/mittel in the fixture.
    expect(trueCell(project, 'R-01')).toEqual({ w: 'tief', a: 'mittel' });
    const near = send(open(found), { type: 'place', riskId: 'R-01', w: 'mittel', a: 'mittel' });
    expect(game.score(near.state, ctx).points).toBe(B.points.near);
    const far = send(open(found), { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' });
    expect(game.score(far.state, ctx).points).toBe(0);
  });

  it('scores worse for whoever takes over everything from the AI, and marks those entries', () => {
    const table = playOut(withApparent, 'riskant');
    const { points, max } = game.score(table.state, ctx);
    expect(points / max).toBeLessThan(BALANCE.acceptance.minScoreRatio);
    expect(table.zeit).toBe(0);
    expect(table.register.entries.every((e) => e.aiUngeprueft && !e.bewertung?.geprueft)).toBe(
      true,
    );
    const review = reviewCards(table.state, project);
    expect(review.find((r) => r.riskId === 'SR-01')).toMatchObject({
      verdict: 'daneben',
      aiRight: false,
      belongsToTop: false,
    });
    expect(review.find((r) => r.riskId === 'R-01')).toMatchObject({
      verdict: 'richtig',
      aiRight: true,
    });
  });

  it('counts every card that ties with the last of the top as a right pick', () => {
    const table = playOut(found, 'sorgfaeltig');
    const review = reviewCards(table.state, project);
    expect(review.filter((r) => r.picked)).toHaveLength(5);
    expect(review.filter((r) => r.picked).every((r) => r.belongsToTop)).toBe(true);
    expect(review.filter((r) => r.belongsToTop).length).toBeGreaterThanOrEqual(5);
  });
});

describe('matrix: ways of playing and replay (P-161, P-51)', () => {
  it.each(PLAY_STYLES)('ends when played «%s», with a consistent register', (style) => {
    for (const register of [found, withApparent, emptyRegister()]) {
      const table = playOut(register, style, 3);
      expect(game.isDone(table.state)).toBe(true);
      expect(table.register.entries.every((e) => e.bewertung !== null)).toBe(true);
      expect(table.register.entries.filter((e) => e.top).length).toBe(requiredPicks(table.state));
    }
  });

  it('orders the ways of playing: careful beats middling beats reckless', () => {
    const points = (style: PlayStyle) => game.score(playOut(withApparent, style).state, ctx).points;
    expect(points('sorgfaeltig')).toBeGreaterThan(points('vertretbar'));
    expect(points('vertretbar')).toBeGreaterThan(points('riskant'));
  });

  it('uses only half of the checks when played middling', () => {
    const table = playOut(withApparent, 'vertretbar');
    expect(table.state.checksLeft).toBe(B.teamChecks - Math.floor(B.teamChecks / 2));
  });

  it('gives the same state for the same inputs', () => {
    const inputs: PhaseInput[] = [];
    const rng = createRng(11);
    let table = open(withApparent);
    while (!game.isDone(table.state)) {
      const input = game.autoplay(table.state, ctx, table.register, 'zufall', rng);
      inputs.push(input);
      table = send(table, input);
    }
    const again = send(open(withApparent), ...inputs);
    expect(again.state).toEqual(table.state);
    expect(again.register).toEqual(table.register);
  });

  it('keeps whole projects going: careful play passes, reckless play repeats (P-65)', () => {
    const content = makeContent();
    for (const seed of [1, 2, 3, 4, 5]) {
      const careful = simulateProject(content, PHASE_GAMES, 'sorgfaeltig', seed);
      expect(careful).toMatchObject({ finished: true, retries: 0 });
      expect(simulateProject(content, PHASE_GAMES, 'riskant', seed).retries).toBeGreaterThan(0);
    }
  });
});

describe('matrix: content of the block «spiel» (P-160)', () => {
  const statement = {
    risiko: 'R-03',
    text: 'Das Team sagt etwas.',
    autor: 'XX',
    status: 'entwurf',
  };
  const validate = (spiel: unknown) => {
    const files = makeFiles() as Record<string, Record<string, unknown>>;
    (files['phase-2.json'] as Record<string, unknown>).spiel = spiel;
    return validateProject(files, CONTENT_RULES);
  };
  const errors = (spiel: unknown) => {
    const result = validate(spiel);
    return result.ok ? [] : result.errors;
  };

  it('accepts statements for real risks, and a block without any', () => {
    expect(validate({ teamAussagen: [statement] }).ok).toBe(true);
    expect(validate({}).ok).toBe(true);
    expect(matrixContent.id).toBe('matrix');
  });

  it('finds the statement of a risk, or none', () => {
    const withText = {
      ...phase,
      spiel: { teamAussagen: [statement] },
    } as PhaseContent<MatrixSpiel>;
    expect(teamStatement(withText, 'R-03')?.text).toBe('Das Team sagt etwas.');
    expect(teamStatement(withText, 'R-04')).toBeNull();
    expect(teamStatement(phase, 'R-03')).toBeNull();
  });

  it('hides draft statements in the published build and stays playable (P-64)', () => {
    const released = { ...statement, risiko: 'R-04', status: 'freigegeben' as const };
    const spiel = { teamAussagen: [{ ...statement, status: 'entwurf' as const }, released] };
    expect(matrixContent.selectReleased?.(spiel, { ...phase, spiel })).toEqual({
      spiel: { teamAussagen: [released] },
      available: true,
    });
    expect(matrixContent.selectReleased?.({}, phase)).toEqual({ spiel: {}, available: true });
  });

  it('rejects unknown fields and texts that break the rules for texts', () => {
    expect(errors({ hinweise: [] })).toEqual([expect.stringContaining('phase-2.json')]);
    expect(errors({ teamAussagen: [{ ...statement, text: 'x'.repeat(241) }] })).toEqual([
      expect.stringContaining('«spiel.teamAussagen[0].text»: ist zu lang (241 Zeichen'),
    ]);
    expect(errors({ teamAussagen: [{ ...statement, status: 'fertig' }] })).toEqual([
      expect.stringContaining('«spiel.teamAussagen[0].status»'),
    ]);
  });

  it('rejects a statement for a risk the project does not have', () => {
    expect(errors({ teamAussagen: [{ ...statement, risiko: 'R-99' }] })).toEqual([
      'phase-2.json, Feld «spiel.teamAussagen[0].risiko»: «R-99» ist kein Risiko des Projekts',
    ]);
  });

  it('rejects a statement for an apparent risk', () => {
    expect(errors({ teamAussagen: [{ ...statement, risiko: 'SR-01' }] })).toEqual([
      expect.stringContaining('«SR-01» ist ein Scheinrisiko'),
    ]);
  });

  it('rejects two statements for the same risk', () => {
    expect(errors({ teamAussagen: [statement, statement] })).toEqual([
      'phase-2.json, Feld «spiel.teamAussagen[1].risiko»: für «R-03» gibt es schon eine Aussage des Teams',
    ]);
  });
});

describe('matrix: the slab and its tilt (P-164, P-165)', () => {
  const slabOf = (table: Table) => {
    const slab = game.site?.(table.state, ctx, table.register).slab;
    if (!slab) throw new Error('the matrix has no slab');
    return slab;
  };
  const allTrue = (register: Register) =>
    send(open(register), ...register.entries.map((entry) => placeTrue(entry.riskId)));

  it('lies at rest once every card is on its true field', () => {
    const table = allTrue(withApparent);
    expect(matrixStrain(table.state, project)).toEqual({ level: 0, probability: 0, impact: 0 });
    const slab = slabOf(table);
    expect(slab.strain).toBe(0);
    expect(slab.tilt.x).toBeCloseTo(0);
    expect(slab.tilt.z).toBeCloseTo(0);
  });

  it('tilts more the more steps the cards are off, in the steps of the balance', () => {
    const riskId = found.entries[0]?.riskId as string;
    const truth = trueCell(project, riskId);
    // The opposite corner is as far as a card can be off.
    const far = {
      w: truth.w === 'hoch' ? 'tief' : 'hoch',
      a: truth.a === 'hoch' ? 'tief' : 'hoch',
    };
    const off = send(allTrue(found), { type: 'place', riskId, ...far });
    const steps = cellDistance(far as typeof truth, truth);
    expect(matrixStrain(off.state, project).level).toBe(
      B.strain.filter((from) => steps >= from).length,
    );
    expect(matrixStrain(off.state, project).level).toBeGreaterThan(0);
    const slab = slabOf(off);
    expect(Math.hypot(slab.tilt.x, slab.tilt.z)).toBeCloseTo(slab.strain / B.strain.length);
  });

  it('says whether the player rates too high or too low, and sinks on that side', () => {
    const low = found.entries.find((e) => trueCell(project, e.riskId).a !== 'hoch');
    if (!low) throw new Error('the fixture has no risk below the highest impact');
    const truth = trueCell(project, low.riskId);
    const table = send(allTrue(found), {
      type: 'place',
      riskId: low.riskId,
      w: truth.w,
      a: 'hoch',
    });
    expect(matrixStrain(table.state, project)).toMatchObject({ probability: 0, impact: 1 });
    expect(slabOf(table).tilt.x).toBeGreaterThan(0);
    expect(slabOf(table).tilt.z).toBeCloseTo(0);
  });

  it('puts one crate per card on the field it lies on, and shows what was done with it', () => {
    const first = found.entries[0]?.riskId as string;
    const second = found.entries[1]?.riskId as string;
    let table = open(found);
    expect(slabOf(table).crates).toHaveLength(found.entries.length);
    expect(slabOf(table).crates.every((c) => c.look === 'open' && c.verdict === null)).toBe(true);
    expect(slabOf(table).movable).toBe(true);
    expect(
      slabOf(table)
        .crates.filter((c) => c.selected)
        .map((c) => c.id),
    ).toEqual([first]);

    table = send(table, { type: 'place', riskId: first, w: 'hoch', a: 'tief' });
    table = send(table, { type: 'check', riskId: second });
    const crates = slabOf(table).crates;
    expect(crates.find((c) => c.id === first)).toMatchObject({ look: 'placed', col: 0, row: 2 });
    const truth = trueCell(project, second);
    expect(crates.find((c) => c.id === second)).toMatchObject({
      look: 'checked',
      col: ['tief', 'mittel', 'hoch'].indexOf(truth.a),
      row: ['tief', 'mittel', 'hoch'].indexOf(truth.w),
    });
  });

  it('straps the picked crates and gives the verdicts only in the review', () => {
    let table = send(allTrue(found), { type: 'rank' }, { type: 'pickRanked' });
    expect(slabOf(table).movable).toBe(false);
    expect(slabOf(table).crates.filter((c) => c.strapped)).toHaveLength(requiredPicks(table.state));
    expect(slabOf(table).crates.every((c) => c.verdict === null && !c.selected)).toBe(true);
    table = send(table, { type: 'finish' });
    expect(slabOf(table).crates.every((c) => c.verdict === 'right')).toBe(true);
  });

  it('moves a wrongly placed crate to its true field in the review, and only then (P-158)', () => {
    // R-01 is truly tief/mittel; it is put two steps off, everything else where it belongs.
    const wrong = { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' };
    let table = send(allTrue(found), wrong, { type: 'rank' }, { type: 'pickRanked' });
    const before = slabOf(table).crates.find((c) => c.id === 'R-01');
    expect(before).toMatchObject({ col: 2, row: 2, from: null });
    expect(slabOf(table).strain).toBeGreaterThan(0);
    const points = game.score(table.state, ctx).points;

    table = send(table, { type: 'finish' });
    const crates = slabOf(table).crates;
    expect(crates.find((c) => c.id === 'R-01')).toMatchObject({
      col: 1,
      row: 0,
      verdict: 'wrong',
      from: { col: 2, row: 2 },
    });
    // Whatever was right stays where it is.
    expect(crates.filter((c) => c.id !== 'R-01').every((c) => c.from === null)).toBe(true);
    // With every crate where it belongs the slab is at rest.
    expect(slabOf(table)).toMatchObject({ strain: 0, tilt: { x: 0, z: 0 }, movable: false });
    // Moving the crate changes nothing about the score: only the right picks are added, as ever.
    const rightPicks = reviewCards(table.state, project).filter(
      (r) => r.picked && r.belongsToTop,
    ).length;
    expect(game.score(table.state, ctx).points).toBe(points + rightPicks * B.points.top);
    expect(table.state.cards.find((c) => c.riskId === 'R-01')?.cell).toEqual({
      w: 'hoch',
      a: 'hoch',
    });
  });

  it('names the own field and the true one for every card of the review (P-158)', () => {
    const wrong = { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' };
    const table = send(
      allTrue(withApparent),
      wrong,
      { type: 'rank' },
      { type: 'pickRanked' },
      { type: 'finish' },
    );
    const review = reviewCards(table.state, project);
    expect(review.find((r) => r.riskId === 'R-01')).toMatchObject({
      verdict: 'daneben',
      yours: { w: 'hoch', a: 'hoch' },
      truth: { w: 'tief', a: 'mittel' },
    });
    // An apparent risk belongs in the lowest field.
    expect(review.find((r) => r.riskId === 'SR-01')?.truth).toEqual({ w: 'tief', a: 'tief' });
    for (const card of review.filter((r) => r.verdict === 'richtig')) {
      expect(card.yours).toEqual(card.truth);
    }
  });

  it('has an empty slab for an empty register', () => {
    const slab = slabOf(open(emptyRegister()));
    expect(slab.crates).toEqual([]);
    expect(slab.strain).toBe(0);
  });
});
